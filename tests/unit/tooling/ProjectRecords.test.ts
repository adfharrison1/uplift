import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';
import { stringify } from 'yaml';

type Data = Record<string, unknown>;
interface Snapshot {
  roadmap: { entries: Data[] };
  ledger: { revision: number; entries: Data[] };
  inventory: Data;
  receipts: unknown[];
  pending: unknown[];
}
interface Records {
  readRecordSnapshot(root: string, source: 'legacy' | 'candidate'): Snapshot;
  compareRecordSnapshots(before: Snapshot, after: Snapshot): string[];
  prepareRecordCandidate(root: string, commit: string): void;
  fingerprintRecordSource(root: string, source: 'legacy' | 'candidate'): string;
  reconcileRecordSource(
    root: string,
    request: {
      expectedSource: string;
      expectedTarget: string;
      onStep?: (step: string) => void;
    },
  ): unknown;
  switchRecordSource(
    root: string,
    request: {
      from: 'legacy' | 'candidate';
      to: 'legacy' | 'candidate';
      expectedSource: string;
      expectedTarget: string;
      onStep?: (step: string) => void;
    },
  ): unknown;
}
interface ProjectStatus {
  execute(root: string, args: string[], options?: { onStep: (step: string) => void }): unknown;
  prepareArchive(root: string, id: string): unknown;
  withProjectLock<T>(root: string, run: () => T): T;
}
const script = resolve('scripts/project-records.mjs');
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
async function records(): Promise<Records> {
  expect(existsSync(script), 'portable record adapter exists').toBe(true);
  return (await import(pathToFileURL(script).href)) as Records;
}
async function projectStatus(): Promise<ProjectStatus> {
  return (await import(pathToFileURL(resolve('scripts/project-status.mjs')).href)) as ProjectStatus;
}
function put(root: string, path: string, content: unknown): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), typeof content === 'string' ? content : stringify(content));
}
function sha(bytes: string): string {
  return createHash('sha256').update(bytes).digest('hex');
}
function gitEnvironment(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
}
function fixture(
  withActiveChange = false,
  stableId = '2026-01-01-seed',
  archiveName = stableId,
): {
  root: string;
  commit: string;
  git: (...args: string[]) => string;
} {
  const root = mkdtempSync(join(tmpdir(), 'uplift-records-'));
  roots.push(root);
  const env = gitEnvironment();
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      ['-c', 'maintenance.auto=false', '-c', 'core.hooksPath=/dev/null', ...args],
      {
        cwd: root,
        env,
        stdio: 'pipe',
        encoding: 'utf8',
      },
    ).trim();
  const id = stableId;
  const proof = 'Independent review passed\n';
  const note = 'Archive artifact\n';
  const row = (change: string, fields: Data = {}) => ({
    id: change,
    title: change,
    milestone: 'M1',
    status: 'planned',
    depends_on: [],
    specs_modified: [],
    ...fields,
  });
  put(root, 'openspec/roadmap.yaml', {
    milestones: [{ id: 'M1', name: 'Foundation', outcome: 'Ready' }],
    entries: [
      row(id, { status: 'archived' }),
      row('reviewed', {
        status: 'done-by-review',
        delivery_ref: {
          kind: 'change',
          change_id: id,
          relative_path: 'proof.md',
          sha256: sha(proof),
        },
      }),
      row('later', { status: 'parked', revisit_when: 'Measure the installed build' }),
      row('next', { depends_on: ['reviewed', id] }),
    ],
  });
  put(root, 'openspec/defect-ledger.yaml', {
    schema_version: 1,
    revision: 0,
    legacy_archives: [archiveName],
    entries: [],
  });
  put(root, `openspec/changes/archive/${archiveName}/proof.md`, proof);
  put(root, `openspec/changes/archive/${archiveName}/notes.md`, note);
  put(root, 'proof.md', proof);
  if (withActiveChange) put(root, 'openspec/changes/next/proposal.md', 'Active original\n');
  git('init', '-q');
  git('add', '.');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    'commit',
    '-q',
    '--no-gpg-sign',
    '-m',
    'Fixture',
  );
  return { root, commit: git('rev-parse', 'HEAD'), git };
}

it('keeps a date-prefixed stable ID, closure evidence and declared ordering after legacy paths are absent', async () => {
  const api = await records();
  const { root, commit } = fixture();
  const before = api.readRecordSnapshot(root, 'legacy');
  api.prepareRecordCandidate(root, commit);
  renameSync(join(root, 'openspec'), join(root, 'offline-legacy'));
  const candidate = api.readRecordSnapshot(root, 'candidate');
  expect(candidate.inventory).toEqual({
    active: [],
    archives: ['2026-01-01-seed'],
    archiveIds: { '2026-01-01-seed': '2026-01-01-seed' },
  });
  expect(candidate.roadmap.entries.map(({ id }) => id)).toEqual([
    '2026-01-01-seed',
    'reviewed',
    'later',
    'next',
  ]);
  expect(candidate.roadmap.entries[2]).toMatchObject({
    revisit_when: 'Measure the installed build',
  });
  expect(api.compareRecordSnapshots(before, candidate)).toEqual([]);
});

function activation(api: Records, root: string, commit: string) {
  api.prepareRecordCandidate(root, commit);
  return {
    from: 'legacy' as const,
    to: 'candidate' as const,
    expectedSource: api.fingerprintRecordSource(root, 'legacy'),
    expectedTarget: api.fingerprintRecordSource(root, 'candidate'),
  };
}
function reversal(api: Records, root: string) {
  return {
    from: 'candidate' as const,
    to: 'legacy' as const,
    expectedSource: api.fingerprintRecordSource(root, 'candidate'),
    expectedTarget: api.fingerprintRecordSource(root, 'legacy'),
  };
}
function verified(status: ProjectStatus, root: string, commit: string, retained = false): void {
  put(
    root,
    'defect.json',
    JSON.stringify({
      id: 'D-1',
      summary: 'Broken behavior',
      source: [{ path: 'proof.md', anchor: 'first', description: 'Observed issue' }],
      severity: 'major',
      status: 'open',
      fixing_change: 'next',
    }),
  );
  status.execute(root, [
    'defects',
    'add',
    '--file',
    'defect.json',
    '--expect-ledger-revision',
    '0',
  ]);
  status.execute(root, [
    'defects',
    'transition',
    'D-1',
    '--to',
    'in_progress',
    '--expect-revision',
    '1',
    '--reason',
    'Work started',
  ]);
  const location = { path: 'proof.md', sha256: sha('Independent review passed\n') };
  const locator = retained ? { kind: 'git', commit, ...location } : { kind: 'repo', ...location };
  put(
    root,
    'verification.json',
    JSON.stringify({
      fix_ref: { kind: 'git', commit },
      tests: [{ command: 'verify', outcome: 'passed', locator }],
      reviews: [
        {
          reviewer: 'Independent reviewer',
          brief: 'Check behavior',
          disposition: 'passed',
          locator,
        },
      ],
    }),
  );
  status.execute(root, [
    'defects',
    'transition',
    'D-1',
    '--to',
    'verified',
    '--expect-revision',
    '2',
    '--reason',
    'Verified',
    '--evidence',
    'verification.json',
  ]);
}
const resolveArgs = [
  'defects',
  'resolve',
  'D-1',
  '--expect-revision',
  '3',
  '--expect-ledger-revision',
  '3',
  '--operation-id',
  'resolve-1',
  '--reason',
  'Verification passed',
];
const list = ['defects', 'list', '--include-resolved'];

it('resolves a verified legacy defect with an idempotent operation ID', async () => {
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit);
  const result = status.execute(root, resolveArgs);
  expect(result).toMatchObject({ revision: 4, entry: { id: 'D-1', status: 'resolved' } });
  expect(status.execute(root, resolveArgs)).toEqual(result);
  expect(status.execute(root, list)).toMatchObject({
    entries: [{ id: 'D-1', status: 'resolved' }],
  });
});

it('keeps legacy selected after interruption before activation and candidate selected after interruption after activation', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  const request = activation(api, root, commit);
  const crashAt = (point: string) => (step: string) => {
    if (step === point) throw new Error(point);
  };
  expect(() =>
    api.switchRecordSource(root, { ...request, onStep: crashAt('before-selection') }),
  ).toThrow('before-selection');
  expect(() =>
    api.switchRecordSource(root, { ...request, onStep: crashAt('after-selection') }),
  ).toThrow('after-selection');
  expect(status.execute(root, ['roadmap'])).toMatchObject({ next: 'next' });
  expect(() =>
    status.execute(root, ['defects', 'reconcile', '--cancel', '--change', 'next']),
  ).toThrow(/unknown or duplicate option --cancel/i);
  expect(() =>
    status.withProjectLock(root, () => api.switchRecordSource(root, reversal(api, root))),
  ).toThrow(/lock/i);
  expect(api.switchRecordSource(root, reversal(api, root))).toMatchObject({ source: 'legacy' });
});

it('fences stale activation inputs without changing either ledger', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  const request = activation(api, root, commit);
  verified(status, root, commit);
  expect(() => api.switchRecordSource(root, request)).toThrow(/source.*changed/i);
  expect(api.readRecordSnapshot(root, 'legacy').ledger.revision).toBe(3);
  expect(api.readRecordSnapshot(root, 'candidate').ledger.revision).toBe(0);
});

it('recovers a partial resolution once and refuses rollback after acceptance advanced', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit);
  api.switchRecordSource(root, activation(api, root, commit));
  const rollback = reversal(api, root);
  expect(() =>
    status.execute(root, resolveArgs, {
      onStep: (step) => {
        if (step === 'resolution-ledger-written') throw new Error('injected stop');
      },
    }),
  ).toThrow('injected stop');
  expect(() => status.execute(root, list)).toThrow(/pending.*resolve-1/i);
  const repaired = status.execute(root, [
    'defects',
    'reconcile',
    '--repair',
    '--operation-id',
    'resolve-1',
  ]);
  expect(repaired).toMatchObject({
    revision: 4,
    entry: { id: 'D-1', status: 'resolved', fixing_change: 'next', revision: 4 },
  });
  expect(status.execute(root, resolveArgs)).toEqual(repaired);
  expect(() => status.execute(root, [...resolveArgs.slice(0, -1), 'Conflicting reason'])).toThrow(
    /operation.*conflict/i,
  );
  expect(() => status.execute(root, [...resolveArgs.slice(0, -1), 'Verification passed '])).toThrow(
    /operation.*conflict/i,
  );
  expect(status.execute(root, list)).toMatchObject({
    entries: [{ id: 'D-1', status: 'resolved' }],
    pending: [],
  });
  expect(() => api.switchRecordSource(root, rollback)).toThrow(/stale.*rollback/i);
  expect(api.readRecordSnapshot(root, 'candidate').ledger.revision).toBe(4);
  expect(api.readRecordSnapshot(root, 'legacy').ledger.revision).toBe(3);
});

it('names the changed roadmap field and ledger history when operational parity breaks', async () => {
  const api = await records();
  const { root } = fixture();
  const before = api.readRecordSnapshot(root, 'legacy');
  const after = structuredClone(before);
  after.roadmap.entries.reverse();
  after.ledger.entries.push({ id: 'D-1', history: [{ operation: 'add' }] });
  const differences = api.compareRecordSnapshots(before, after).join('\n');
  expect(differences).toContain('roadmap.entries[0].id');
  expect(differences).toContain('ledger.entries');
});

it('rejects changed historic evidence without substituting baseline bytes for the changed working file', async () => {
  const api = await records();
  const { root, commit } = fixture();
  api.prepareRecordCandidate(root, commit);
  const proofPath = 'openspec/changes/archive/2026-01-01-seed/proof.md';
  put(root, proofPath, 'Altered working evidence\n');
  expect(() => api.readRecordSnapshot(root, 'candidate')).toThrow(/digest mismatch.*proof\.md/);
  expect(readFileSync(join(root, proofPath), 'utf8')).toBe('Altered working evidence\n');
});

it('fails closed when terminal receipt storage disappears after acceptance', async () => {
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit);
  status.execute(root, resolveArgs);
  renameSync(join(root, 'openspec/defect-resolutions'), join(root, 'missing-operations'));
  expect(() => status.execute(root, list)).toThrow(/resolution.*index/i);
});

it('reconciles an accepted candidate write to legacy once after interrupted rollback preparation', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit);
  api.switchRecordSource(root, activation(api, root, commit));
  status.execute(root, resolveArgs);
  const request = reversal(api, root);
  expect(() => api.switchRecordSource(root, request)).toThrow(/stale.*rollback/i);
  expect(() =>
    api.reconcileRecordSource(root, {
      ...request,
      onStep: (step) => {
        if (step === 'reconciliation-ledger-written') throw new Error('reconciliation stopped');
      },
    }),
  ).toThrow('reconciliation stopped');
  expect(status.execute(root, list)).toMatchObject({
    entries: [{ id: 'D-1', status: 'resolved' }],
  });
  expect(() =>
    status.execute(root, [
      'defects',
      'reopen',
      'D-1',
      '--new-id',
      'D-2',
      '--owner',
      'next',
      '--expect-ledger-revision',
      '4',
      '--reason',
      'Recurrence',
    ]),
  ).toThrow(/reconciliation.*pending/i);
  expect(api.reconcileRecordSource(root, request)).toMatchObject({ source: 'legacy' });
  expect(status.execute(root, resolveArgs)).toMatchObject({ revision: 4 });
  expect(
    api.compareRecordSnapshots(
      api.readRecordSnapshot(root, 'candidate'),
      api.readRecordSnapshot(root, 'legacy'),
    ),
  ).toEqual([]);
  expect(
    status.execute(root, [
      'defects',
      'reopen',
      'D-1',
      '--new-id',
      'D-2',
      '--owner',
      'next',
      '--expect-ledger-revision',
      '4',
      '--reason',
      'Recurrence',
    ]),
  ).toMatchObject({ revision: 5, entry: { id: 'D-2', reopened_from: { id: 'D-1' } } });
});

it('verifies test and review Git path evidence with both working locations absent', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit, true);
  api.switchRecordSource(root, activation(api, root, commit));
  renameSync(join(root, 'openspec'), join(root, 'offline-legacy'));
  renameSync(join(root, 'proof.md'), join(root, 'offline-proof.md'));
  expect(status.execute(root, resolveArgs)).toMatchObject({
    revision: 4,
    entry: { status: 'resolved' },
  });
  expect(status.execute(root, ['defects', 'reconcile', '--check'])).toEqual({
    ok: true,
    active: 0,
    resolved: 1,
  });
});

it('runs the portable CLI with an empty legacy directory and rejects competing or ambiguous state', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  const old = await oldStatus(root);
  api.switchRecordSource(root, activation(api, root, commit));
  renameSync(join(root, 'openspec'), join(root, 'offline-legacy'));
  const executable = resolve('scripts/project-status.mjs');
  const cli: ProjectStatus['execute'] = (cwd, args) =>
    JSON.parse(
      execFileSync(process.execPath, [executable, ...args], {
        cwd,
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    );
  verified({ ...status, execute: cli }, root, commit, true);
  put(root, 'update.json', JSON.stringify({ severity: 'minor' }));
  const change = [
    'defects',
    'update',
    'D-1',
    '--file',
    'update.json',
    '--expect-revision',
    '3',
    '--reason',
    'Review severity',
  ];

  const legacyRoot = join(root, 'openspec');
  mkdirSync(legacyRoot);
  const ledger = join(root, 'project/defect-ledger.yaml');
  const before = readFileSync(ledger, 'utf8');
  const partialLegacy = join(legacyRoot, 'roadmap.yaml');
  writeFileSync(partialLegacy, 'Unverified legacy state\n');
  expect(() => cli(root, change)).toThrow(/portable authority is missing the legacy writer fence/);
  expect(readFileSync(ledger, 'utf8')).toBe(before);
  expect(readFileSync(partialLegacy, 'utf8')).toBe('Unverified legacy state\n');
  rmSync(partialLegacy);

  const innerLock = join(legacyRoot, '.project-status.lock');
  writeFileSync(innerLock, '{"pid":12345,"operation":"project-status"}\n');
  expect(() => cli(root, change)).toThrow(/project lock held at openspec\/.project-status.lock/);
  expect(readFileSync(innerLock, 'utf8')).toContain('12345');
  expect(readFileSync(ledger, 'utf8')).toBe(before);
  rmSync(innerLock);

  expect(() => status.withProjectLock(root, () => cli(root, change))).toThrow(/project lock held/);
  expect(() => status.withProjectLock(root, () => old.execute(root, change))).toThrow(/lock held/i);
  expect(cli(root, change)).toMatchObject({ revision: 4, entry: { severity: 'minor' } });
  expect(readdirSync(legacyRoot)).toEqual([]);
  const resolution = [...resolveArgs];
  resolution[resolution.indexOf('--expect-revision') + 1] = '4';
  resolution[resolution.indexOf('--expect-ledger-revision') + 1] = '4';
  const result = cli(root, resolution);
  expect(result).toMatchObject({ revision: 5, entry: { status: 'resolved' } });
  expect(cli(root, resolution)).toEqual(result);
  expect(
    cli(root, [
      'defects',
      'reopen',
      'D-1',
      '--new-id',
      'D-2',
      '--owner',
      'next',
      '--expect-ledger-revision',
      '5',
      '--reason',
      'Recurrence',
    ]),
  ).toMatchObject({ revision: 6, entry: { id: 'D-2', reopened_from: { id: 'D-1' } } });
  expect(
    cli(root, [
      'defects',
      'transition',
      'D-2',
      '--to',
      'parked',
      '--expect-revision',
      '1',
      '--reason',
      'Wait for capture',
      '--revisit-when',
      'Capture becomes available',
    ]),
  ).toMatchObject({
    revision: 7,
    entry: { status: 'parked', revisit_when: 'Capture becomes available' },
  });
  expect(cli(root, ['defects', 'list', '--status', 'parked', '--include-resolved'])).toMatchObject({
    entries: [{ id: 'D-2', status: 'parked' }],
    pending: [],
  });
  expect(cli(root, ['defects', 'reconcile', '--check'])).toEqual({
    ok: true,
    active: 1,
    resolved: 1,
  });
}, 15_000);

it('reports that the legacy comparison command has retired in a portable-only checkout', async () => {
  const api = await records();
  const { root, commit } = fixture();
  api.switchRecordSource(root, activation(api, root, commit));
  rmSync(join(root, 'openspec'), { recursive: true });

  const result = spawnSync(process.execPath, [script, 'compare', '--legacy', '--candidate'], {
    cwd: root,
    encoding: 'utf8',
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain('The legacy record comparison command is retired.');
  expect(result.stderr).toContain('npm run defects -- reconcile --check');
  expect(result.stderr).toContain('npm run roadmap:next -- --json');
});

it('leaves a pre-move pending archive with legacy and identifies resume and cancel', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture(true);
  verified(status, root, commit, true);
  const legacyWriter = await oldStatus(root, migrationBase);
  legacyWriter.prepareArchive(root, 'next');
  const request = activation(api, root, commit);
  const legacy = api.fingerprintRecordSource(root, 'legacy');
  const candidate = api.fingerprintRecordSource(root, 'candidate');
  expect(() => api.switchRecordSource(root, request)).toThrow(/next.*prepared before the move/);
  expect(api.fingerprintRecordSource(root, 'legacy')).toBe(legacy);
  expect(api.fingerprintRecordSource(root, 'candidate')).toBe(candidate);
  expect(JSON.parse(readFileSync(join(root, 'project/record-source.json'), 'utf8'))).toMatchObject({
    source: 'legacy',
  });
});

it('rejects a moved pending archive, retains bad evidence, and activates only after fresh legacy repair', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit, git } = fixture(true);
  verified(status, root, commit, true);
  const legacyWriter = await oldStatus(root, migrationBase);
  legacyWriter.prepareArchive(root, 'next');
  const moved = 'openspec/changes/archive/2026-01-02-next';
  renameSync(join(root, 'openspec/changes/next'), join(root, moved));
  const request = activation(api, root, commit);
  expect(() => api.switchRecordSource(root, request)).toThrow(
    /next.*moved and still needs finalization/,
  );
  put(root, `${moved}/proposal.md`, 'Mismatched archive proof\n');
  expect(() => api.switchRecordSource(root, request)).toThrow(
    /preimage.*changed.*next\/proposal\.md/,
  );
  expect(readFileSync(join(root, moved, 'proposal.md'), 'utf8')).toBe('Mismatched archive proof\n');
  expect(JSON.parse(readFileSync(join(root, 'project/record-source.json'), 'utf8'))).toMatchObject({
    source: 'legacy',
  });
  put(root, `${moved}/proposal.md`, 'Active original\n');
  expect(
    legacyWriter.execute(root, ['defects', 'reconcile', '--repair', '--change', 'next']),
  ).toMatchObject({ state: 'finalized' });
  expect(() => api.switchRecordSource(root, request)).toThrow(/source records changed/);
  renameSync(join(root, 'project'), join(root, 'pre-recovery-candidate'));
  git('add', '--', 'openspec');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    'commit',
    '-q',
    '--no-gpg-sign',
    '-m',
    'Finalize fixture archive',
  );
  api.switchRecordSource(root, activation(api, root, git('rev-parse', 'HEAD')));
  renameSync(join(root, 'openspec'), join(root, 'offline-legacy'));
  expect(status.execute(root, list)).toMatchObject({
    entries: [{ id: 'D-1', status: 'resolved' }],
    pending: [],
  });
  expect(status.execute(root, ['defects', 'reconcile', '--check'])).toEqual({
    ok: true,
    active: 0,
    resolved: 1,
  });
}, 15_000);

it('recovers a process exit after the ledger write without reusing an orphaned temporary file', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit, true);
  api.switchRecordSource(root, activation(api, root, commit));
  const scriptUrl = pathToFileURL(resolve('scripts/project-status.mjs')).href;
  const run = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
    import { execute } from ${JSON.stringify(scriptUrl)};
    execute(process.cwd(), JSON.parse(process.argv[1]), {
      onStep(step) { if (step === 'resolution-ledger-written') process.exit(91); },
    });
  `,
      JSON.stringify(resolveArgs),
    ],
    { cwd: root, encoding: 'utf8' },
  );
  expect(run.stderr).toBe('');
  expect(run.status).toBe(91);
  // The fixture child has exited. Clear its process lock and preserve the authority fence.
  const processLock = join(root, '.project-status.lock');
  expect(readFileSync(processLock, 'utf8')).toContain(String(run.pid));
  rmSync(processLock);
  expect(readFileSync(join(root, 'openspec/.project-status.lock'), 'utf8')).toContain(
    'portable-record-authority',
  );
  const orphan = 'project/defect-receipts/operations/op-ojsxg33mozss2mi.json.project-status.tmp';
  put(root, orphan, 'Prior temporary bytes\n');
  expect(
    status.execute(root, ['defects', 'reconcile', '--repair', '--operation-id', 'resolve-1']),
  ).toMatchObject({ revision: 4, entry: { status: 'resolved' } });
  expect(status.execute(root, list)).toMatchObject({
    entries: [{ id: 'D-1', status: 'resolved' }],
    pending: [],
  });
  expect(readFileSync(join(root, orphan), 'utf8')).toBe('Prior temporary bytes\n');
});

const selectorPath = 'project/record-source.json';
const legacyLedgerPath = 'openspec/defect-ledger.yaml';
const portableLedgerPath = 'project/defect-ledger.yaml';
function readStores(root: string): string[] {
  return [legacyLedgerPath, portableLedgerPath].map((path) =>
    readFileSync(join(root, path), 'utf8'),
  );
}

const migrationBase = 'e084f192af4b9891eb216f823519a024bae7dfd8';

async function oldStatus(
  root: string,
  base = '8775c4722a5f0ade0f6b9eac019155b68b065d92',
): Promise<ProjectStatus> {
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const env = gitEnvironment();
  const modules = ['project-status.mjs', 'project-record-io.mjs', 'archive-spec-proof.mjs'];
  if (base === migrationBase) modules.push('project-records.mjs', 'retained-evidence.mjs');
  for (const module of modules) {
    const source = execFileSync(
      'git',
      ['-C', repositoryRoot, '--no-replace-objects', 'show', `${base}:scripts/${module}`],
      { env, encoding: 'utf8', stdio: 'pipe' },
    );
    put(root, `old-scripts/${module}`, source);
  }
  symlinkSync(join(repositoryRoot, 'node_modules'), join(root, 'node_modules'));
  return (await import(
    pathToFileURL(join(root, 'old-scripts/project-status.mjs')).href
  )) as ProjectStatus;
}

it('loads the intended historical writer despite a foreign Git directory', async () => {
  const local = fixture();
  const foreign = fixture(false, 'FOREIGN', '2026-01-01-FOREIGN');
  const foreignStatus = foreign.git('status', '--porcelain=v1', '--untracked-files=all');
  vi.stubEnv('GIT_DIR', join(foreign.root, '.git'));
  vi.stubEnv('GIT_WORK_TREE', foreign.root);
  let writer: ProjectStatus;
  try {
    writer = await oldStatus(local.root);
  } finally {
    vi.unstubAllEnvs();
  }
  expect(writer.execute(local.root, ['roadmap'])).toMatchObject({ next: 'next' });
  expect(foreign.git('status', '--porcelain=v1', '--untracked-files=all')).toBe(foreignStatus);
  expect(foreign.git('rev-parse', 'HEAD')).toBe(foreign.commit);
});

it('fences a preloaded legacy-only writer throughout portable authority and after an interrupted rollback', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  const old = await oldStatus(root);
  verified(status, root, commit);
  put(root, 'old-update.json', JSON.stringify({ severity: 'minor' }));
  const oldWrite = [
    'defects',
    'update',
    'D-1',
    '--expect-revision',
    '3',
    '--file',
    'old-update.json',
    '--reason',
    'Old writer',
  ];
  const request = activation(api, root, commit);
  expect(() =>
    api.switchRecordSource(root, {
      ...request,
      onStep: (step) => {
        if (step === 'legacy-writers-fenced') {
          expect(() => old.execute(root, oldWrite)).toThrow(/lock held/i);
          throw new Error('Interrupted before publishing authority');
        }
      },
    }),
  ).toThrow('Interrupted before publishing authority');
  expect(() =>
    api.switchRecordSource(root, {
      ...request,
      onStep: (step) => {
        if (step === 'after-selection') throw new Error('selection interrupted');
      },
    }),
  ).toThrow('selection interrupted');
  const stores = readStores(root);
  expect(() => old.execute(root, oldWrite)).toThrow(/lock held/i);
  expect(readStores(root)).toEqual(stores);
  const rollback = reversal(api, root);
  expect(() =>
    api.switchRecordSource(root, {
      ...rollback,
      onStep: (step) => {
        if (step === 'before-selection') throw new Error('rollback interrupted');
      },
    }),
  ).toThrow('rollback interrupted');
  expect(() => old.execute(root, oldWrite)).toThrow(/lock held/i);
  expect(readStores(root)).toEqual(stores);
  expect(api.switchRecordSource(root, rollback)).toMatchObject({ source: 'legacy' });
  expect(old.execute(root, oldWrite)).toMatchObject({ revision: 4, entry: { severity: 'minor' } });
});

it('publishes a prepared legacy selector and fails closed if it disappears after a portable write', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit, true);
  const request = activation(api, root, commit);
  const existedWhilePrepared = existsSync(join(root, selectorPath));
  api.switchRecordSource(root, request);
  status.execute(root, resolveArgs);
  const stores = readStores(root);
  rmSync(join(root, selectorPath));
  expect(() =>
    status.execute(root, [
      'defects',
      'transition',
      'D-1',
      '--to',
      'open',
      '--expect-revision',
      '3',
      '--reason',
      'Would rewrite inactive legacy',
    ]),
  ).toThrow(/record source.*selector|record_source.*selector/i);
  expect(readStores(root)).toEqual(stores);
  expect(existedWhilePrepared).toBe(true);
  put(root, selectorPath, 'invalid selector\n');
  expect(() => status.execute(root, list)).toThrow(/record source selector is corrupt/i);
  expect(readStores(root)).toEqual(stores);
  renameSync(join(root, 'project'), join(root, 'withdrawn-project'));
  expect(() => status.execute(root, list)).toThrow(/record source selector is missing/i);
  expect(readFileSync(join(root, legacyLedgerPath), 'utf8')).toBe(stores[0]);
});

it('uses distinct case-safe paths for case-only operation IDs and recovers the second exactly once', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit, true);
  api.switchRecordSource(root, activation(api, root, commit));
  const request = (id: string, operation: string, revision: string) => [
    'defects',
    'resolve',
    id,
    '--expect-revision',
    '3',
    '--expect-ledger-revision',
    revision,
    '--operation-id',
    operation,
    '--reason',
    'Verified independently',
  ];
  const first = request('D-1', 'Fix-A', '3');
  const second = request('D-2', 'fix-a', '7');
  const one = status.execute(root, first);
  status.execute(root, [
    'defects',
    'reopen',
    'D-1',
    '--new-id',
    'D-2',
    '--owner',
    'next',
    '--expect-ledger-revision',
    '4',
    '--reason',
    'Recurrence',
  ]);
  status.execute(root, [
    'defects',
    'transition',
    'D-2',
    '--to',
    'in_progress',
    '--expect-revision',
    '1',
    '--reason',
    'Investigate',
  ]);
  status.execute(root, [
    'defects',
    'transition',
    'D-2',
    '--to',
    'verified',
    '--expect-revision',
    '2',
    '--reason',
    'Verified',
    '--evidence',
    'verification.json',
  ]);
  expect(() =>
    status.execute(root, second, {
      onStep: (step) => {
        if (step === 'resolution-intent-written') throw new Error('Second prepared');
      },
    }),
  ).toThrow('Second prepared');
  const two = status.execute(root, ['defects', 'reconcile', '--repair', '--operation-id', 'fix-a']);
  expect(status.execute(root, first)).toEqual(one);
  expect(status.execute(root, second)).toEqual(two);
  const dir = join(root, 'project/defect-receipts/operations');
  const filenames = readdirSync(dir).filter((name) => name.startsWith('op-'));
  expect(filenames).toHaveLength(2);
  expect(new Set(filenames.map((file) => file.toLowerCase())).size).toBe(2);
  expect(status.execute(root, list)).toMatchObject({
    entries: [{ id: 'D-1' }, { id: 'D-2' }],
    pending: [],
  });
  expect(status.execute(root, ['defects', 'reconcile', '--check'])).toEqual({
    ok: true,
    active: 0,
    resolved: 2,
  });
});

it('rejects activation if valid working proof for a retired path has no verified immutable original', async () => {
  const api = await records();
  const { root, commit } = fixture();
  const request = activation(api, root, commit);
  const presentProof = 'Updated proof with matching reference\n';
  const archiveProof = 'openspec/changes/archive/2026-01-01-seed/proof.md';
  put(root, archiveProof, presentProof);
  for (const path of ['openspec/roadmap.yaml', 'project/roadmap.yaml']) {
    const old = readFileSync(join(root, path), 'utf8');
    put(root, path, old.replace(sha('Independent review passed\n'), sha(presentProof)));
  }
  const stores = readStores(root);
  const marker = existsSync(join(root, selectorPath))
    ? readFileSync(join(root, selectorPath), 'utf8')
    : null;
  expect(() =>
    api.switchRecordSource(root, {
      ...request,
      expectedSource: api.fingerprintRecordSource(root, 'legacy'),
      expectedTarget: api.fingerprintRecordSource(root, 'candidate'),
    }),
  ).toThrow(/(immutable|retained|withdraw).*proof\.md/i);
  expect(readStores(root)).toEqual(stores);
  expect(
    existsSync(join(root, selectorPath)) ? readFileSync(join(root, selectorPath), 'utf8') : null,
  ).toBe(marker);
});

it('does not substitute baseline bytes for missing new repo evidence', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  api.switchRecordSource(root, activation(api, root, commit));
  verified(status, root, commit);
  renameSync(join(root, 'proof.md'), join(root, 'withdrawn-proof.md'));
  const stores = readStores(root);
  expect(() => status.execute(root, list)).toThrow(/proof\.md/);
  expect(readStores(root)).toEqual(stores);
});

it('preflights legacy evidence before publishing rollback intent and leaves the selected writer usable', async () => {
  const api = await records();
  const status = await projectStatus();
  const { root, commit } = fixture();
  verified(status, root, commit);
  api.switchRecordSource(root, activation(api, root, commit));
  status.execute(root, resolveArgs);
  const request = reversal(api, root);
  renameSync(join(root, 'proof.md'), join(root, 'withdrawn-proof.md'));
  const stores = readStores(root);
  const marker = readFileSync(join(root, selectorPath), 'utf8');
  expect(() => api.reconcileRecordSource(root, request)).toThrow(/proof\.md/);
  expect(readStores(root)).toEqual(stores);
  expect(readFileSync(join(root, selectorPath), 'utf8')).toBe(marker);
  put(
    root,
    'new.json',
    JSON.stringify({
      id: 'D-2',
      summary: 'Another defect',
      source: [{ path: 'proof.md', anchor: 'test', description: 'Finding' }],
      severity: 'major',
      status: 'open',
      fixing_change: 'next',
    }),
  );
  expect(
    status.execute(root, ['defects', 'add', '--file', 'new.json', '--expect-ledger-revision', '4']),
  ).toMatchObject({ revision: 5 });
  renameSync(join(root, 'withdrawn-proof.md'), join(root, 'proof.md'));
  expect(api.reconcileRecordSource(root, reversal(api, root))).toMatchObject({ source: 'legacy' });
});

it('keeps a maximum-length stable ID when the calendar-prefixed archive directory is longer', async () => {
  const api = await records();
  const stable = 'Z'.repeat(128);
  const archive = `2026-01-01-${stable}`;
  const { root, commit } = fixture(false, stable, archive);
  api.prepareRecordCandidate(root, commit);
  expect(api.readRecordSnapshot(root, 'candidate').inventory).toMatchObject({
    archiveIds: { [archive]: stable },
  });
});
