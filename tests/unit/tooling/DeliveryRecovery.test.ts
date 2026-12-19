import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, expect, it } from 'vitest';
const { describeIntent, prepareIntent } = (await import(
  new URL('../../../scripts/delivery/intent.mjs', import.meta.url).href
)) as {
  describeIntent(
    root: string,
    draft: unknown,
  ): { binding: string; reviewers: number; coverageRisk: boolean };
  prepareIntent(root: string, input: unknown, adapters: { runChecks: () => unknown[] }): unknown;
};
const { deliveryState, inspectProgress, registerIntent, withDeliveryLock, writeDeliveryState } =
  (await import(new URL('../../../scripts/delivery/recovery.mjs', import.meta.url).href)) as {
    deliveryState(root: string, intent: unknown): { completed: string[] };
    inspectProgress(root: string, intent: unknown): { completed: string[] };
    registerIntent(root: string, intent: unknown): unknown;
    withDeliveryLock<T>(root: string, run: () => T): T;
    writeDeliveryState(root: string, intent: unknown, state: unknown): void;
  };
const { recoverDelivery } = (await import(
  new URL('../../../scripts/delivery/guard.mjs', import.meta.url).href
)) as {
  recoverDelivery(
    root: string,
    id?: string,
    options?: { onStep: (step: string) => void },
  ): {
    completed: string[];
    receipt?: unknown;
  };
};

const roots: string[] = [];
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);
const guide = readFileSync(new URL('../../../AGENTS.md', import.meta.url), 'utf8');
const areas = [
  'adversarial',
  'architecture',
  'performance',
  'testing',
  'logic',
  'design',
  'G1',
  'G2',
  'G3',
  'G4',
  'G5',
  'G6',
];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'uplift-delivery-recovery-'));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, '-c', 'commit.gpgsign=false', ...args], { env }).toString();
  const head = () => git('rev-parse', 'HEAD').trim();
  const put = (path: string, value: string) => writeFileSync(join(root, path), value);
  git('init', '-q');
  git('config', 'core.hooksPath', '.git/hooks');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  put('AGENTS.md', guide);
  put('code.txt', 'before\n');
  put('code.test.txt', 'before\n');
  git('add', '.');
  git('commit', '-qm', 'Land inert policy');
  const base = head();
  put('code.txt', 'after\n');
  put('code.test.txt', 'after\n');
  const scope = ['code.txt', 'code.test.txt'];
  const draft = {
    id: 'fixture',
    base,
    scope,
    steps: [
      {
        kind: 'production',
        message: 'Change code',
        testsFollow: true,
        patch: git('diff', '--', 'code.txt'),
      },
      {
        kind: 'test',
        message: 'Test code',
        testsFollow: false,
        patch: git('diff', '--', 'code.test.txt'),
      },
    ],
  };
  const proof = (path: string, fields: Record<string, unknown>) => {
    const bytes = JSON.stringify(fields);
    put('.git/' + path, bytes);
    return { kind: 'private', path, sha256: createHash('sha256').update(bytes).digest('hex') };
  };
  const { binding, reviewers, coverageRisk } = describeIntent(root, draft);
  const authorization = { origin: 'Fixture owner', binding, scope: draft.scope };
  const reviews = Array.from({ length: reviewers }, (_, index) => {
    const review = {
      reviewer: `Reviewer ${index + 1}`,
      brief: `Independent lens ${index + 1}`,
      binding,
      verdicts: [...areas, ...(coverageRisk ? ['coverage'] : [])].map((area) => ({
        area,
        status: 'verified',
        reason: 'Fixture evidence',
      })),
      findings: [],
    };
    return { ...review, evidence: proof(`review-${index}.json`, { kind: 'review', ...review }) };
  });
  const input = {
    ...draft,
    authorization: {
      ...authorization,
      evidence: proof('proof.txt', { kind: 'authorization', ...authorization }),
    },
    blockers: [],
    reviews,
  };
  const check = { name: 'verify', status: 'pass', binding };
  const intent = prepareIntent(root, input, {
    runChecks: () => [{ ...check, evidence: proof('check.json', { kind: 'check', ...check }) }],
  });
  withDeliveryLock(root, () => registerIntent(root, intent));
  const statePath = join(root, '.git/uplift-delivery/intents/fixture');
  function commitStep(step: number) {
    const state = deliveryState(root, intent);
    writeDeliveryState(root, intent, {
      ...state,
      armed: { parent: head(), step, phase: 'message', pid: process.pid },
    });
    git('add', step ? 'code.test.txt' : 'code.txt');
    git('commit', '-qm', step ? 'Test code' : 'Change code');
    return head();
  }
  return { root, git, head, put, intent, statePath, commitStep };
}

function interrupt(phase: string) {
  return {
    onStep: (step: string) => {
      if (phase === step) throw new Error(`Interrupted at ${step}`);
    },
  };
}

it('reconciles an exact committed prefix after interrupted progress without repeating a commit', () => {
  const { root, head, intent, commitStep } = fixture();
  const first = commitStep(0);
  expect(() => recoverDelivery(root, undefined, interrupt('before-progress'))).toThrow(
    /Interrupted/,
  );
  expect(deliveryState(root, intent).completed).toEqual([]);
  expect(inspectProgress(root, intent).completed).toEqual([first]);
  expect(recoverDelivery(root)).toEqual({ completed: [first], next: 2 });
  expect(recoverDelivery(root)).toEqual({ completed: [first], next: 2 });
  expect(head()).toBe(first);
}, 30_000);

it('retries archival once after interruptions before and after the write and a later branch advance', () => {
  const { root, head, git, put, statePath, commitStep } = fixture();
  const first = commitStep(0);
  recoverDelivery(root);
  const second = commitStep(1);
  const archive = join(statePath, 'archive.json');
  const receipt = join(statePath, 'receipt.json');
  expect(() => recoverDelivery(root, undefined, interrupt('before-archive'))).toThrow(
    /Interrupted/,
  );
  expect(existsSync(archive)).toBe(false);
  expect(() => recoverDelivery(root, undefined, interrupt('after-archive'))).toThrow(/Interrupted/);
  expect(existsSync(receipt)).toBe(false);
  const archiveBytes = readFileSync(archive);
  put('later.txt', 'later\n');
  git('add', 'later.txt');
  git('commit', '-qm', 'Later branch advance');
  const later = head();
  put('.git/proof.txt', 'subsequently changed evidence\n');
  const completed = recoverDelivery(root, 'fixture');
  expect(completed.completed).toEqual([first, second]);
  expect(recoverDelivery(root, 'fixture')).toEqual(completed);
  expect(readFileSync(archive)).toEqual(archiveBytes);
  expect(JSON.parse(readFileSync(receipt, 'utf8'))).toEqual(completed.receipt);
  expect(head()).toBe(later);
}, 30_000);

it('preserves unrelated staged content and stops when an intervening commit diverges', () => {
  const { root, head, git, put, commitStep } = fixture();
  const first = commitStep(0);
  recoverDelivery(root);
  put('outside.txt', 'outside\n');
  git('add', 'outside.txt');
  const index = readFileSync(join(root, '.git/index'));
  expect(() => recoverDelivery(root)).toThrow(/unexpected staged/);
  expect(head()).toBe(first);
  expect(readFileSync(join(root, '.git/index'))).toEqual(index);
  git('commit', '-qm', 'Intervening commit');
  const unrelated = head();
  const tree = git('write-tree');
  expect(() => recoverDelivery(root)).toThrow(/diverged/);
  expect(head()).toBe(unrelated);
  expect(git('write-tree')).toBe(tree);
}, 30_000);

it('releases the worktree lock when its owning process dies', async () => {
  const { root } = fixture();
  const ready = join(root, '.git/lock-ready');
  const module = new URL('../../../scripts/delivery/recovery.mjs', import.meta.url).href;
  const script = `import { writeFileSync } from 'node:fs'; import { withDeliveryLock } from ${JSON.stringify(module)};
    withDeliveryLock(process.argv[1], () => {
      writeFileSync(process.argv[2], 'ready');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
    });`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', script, root, ready], {
    env,
    stdio: 'ignore',
  });
  const exited = once(child, 'exit');
  try {
    for (let attempt = 0; attempt < 100 && !existsSync(ready); attempt++) await delay(20);
    expect(existsSync(ready)).toBe(true);
    expect(() => recoverDelivery(root)).toThrow(/lock held/);
  } finally {
    child.kill('SIGKILL');
    await exited;
  }
  expect(recoverDelivery(root)).toEqual({ completed: [], next: 1 });
}, 30_000);
