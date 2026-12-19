import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';

const sourceRoot = process.cwd();
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);
const scratch = mkdtempSync(join(tmpdir(), 'uplift-retained-'));
const clone = join(scratch, 'clone');
const samplePath = 'README.md';
// The source inventory remains in history after its working paths are retired.
const baseline = '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474';
let originalGitBytes: Buffer;
let gitDigest: string;

interface LocatorModule {
  resolveRetainedLocator(root: string, locator: unknown): Buffer;
}
interface KnowledgeModule {
  checkRetainedKnowledge(root: string, inventory: unknown): string[];
  readKnowledgeInventory(root: string): Inventory;
}
interface Inventory {
  baseline: string;
  sources: {
    id: string;
    object: string;
    treatment: string;
    destination: string;
    summary: string;
  }[];
  evidence: { kind: string; commit: string; path: string; sha256: string }[];
}
async function loadModule<T>(name: string): Promise<T> {
  const path = resolve('scripts', name);
  expect(existsSync(path), `${name} implements the checker`).toBe(true);
  return (await import(pathToFileURL(path).href)) as T;
}

beforeAll(() => {
  execFileSync('git', ['clone', '--quiet', '--no-local', sourceRoot, clone], {
    env,
    stdio: 'pipe',
  });
  originalGitBytes = execFileSync('git', ['-C', clone, 'show', `${baseline}:${samplePath}`], {
    env,
  });
  gitDigest = createHash('sha256').update(originalGitBytes).digest('hex');
}, 15_000);
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

it('reads original Git bytes after the evidence has moved out of its live path', async () => {
  const { resolveRetainedLocator } = await loadModule<LocatorModule>('retained-evidence.mjs');
  const currentPath = join(clone, samplePath);
  const movedPath = join(scratch, 'moved');
  renameSync(currentPath, movedPath);
  try {
    expect(
      resolveRetainedLocator(clone, {
        kind: 'git',
        commit: baseline,
        path: samplePath,
        sha256: gitDigest,
      }),
    ).toEqual(originalGitBytes);
  } finally {
    renameSync(movedPath, currentPath);
  }
});

it('rejects changed bytes at a tracked worktree locator', async () => {
  const { resolveRetainedLocator } = await loadModule<LocatorModule>('retained-evidence.mjs');
  const path = join(clone, samplePath);
  const original = readFileSync(path);
  const sha256 = createHash('sha256').update(original).digest('hex');
  writeFileSync(path, 'changed evidence');
  try {
    expect(() => resolveRetainedLocator(clone, { kind: 'repo', path: samplePath, sha256 })).toThrow(
      /digest mismatch.*README\.md/,
    );
  } finally {
    writeFileSync(path, original);
  }
});

it('identifies a missing commit and path in a locator diagnostic', async () => {
  const { resolveRetainedLocator } = await loadModule<LocatorModule>('retained-evidence.mjs');
  const missing = 'a'.repeat(40);
  expect(() =>
    resolveRetainedLocator(clone, {
      kind: 'git',
      commit: missing,
      path: samplePath,
      sha256: gitDigest,
    }),
  ).toThrow(new RegExp(`${missing}.*README\\.md`));
});

it('checks inventory completeness against the source tree', async () => {
  const { checkRetainedKnowledge } = await loadModule<KnowledgeModule>(
    'check-retained-knowledge.mjs',
  );
  expect(checkRetainedKnowledge(clone, { baseline, sources: [], evidence: [] })).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/missing capability disposition/),
      expect.stringMatching(/missing archive disposition/),
    ]),
  );
});

it('rejects duplicate dispositions and changed source bindings', async () => {
  const { checkRetainedKnowledge } = await loadModule<KnowledgeModule>(
    'check-retained-knowledge.mjs',
  );
  const path = 'openspec/specs/direct-locomotion/spec.md';
  const id = `capability-${createHash('sha256').update(path).digest('hex').slice(0, 16)}`;
  const entry = {
    id,
    object: 'a'.repeat(40),
    treatment: 'shipped',
    destination: 'README.md',
    summary: 'Direct movement',
  };
  expect(
    checkRetainedKnowledge(clone, { baseline, sources: [entry, entry], evidence: [] }),
  ).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/duplicate source ID/),
      expect.stringMatching(/source object mismatch/),
    ]),
  );
});

function digest(bytes: string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function fixture(mismatch = false): {
  root: string;
  inventory: Inventory;
  archiveFile: string;
  blob: string;
  prepare: (...args: string[]) => string;
} {
  const root = mkdtempSync(join(scratch, 'records-'));
  const prepare = (...args: string[]) =>
    execFileSync(
      'git',
      ['-C', root, '-c', 'core.hooksPath=/dev/null', '-c', 'maintenance.auto=false', ...args],
      {
        env,
        encoding: 'utf8',
        stdio: 'pipe',
      },
    ).trim();
  prepare('init', '--quiet');
  const paths = [
    'openspec/roadmap.yaml',
    'openspec/defect-ledger.yaml',
    'notes/inbox.md',
    'design/look-library.md',
    'reviews/2026-11-08-root-and-branch/register.md',
    'notes/explorations/2026-12-07-proving-stage-physicality-and-art-pipeline/README.md',
    'notes/explorations/2026-12-07-reference-library-findings/README.md',
  ];
  const archive = 'openspec/changes/archive/2026-01-01-example';
  const archiveFile = `${archive}/unreferenced.md`;
  const spec = 'openspec/specs/example/spec.md';
  const proposal = 'Original archived bytes\n';
  const files = new Map(paths.map((path) => [path, '{}\n']));
  files.set('README.md', 'Current guide\n');
  files.set(spec, 'Baseline capability\n');
  files.set(`${archive}/proposal.md`, proposal);
  files.set(archiveFile, 'Additional archived material\n');
  files.set(
    `${archive}/defect-resolution.yaml`,
    JSON.stringify({
      change_id: 'example',
      preimages: {
        files: {
          'openspec/changes/example/proposal.md': mismatch ? '0'.repeat(64) : digest(proposal),
        },
      },
    }),
  );
  for (const [p, bytes] of files) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), bytes);
  }
  // Git writes only to this isolated fixture. The managed worktree index stays untouched.
  prepare('add', '.');
  prepare(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.test',
    'commit',
    '-q',
    '--no-gpg-sign',
    '-m',
    'Add fixture',
  );
  const commit = prepare('rev-parse', 'HEAD');
  const sources = [
    { kind: 'capability', path: spec },
    { kind: 'archive', path: archive },
  ].map(({ kind, path }) => ({
    id: `${kind}-${digest(path).slice(0, 16)}`,
    object: prepare('rev-parse', `HEAD:${path}`),
    treatment: 'historical',
    destination: 'README.md',
    summary: 'Traceable fixture',
  }));
  const evidence = paths.map((path) => ({
    kind: 'git',
    commit,
    path,
    sha256: digest(files.get(path) ?? ''),
  }));
  return {
    root,
    inventory: { baseline: commit, sources, evidence },
    archiveFile,
    blob: prepare('rev-parse', `HEAD:${archiveFile}`),
    prepare,
  };
}

it('rejects a missing archive blob even when its commit and tree are intact', async () => {
  const { checkRetainedKnowledge } = await loadModule<KnowledgeModule>(
    'check-retained-knowledge.mjs',
  );
  const { root, inventory, archiveFile, blob } = fixture();
  expect(checkRetainedKnowledge(root, inventory)).toEqual([]);
  unlinkSync(join(root, '.git/objects', blob.slice(0, 2), blob.slice(2)));
  expect(checkRetainedKnowledge(root, inventory).join('\n')).toContain(
    `${inventory.baseline}:${archiveFile}`,
  );
});

it('checks moved archive originals against their receipt preimages', async () => {
  const { checkRetainedKnowledge } = await loadModule<KnowledgeModule>(
    'check-retained-knowledge.mjs',
  );
  const { root, inventory } = fixture(true);
  expect(checkRetainedKnowledge(root, inventory).join('\n')).toContain(
    `archive preimage mismatch: ${inventory.baseline}:openspec/changes/archive/2026-01-01-example/proposal.md`,
  );
});

it('rejects an omitted supplemental locator, even when every remaining locator is valid', async () => {
  const { checkRetainedKnowledge } = await loadModule<KnowledgeModule>(
    'check-retained-knowledge.mjs',
  );
  const { root, inventory } = fixture();
  const { evidence, ...withoutEvidence } = inventory;
  expect(checkRetainedKnowledge(root, withoutEvidence).join('\n')).toMatch(/inventory: evidence:/);
  inventory.evidence = evidence.filter(({ path }) => path !== 'notes/inbox.md');
  expect(checkRetainedKnowledge(root, inventory)).toContain(
    'missing supplemental locator: notes/inbox.md',
  );
});

it('refuses untracked, ignored and escaping destinations', async () => {
  const { checkRetainedKnowledge } = await loadModule<KnowledgeModule>(
    'check-retained-knowledge.mjs',
  );
  const { root, inventory, prepare } = fixture();
  mkdirSync(join(root, '.playtest'));
  writeFileSync(join(root, '.git/info/exclude'), '.playtest/\n');
  writeFileSync(join(root, '.playtest/private.md'), 'local material');
  writeFileSync(join(root, 'untracked.md'), 'local material');
  prepare('add', '-f', '.playtest/private.md');
  const [row] = inventory.sources;
  expect(row).toBeDefined();
  if (!row) throw new Error('Missing fixture inventory row');
  for (const path of ['.playtest/private.md', 'untracked.md']) {
    row.destination = path;
    expect(checkRetainedKnowledge(root, inventory)).toContain(`nonportable destination: ${path}`);
  }
  row.destination = '../outside.md';
  expect(checkRetainedKnowledge(root, inventory).join('\n')).toMatch(/unsafe path/);
});

it('maps the timing and replay archives to their own consumers', async () => {
  const { readKnowledgeInventory } = await loadModule<KnowledgeModule>(
    'check-retained-knowledge.mjs',
  );
  const rows = readKnowledgeInventory(sourceRoot).sources;
  expect(rows.find(({ object }) => object.startsWith('4ad8b7c'))).toMatchObject({
    destination: 'tests/README.md',
    summary: expect.stringMatching(/replay and determinism/),
  });
  expect(rows.find(({ object }) => object.startsWith('45a22ad'))).toMatchObject({
    destination: 'src/application/README.md',
    summary: expect.stringMatching(/Fixed-step accumulation/),
  });
});
