import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import process from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { check, digest, fail, safePath } from '../project-record-io.mjs';
import { gitObjectId } from '../retained-evidence.mjs';
import {
  deliveryDirectory,
  deliveryId,
  intentBinding,
  readEvidenceFile,
  verifyEvidence,
} from './intent.mjs';
import { deliveryGit, deliveryGitText } from './policy.mjs';

const prefix = 'uplift-delivery';
const stateSchema = z
  .object({
    version: z.literal(1),
    binding: z.string().regex(/^[a-f0-9]{64}$/),
    branch: z.string().regex(/^refs\/heads\/[^\0\r\n ]+$/),
    completed: z.array(gitObjectId),
    armed: z
      .object({
        parent: gitObjectId,
        step: z.number().int().nonnegative(),
        phase: z.enum(['pre', 'post', 'message']),
        pid: z.number().int().positive(),
      })
      .strict()
      .nullable(),
  })
  .strict();

function location(root, path) {
  return safePath(deliveryDirectory(root), `${prefix}/${path}`);
}

function intentPath(root, id, name) {
  return location(root, `intents/${check(deliveryId, id, 'delivery ID')}/${name}`);
}

function readJson(path) {
  if (!lstatSync(path).isFile()) fail('DELIVERY', 'record must be a regular file');
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeAtomic(path, bytes) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    const fd = openSync(temporary, 'wx', 0o600);
    try {
      writeFileSync(fd, bytes);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temporary, path);
    const directory = openSync(dirname(path), 'r');
    try {
      fsyncSync(directory);
    } finally {
      closeSync(directory);
    }
  } finally {
    rmSync(temporary, { force: true });
  }
}

function writeJson(path, value) {
  writeAtomic(path, JSON.stringify(value, null, 2) + '\n');
}

export function withDeliveryLock(root, action) {
  const lock = location(root, 'worktree.lock');
  mkdirSync(dirname(lock), { recursive: true, mode: 0o700 });
  const fd = openSync(lock, 'a+', 0o600);
  try {
    const script = 'import fcntl; fcntl.flock(3, fcntl.LOCK_EX | fcntl.LOCK_NB)';
    const acquire = spawnSync('/usr/bin/python3', ['-I', '-c', script], {
      stdio: ['ignore', 'ignore', 'ignore', fd],
      timeout: 5000,
    });
    if (acquire.error) fail('DELIVERY', 'worktree lock requires system Python and OS file locking');
    if (acquire.status !== 0) fail('DELIVERY', 'worktree delivery lock held or unavailable');
    return action();
  } finally {
    closeSync(fd);
  }
}

export function activeIntent(root, id) {
  if (id === undefined) {
    const pointer = location(root, 'active.json');
    if (!existsSync(pointer)) fail('DELIVERY', 'no active delivery intent');
    id = readJson(pointer);
  }
  if (existsSync(intentPath(root, id, 'cancelled.json')))
    fail('DELIVERY', 'delivery has been cancelled');
  return readJson(intentPath(root, id, 'intent.json'));
}

export function deliveryState(root, intent) {
  const state = check(
    stateSchema,
    readJson(intentPath(root, intent.candidate.id, 'state.json')),
    'delivery progress',
  );
  if (
    state.binding !== intentBinding(intent.candidate) ||
    state.completed.length > intent.candidate.steps.length
  )
    fail('DELIVERY', 'progress does not match intent');
  return state;
}

export function writeDeliveryState(root, intent, state) {
  writeJson(
    intentPath(root, intent.candidate.id, 'state.json'),
    check(stateSchema, state, 'delivery progress'),
  );
}

function allEvidence(intent) {
  return [
    intent.authorization.evidence,
    ...intent.checks.map((item) => item.evidence),
    ...intent.reviews.map((item) => item.evidence),
  ];
}

export function registerIntent(root, intent) {
  const { id, base } = intent.candidate;
  const pointer = location(root, 'active.json');
  if (existsSync(pointer)) {
    const previous = readJson(intentPath(root, readJson(pointer), 'intent.json'));
    const previousId = previous.candidate.id;
    if (previousId === id && isDeepStrictEqual(previous, intent)) return previous;
    if (!existsSync(intentPath(root, previousId, 'cancelled.json'))) {
      const receipt = intentPath(root, previousId, 'receipt.json');
      if (!existsSync(receipt))
        fail('DELIVERY', 'finish or cancel active delivery before preparing another');
      const archive = readFileSync(intentPath(root, previousId, 'archive.json'));
      const prior = readJson(receipt);
      if (prior.id !== previousId || prior.archiveSha256 !== digest(archive))
        fail('DELIVERY', 'previous completion receipt conflicts with archive');
    }
  }
  const stateFile = intentPath(root, id, 'state.json');
  const intentFile = intentPath(root, id, 'intent.json');
  if (existsSync(intentFile) && !isDeepStrictEqual(readJson(intentFile), intent))
    fail('DELIVERY', 'delivery ID already exists with different intent');
  if (existsSync(intentPath(root, id, 'receipt.json')))
    fail('DELIVERY', 'delivery ID already completed');
  if (deliveryGitText(root, ['rev-parse', 'HEAD']) !== base)
    fail('DELIVERY', 'managed HEAD moved after preparation');
  const branch = deliveryGitText(root, ['symbolic-ref', 'HEAD']);
  for (const entry of allEvidence(intent)) {
    const bytes = verifyEvidence(root, entry);
    writeAtomic(intentPath(root, id, `evidence/${digest(bytes)}`), bytes);
  }
  const initial = {
    version: 1,
    binding: intentBinding(intent.candidate),
    branch,
    completed: [],
    armed: null,
  };
  if (existsSync(stateFile) && !isDeepStrictEqual(readJson(stateFile), initial))
    fail('DELIVERY', 'delivery ID already has different progress');
  if (!existsSync(intentFile)) writeJson(intentFile, intent);
  if (!existsSync(stateFile)) writeDeliveryState(root, intent, initial);
  writeJson(pointer, id);
  return intent;
}

function commitRecord(root, commit) {
  const bytes = deliveryGit(root, [
    'show',
    '-s',
    '--no-show-signature',
    '--format=format:%P%x00%T%x00%B',
    commit,
  ]);
  const [parents, tree, message] = bytes.toString('utf8').split('\0');
  return { parents, tree, message: message?.endsWith('\n') ? message.slice(0, -1) : undefined };
}

export function inspectProgress(root, intent) {
  const { base, steps } = intent.candidate;
  const state = deliveryState(root, intent);
  const tip = deliveryGitText(root, ['rev-parse', '--verify', state.branch]);
  if (state.completed.length === steps.length) {
    deliveryGit(root, ['merge-base', '--is-ancestor', state.completed.at(-1), tip]);
    let parent = base;
    for (const [index, commit] of state.completed.entries()) {
      const actual = commitRecord(root, commit);
      const expected = steps[index];
      if (
        actual.parents !== parent ||
        actual.tree !== expected.tree ||
        actual.message !== expected.message
      )
        fail('DELIVERY', 'recorded completed progress differs from immutable commits');
      parent = commit;
    }
    return { state, tip, completed: state.completed, done: true };
  }
  const history = deliveryGitText(root, [
    'rev-list',
    '--first-parent',
    '--reverse',
    `${base}..${tip}`,
  ])
    .split('\n')
    .filter(Boolean);
  if ((!history.length && tip !== base) || history.length < state.completed.length)
    fail('DELIVERY', 'recorded progress diverged from branch');
  const completed = [];
  let parent = base;
  for (const [index, commit] of history.slice(0, steps.length).entries()) {
    const actual = commitRecord(root, commit);
    const expected = steps[index];
    if (
      actual.parents !== parent ||
      actual.tree !== expected.tree ||
      actual.message !== expected.message
    )
      fail('DELIVERY', 'branch diverged from exact delivery prefix');
    if (
      index < state.completed.length
        ? commit !== state.completed[index]
        : index !== state.completed.length ||
          state.armed?.phase !== 'message' ||
          state.armed.step !== index ||
          state.armed.parent !== parent
    )
      fail('DELIVERY', 'unexpected commit in delivery sequence');
    completed.push(commit);
    parent = commit;
  }
  return { state, tip, completed, done: completed.length === steps.length };
}

export function processIsAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}

export function cancelPreparedIntent(root, intent) {
  const { id, base } = intent.candidate;
  const { state, tip, completed } = inspectProgress(root, intent);
  if (completed.length || tip !== base || processIsAlive(state.armed?.pid))
    fail('DELIVERY', 'cancellation requires unstarted delivery and no armed Git step');
  const target = intentPath(root, id, 'cancelled.json');
  if (!existsSync(target)) writeJson(target, { id, binding: state.binding, base });
  const pointer = location(root, 'active.json');
  if (existsSync(pointer) && readJson(pointer) === id) unlinkSync(pointer);
  return readJson(target);
}

export function archiveDelivery(root, intent, completed, { onStep } = {}) {
  const progress = inspectProgress(root, intent);
  if (!progress.done || JSON.stringify(progress.completed) !== JSON.stringify(completed))
    fail('DELIVERY', 'archive requires the exact complete sequence');
  const { id } = intent.candidate;
  const archive = intentPath(root, id, 'archive.json');
  const receipt = intentPath(root, id, 'receipt.json');
  const evidence = [...new Set(allEvidence(intent).map((entry) => entry.sha256))].sort();
  for (const hash of evidence)
    if (digest(readEvidenceFile(intentPath(root, id, `evidence/${hash}`))) !== hash)
      fail('DELIVERY', 'archived evidence bytes changed');
  const record = {
    version: 1,
    id,
    completed,
    intent,
    evidence,
    evidenceLimits: 'Recorded consent and reviewer identities require human confirmation.',
  };
  const expected = JSON.stringify(record, null, 2) + '\n';
  onStep?.('before-archive');
  if (!existsSync(archive)) writeAtomic(archive, expected);
  const actual = readFileSync(archive, 'utf8');
  if (actual !== expected) fail('DELIVERY', 'archive conflicts with existing record');
  onStep?.('after-archive');
  const result = { version: 1, id, archiveSha256: digest(actual), completed };
  if (!existsSync(receipt)) writeJson(receipt, result);
  const readback = readJson(receipt);
  if (JSON.stringify(readback) !== JSON.stringify(result))
    fail('DELIVERY', 'completion receipt conflicts with archive');
  return readback;
}
