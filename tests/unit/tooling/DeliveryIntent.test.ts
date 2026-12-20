import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { afterEach, expect, it } from 'vitest';
interface Candidate {
  finalTree: string;
}
interface Description {
  binding: string;
  candidate: Candidate;
  reviewers: number;
  categories: string[];
}
const { describeIntent, prepareIntent, verifyEvidence, verifyIntent } = (await import(
  new URL('../../../scripts/delivery/intent.mjs', import.meta.url).href
)) as {
  verifyEvidence(root: string, evidence: unknown): Buffer;
  describeIntent(root: string, draft: unknown): Description;
  prepareIntent(root: string, input: unknown, adapters: { runChecks: () => unknown[] }): unknown;
  verifyIntent(root: string, intent: unknown, actual: unknown): { message: string };
};

const roots: string[] = [];
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);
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
const guide = readFileSync(new URL('../../../AGENTS.md', import.meta.url), 'utf8');
const initial = [
  'one',
  ...Array.from({ length: 12 }, (_, index) => `line ${index}`),
  'last',
  '',
].join('\n');
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

function fixture(productionPath = 'code.txt') {
  const root = mkdtempSync(join(tmpdir(), 'uplift-delivery-intent-'));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, '-c', 'commit.gpgsign=false', ...args], { env }).toString();
  const put = (path: string, value: string) => {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, value);
  };
  git('init', '-q');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  put('AGENTS.md', guide);
  put(productionPath, initial);
  put('unrelated.txt', 'original\n');
  put('code.test.txt', 'initial test\n');
  git('add', '.');
  git('commit', '-qm', 'Initial fixture');
  const base = git('rev-parse', 'HEAD').trim();
  const proof = (path: string, fields: Record<string, unknown>) => {
    const bytes = JSON.stringify(fields);
    put('.git/' + path, bytes);
    return { kind: 'private', path, sha256: createHash('sha256').update(bytes).digest('hex') };
  };
  const draft = (patch: string) => ({
    id: 'fixture',
    base,
    scope: [productionPath],
    steps: [{ kind: 'production', message: 'Change code', testsFollow: false, patch }],
  });
  const inputs = (patch: string) => {
    const proposed = draft(patch);
    const description = describeIntent(root, proposed);
    const { binding } = description;
    const authorization = { origin: 'Fixture', scope: proposed.scope, binding };
    const review = {
      reviewer: 'A',
      brief: 'Independent fixture review',
      binding,
      verdicts: areas.map((area) => ({
        area,
        status: 'not-applicable',
        reason: 'Synthetic test fixture',
      })),
      findings: [],
    };
    const input = {
      ...proposed,
      authorization: {
        ...authorization,
        evidence: proof('evidence.txt', { kind: 'authorization', ...authorization }),
      },
      reviews: [{ ...review, evidence: proof('review.json', { kind: 'review', ...review }) }],
      blockers: [] as string[],
    };
    const check = { name: 'verify', status: 'pass', binding };
    const runChecks = () => [
      { ...check, evidence: proof('check.json', { kind: 'check', ...check }) },
    ];
    return { description, input, runChecks, proof };
  };
  return { root, git, put, base, inputs, draft };
}

it.each([
  'src/application/simulation/SimulationCoordinator.ts',
  'src/interfaces/composition/browserMain.ts',
  'src/interfaces/composition/bridgeTransport.ts',
  'src/application/headless/runScenario.ts',
  'src/domain/core/StateSliceRegistry.ts',
])(
  'requires two distinct reviews for a production-only intent touching %s',
  (path) => {
    const { root, git, put, base, inputs } = fixture(path);
    put(path, 'updated\n');
    const { description, input, runChecks, proof } = inputs(git('diff', '--', path));
    expect(() => prepareIntent(root, input, { runChecks })).toThrow(
      /insufficient distinct reviewers/,
    );
    expect(description).toMatchObject({ reviewers: 2, categories: ['persistence'] });
    const [first] = input.reviews;
    if (!first) throw new Error('fixture review missing');
    const { evidence: _firstReport, ...review } = first;
    const second = { ...review, reviewer: 'B', brief: 'Second independent fixture review' };
    const intent = prepareIntent(
      root,
      {
        ...input,
        reviews: [
          first,
          { ...second, evidence: proof('review-b.json', { kind: 'review', ...second }) },
        ],
      },
      { runChecks },
    );
    expect(
      verifyIntent(root, intent, {
        parent: base,
        completed: [],
        phase: 'post',
        tree: description.candidate.finalTree,
      }),
    ).toMatchObject({ message: 'Change code' });
  },
  30_000,
);

it('binds a selected hunk using a temporary index and rejects unrelated staged content and mode drift', () => {
  const { root, git, put, base, inputs } = fixture();
  put('code.txt', initial.replace('one\n', 'first\n').replace('last\n', 'end\n'));
  const full = git('diff', '-U1', '--', 'code.txt');
  const second = full.indexOf('\n@@', full.indexOf('\n@@') + 1);
  expect(second).toBeGreaterThan(0);
  const selected = full.slice(0, second + 1);
  put('code.txt', initial.replace('one\n', 'first\n'));
  git('add', 'code.txt');
  put('code.txt', initial.replace('one\n', 'first\n').replace('last\n', 'end\n'));
  put('unrelated.txt', 'staged unrelated\n');
  git('add', 'unrelated.txt');
  const priorIndex = git('write-tree').trim();
  const { description, input, runChecks } = inputs(selected);
  const intent = prepareIntent(root, input, { runChecks });
  expect(git('write-tree').trim()).toBe(priorIndex);
  expect(git('show', `${description.candidate.finalTree}:code.txt`)).toBe(
    initial.replace('one\n', 'first\n'),
  );
  expect(
    verifyIntent(root, intent, {
      completed: [],
      parent: base,
      phase: 'pre',
      tree: description.candidate.finalTree,
    }).message,
  ).toBe('Change code');
  expect(() =>
    verifyIntent(root, intent, { completed: [], parent: base, phase: 'pre', tree: priorIndex }),
  ).toThrow(/effective index/);
  git('reset', '-q', 'HEAD', '--', 'unrelated.txt');
  git('update-index', '--chmod=+x', 'code.txt');
  expect(() =>
    verifyIntent(root, intent, {
      completed: [],
      parent: base,
      phase: 'pre',
      tree: git('write-tree').trim(),
    }),
  ).toThrow(/effective index/);
}, 30_000);

it('requires exact authorization, distinct coverage and passing current check evidence', () => {
  const { root, git, put, base, inputs, draft } = fixture();
  put('code.txt', 'updated\n');
  const { description, input, runChecks, proof } = inputs(git('diff'));
  const intent = prepareIntent(root, input, { runChecks });
  const actual = {
    parent: base,
    completed: [],
    phase: 'post',
    tree: description.candidate.finalTree,
  };
  expect(() => prepareIntent(root, { ...input, authorization: undefined }, { runChecks })).toThrow(
    /authorization/,
  );
  expect(() =>
    prepareIntent(root, { ...input, blockers: ['Needs remediation'] }, { runChecks }),
  ).toThrow(/blockers/);
  expect(() => prepareIntent(root, { ...input, reviews: [] }, { runChecks })).toThrow(/reviewers/);
  const [review] = input.reviews;
  if (!review) throw new Error('fixture review missing');
  expect(() =>
    prepareIntent(
      root,
      { ...input, reviews: [review, { ...review, reviewer: 'a' }] },
      { runChecks },
    ),
  ).toThrow(/reviewers/);
  const { evidence: _previousReport, ...record } = review;
  const unverified = {
    ...record,
    verdicts: [{ area: 'G1', status: 'unverified', reason: 'No evidence' }],
  };
  const unverifiedReview = {
    ...unverified,
    evidence: proof('unverified.json', { kind: 'review', ...unverified }),
  };
  expect(() =>
    prepareIntent(root, { ...input, reviews: [unverifiedReview] }, { runChecks }),
  ).toThrow(/required coverage unverified: G1/);
  expect(() =>
    prepareIntent(root, input, {
      runChecks: () => runChecks().map((row) => ({ ...row, status: 'fail' })),
    }),
  ).toThrow(/failed/);
  const unresolved = {
    ...record,
    findings: [
      {
        finding: 'Unfixed behavior',
        findingDisposition: 'unresolved',
        reason: 'Needs remediation',
      },
    ],
  };
  const unresolvedReview = {
    ...unresolved,
    evidence: proof('unresolved.json', { kind: 'review', ...unresolved }),
  };
  expect(() =>
    prepareIntent(root, { ...input, reviews: [unresolvedReview] }, { runChecks }),
  ).toThrow(/unresolved review finding/);
  put('code.txt', 'another candidate\n');
  const second = draft(git('diff'));
  const secondBinding = describeIntent(root, second).binding;
  expect(() =>
    prepareIntent(
      root,
      {
        ...input,
        ...second,
        authorization: { ...input.authorization, binding: secondBinding },
      },
      { runChecks },
    ),
  ).toThrow(/authorization attestation/);
  put('.git/evidence.txt', 'different bytes\n');
  expect(() => verifyIntent(root, intent, actual)).toThrow(/digest mismatch/);
}, 30_000);

it('retains the highest obligation when an intermediate governance change is restored', () => {
  const { root, git, put, draft, base } = fixture();
  put('AGENTS.md', '# No active policy\n');
  const remove = git('diff', '--', 'AGENTS.md');
  git('add', 'AGENTS.md');
  put('AGENTS.md', guide);
  put('code.txt', 'updated\n');
  const restore = git('diff');
  const description = describeIntent(root, {
    ...draft(remove),
    base,
    scope: ['AGENTS.md', 'code.txt'],
    steps: [
      { kind: 'documentation', message: 'Remove guide', testsFollow: false, patch: remove },
      {
        kind: 'production',
        message: 'Restore guide and update code',
        testsFollow: false,
        patch: restore,
      },
    ],
  });
  expect(description.reviewers).toBe(2);
  expect(description.categories).toEqual(['governance']);
  expect(git('show', `${description.candidate.finalTree}:AGENTS.md`)).toBe(guide);
}, 30_000);

it('rejects mixed production and tests while permitting a standalone test step', () => {
  const { root, git, put, base } = fixture();
  put('code.txt', 'updated production\n');
  put('code.test.txt', 'updated test\n');
  expect(() =>
    describeIntent(root, {
      id: 'mixed',
      base,
      scope: ['code.txt', 'code.test.txt'],
      steps: [
        {
          kind: 'production',
          message: 'Mix production and tests',
          testsFollow: false,
          patch: git('diff'),
        },
      ],
    }),
  ).toThrow(/committed separately/);
  const standalone = describeIntent(root, {
    id: 'tests-only',
    base,
    scope: ['code.test.txt'],
    steps: [
      {
        kind: 'test',
        message: 'Test standalone behavior',
        testsFollow: false,
        patch: git('diff', '--', 'code.test.txt'),
      },
    ],
  });
  expect(git('show', `${standalone.candidate.finalTree}:code.txt`)).toBe(initial);
  expect(git('show', `${standalone.candidate.finalTree}:code.test.txt`)).toBe('updated test\n');
}, 30_000);

it('enforces the archival size bound for committed Git evidence before it can authorize a delivery', () => {
  const { root, git, put } = fixture();
  const evidence = 'p'.repeat(6 * 1024 * 1024 + 1);
  put('proof.json', evidence);
  git('add', 'proof.json');
  git('commit', '-qm', 'Retain verification fixture');
  const commit = git('rev-parse', 'HEAD').trim();
  const sha256 = createHash('sha256').update(evidence).digest('hex');
  expect(() => verifyEvidence(root, { kind: 'git', commit, path: 'proof.json', sha256 })).toThrow(
    /exceeds 6 MiB/,
  );
}, 30_000);
