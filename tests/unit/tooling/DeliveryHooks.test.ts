import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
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
const { registerIntent, withDeliveryLock } = (await import(
  new URL('../../../scripts/delivery/recovery.mjs', import.meta.url).href
)) as {
  registerIntent(root: string, intent: unknown): unknown;
  withDeliveryLock<T>(root: string, run: () => T): T;
};
const { assertSupportedInvocation } = (await import(
  new URL('../../../scripts/delivery/guard.mjs', import.meta.url).href
)) as { assertSupportedInvocation(argv: string[]): void };

const { guardHookScripts } = (await import(
  new URL('../../../scripts/delivery.mjs', import.meta.url).href
)) as { guardHookScripts(command: string): Record<string, string> };
const roots: string[] = [];
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);
const cli = fileURLToPath(new URL('../../../scripts/delivery.mjs', import.meta.url));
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
const quote = (path: string) => "'" + path.replaceAll("'", "'\\''") + "'";
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

function fixture({ pair = false, message = 'Update code', format = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'uplift-delivery-hook-'));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, '-c', 'commit.gpgsign=false', ...args], { env }).toString();
  const attempt = (args: string[], override = {}) =>
    spawnSync('git', ['-C', root, '-c', 'commit.gpgsign=false', ...args], {
      env: { ...env, ...override },
      encoding: 'utf8',
    });
  const head = () => git('rev-parse', 'HEAD').trim();
  const put = (path: string, text: string, mode = 0o644) =>
    writeFileSync(join(root, path), text, { mode });
  git('init', '-q');
  git('config', 'core.hooksPath', '.git/hooks');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  put('AGENTS.md', guide);
  put('code.txt', 'original\n');
  put('code.test.txt', 'original test\n');
  git('add', '.');
  git('commit', '-qm', 'Land inert policy');
  const base = head();
  put('code.txt', 'new production code\n');
  if (pair) put('code.test.txt', 'new test content\n');
  const patch = git('diff', '--', 'code.txt');
  let formatPatch: string | undefined;
  if (format) {
    git('add', 'code.txt');
    put('code.txt', 'formatted production code\n');
    formatPatch = git('diff', '--', 'code.txt');
    git('restore', '--staged', 'code.txt');
    put('code.txt', 'new production code\n');
  }
  const steps: Array<{
    kind: string;
    message: string;
    testsFollow: boolean;
    patch: string;
    formatPatch?: string;
  }> = [
    {
      kind: 'production',
      message,
      testsFollow: pair,
      patch,
      ...(formatPatch ? { formatPatch } : {}),
    },
  ];
  if (pair)
    steps.push({
      kind: 'test',
      message: 'Test code',
      testsFollow: false,
      patch: git('diff', '--', 'code.test.txt'),
    });
  const draft = {
    id: 'fixture',
    base,
    scope: pair ? ['code.txt', 'code.test.txt'] : ['code.txt'],
    steps,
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
  const command = `${quote(process.execPath)} ${quote(cli)}`;
  const preHook = (format = '') =>
    put(
      '.git/hooks/pre-commit',
      `#!/bin/sh\nset -eu\n${command} check --pre\n${format}\n${command} check --post\n`,
      0o755,
    );
  preHook();
  put('.git/hooks/commit-msg', `#!/bin/sh\nexec ${command} check --message "$1"\n`, 0o755);
  put('.git/hooks/post-commit', `#!/bin/sh\nexec ${command} recover --post-commit\n`, 0o755);
  return { root, git, attempt, put, head, base, message, preHook };
}

it('accepts a direct exact commit with flag-like message text and blocks amend forms before HEAD advances', () => {
  const { root, git, attempt, head, base, message } = fixture({
    message: 'Use --amend only in this message',
  });
  git('add', 'code.txt');
  for (const flag of ['--amend', '--amen']) {
    const rejected = attempt(['commit', flag, '--no-edit']);
    expect(rejected.stderr).toMatch(/unsupported commit/);
    expect(head()).toBe(base);
  }
  const extraBlank = attempt(['commit', '--cleanup=verbatim', '-m', message + '\n\n']);
  expect(extraBlank.stderr).toMatch(/commit message differs/);
  expect(head()).toBe(base);
  const result = attempt(['commit', '-m', message]);
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(git('show', '-s', '--format=%P%n%B').trim()).toBe(`${base}\n${message}`);
  expect(git('log', '-1', '--format=%s').trim()).toBe(message);
  const receipt = JSON.parse(
    readFileSync(join(root, '.git/uplift-delivery/intents/fixture/receipt.json'), 'utf8'),
  );
  expect(receipt.completed).toEqual([head()]);
  expect(receipt.archiveSha256).toMatch(/^[a-f0-9]{64}$/);
}, 30_000);

it('handles -a, fails closed on pathspec and missing invocation, and checks format drift', () => {
  const { root, git, attempt, head, base, message, preHook } = fixture();
  const noGit = spawnSync(process.execPath, [cli, 'check', '--pre'], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
  expect(noGit.stderr).toMatch(/establish invoking Git/);
  const partial = attempt(['commit', '-m', message, '--', 'code.txt']);
  expect(partial.stderr).toMatch(/unsupported commit/);
  expect(head()).toBe(base);
  preHook("printf 'wrong tree\\n' >code.txt\ngit add -- code.txt");
  expect(attempt(['commit', '-a', '-m', message]).stderr).toMatch(/effective index/);
  expect(head()).toBe(base);
  preHook();
  git('restore', '--staged', 'code.txt');
  writeFileSync(join(root, 'code.txt'), 'new production code\n');
  const accepted = attempt(['commit', '-a', '-m', message]);
  expect(accepted.stderr).toBe('');
  expect(accepted.status).toBe(0);
  expect(git('show', '-s', '--format=%P').trim()).toBe(base);
}, 30_000);

it('commits the independently approved post-format tree', () => {
  const { git, head, base, message, attempt, preHook } = fixture({ format: true });
  git('add', 'code.txt');
  const unformatted = git('write-tree').trim();
  preHook("printf 'formatted production code\\n' >code.txt\ngit add -- code.txt");
  const result = attempt(['commit', '-m', message]);
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(head()).not.toBe(base);
  expect(git('rev-parse', 'HEAD^{tree}').trim()).not.toBe(unformatted);
  expect(git('show', 'HEAD:code.txt')).toBe('formatted production code\n');
}, 30_000);

it('leaves HEAD intact with legacy hooks, missing intent, or a different parent', () => {
  const { root, git, put, head, base, message, attempt, preHook } = fixture();
  git('add', 'code.txt');
  put('.git/hooks/pre-commit', '#!/bin/sh\nexit 0\n', 0o755);
  const result = spawnSync(process.execPath, [cli, 'commit'], { cwd: root, env, encoding: 'utf8' });
  expect(result.stderr).toMatch(/guard hooks are inactive/);
  expect(head()).toBe(base);
  preHook();
  const pointer = join(root, '.git/uplift-delivery/active.json');
  const saved = readFileSync(pointer, 'utf8');
  rmSync(pointer);
  expect(attempt(['commit', '-m', message]).stderr).toMatch(/no active delivery intent/);
  expect(head()).toBe(base);
  put('.git/uplift-delivery/active.json', saved);
  const unrelated = git(
    'commit-tree',
    base + '^{tree}',
    '-p',
    base,
    '-m',
    'Unrelated parent',
  ).trim();
  git('update-ref', 'HEAD', unrelated, base);
  expect(attempt(['commit', '-m', message]).stderr).toMatch(/diverged|parent/);
  expect(head()).toBe(unrelated);
}, 30_000);

it('rechecks the actual index in the commit-message hook after formatting passes', () => {
  const { git, put, attempt, head, base, message } = fixture();
  git('add', 'code.txt');
  const command = `${quote(process.execPath)} ${quote(cli)}`;
  put(
    '.git/hooks/commit-msg',
    `#!/bin/sh\nset -e\ngit update-index --chmod=+x -- code.txt\nexec ${command} check --message "$1"\n`,
    0o755,
  );
  expect(attempt(['commit', '-m', message]).stderr).toMatch(/effective index differs.*message/);
  expect(head()).toBe(base);
}, 30_000);

it('refuses a different repository context while preserving both heads', () => {
  const { root, git, head, base, message, attempt } = fixture();
  const foreign = mkdtempSync(join(tmpdir(), 'uplift-delivery-foreign-'));
  roots.push(foreign);
  git('clone', '-q', '--local', '--no-hardlinks', root, foreign);
  const separateGit = (...args: string[]) =>
    execFileSync('git', ['-C', foreign, ...args], { env })
      .toString()
      .trim();
  separateGit('config', 'core.hooksPath', join(root, '.git/hooks'));
  git('add', 'code.txt');
  const result = attempt(['commit', '-m', message], {
    GIT_DIR: join(foreign, '.git'),
    GIT_WORK_TREE: root,
    GIT_INDEX_FILE: join(root, '.git/index'),
  });
  expect(result.stderr).toMatch(/repository context differs/);
  expect(head()).toBe(base);
  expect(separateGit('rev-parse', 'HEAD')).toBe(base);
}, 30_000);

it('uses the real alternate index and blocks changed second-step evidence after an adjacent production commit', () => {
  const { root, git, attempt, put, head, base, message } = fixture({ pair: true });
  const alternate = join(root, '.git', 'alternate-index');
  copyFileSync(join(root, '.git', 'index'), alternate);
  expect(attempt(['add', 'code.txt'], { GIT_INDEX_FILE: alternate }).status).toBe(0);
  const originalIndex = readFileSync(join(root, '.git', 'index'));
  const staged = attempt(['write-tree'], { GIT_INDEX_FILE: alternate }).stdout.trim();
  const preflight = spawnSync(process.execPath, [cli, 'check'], {
    cwd: root,
    env: { ...env, GIT_INDEX_FILE: alternate },
    encoding: 'utf8',
  });
  expect(preflight.stderr, `alternate tree ${staged}`).toBe('');
  const production = attempt(['commit', '-m', message], { GIT_INDEX_FILE: alternate });
  expect(production.stderr).toBe('');
  expect(production.status).toBe(0);
  expect(readFileSync(join(root, '.git', 'index'))).toEqual(originalIndex);
  const first = head();
  expect(attempt(['add', 'code.test.txt'], { GIT_INDEX_FILE: alternate }).status).toBe(0);
  const originalEvidence = readFileSync(join(root, '.git/proof.txt'), 'utf8');
  put('.git/proof.txt', 'changed evidence\n');
  expect(attempt(['commit', '-m', 'Test code'], { GIT_INDEX_FILE: alternate }).stderr).toMatch(
    /digest mismatch/,
  );
  expect(head()).toBe(first);
  put('.git/proof.txt', originalEvidence);
  const checks = readFileSync(join(root, '.git/check.json'), 'utf8');
  put('.git/check.json', 'stale check\n');
  expect(attempt(['commit', '-m', 'Test code'], { GIT_INDEX_FILE: alternate }).stderr).toMatch(
    /digest mismatch: check.json/,
  );
  expect(head()).toBe(first);
  put('.git/check.json', checks);
  expect(attempt(['commit', '-m', 'Test code'], { GIT_INDEX_FILE: alternate }).status).toBe(0);
  expect(git('rev-list', '--parents', '-2', 'HEAD').trim().split('\n')).toEqual([
    `${head()} ${first}`,
    `${first} ${base}`,
  ]);
}, 30_000);

it('blocks a merge and force-added Superpowers paths in direct and sequenced delivery', () => {
  const { root, git, attempt, put, head, base, message } = fixture();
  git('add', 'code.txt');
  put('.git/MERGE_HEAD', base + '\n');
  expect(attempt(['commit', '-m', message]).stderr).toMatch(/repository operation/);
  rmSync(join(root, '.git', 'MERGE_HEAD'));
  put('.superpowers', 'private\n');
  git('add', '-f', '.superpowers');
  expect(attempt(['commit', '-m', message]).stderr).toMatch(/effective index/);
  const sequence = spawnSync(process.execPath, [cli, 'commit'], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
  expect(sequence.stderr).toMatch(/effective index/);
  expect(head()).toBe(base);
}, 30_000);

it('parses argument boundaries and rejects ambiguous flags and aliases', () => {
  expect(() => assertSupportedInvocation(['git', 'commit', '-m', '--amend'])).not.toThrow();
  expect(() =>
    assertSupportedInvocation(['git', 'commit', '--message=contains --amen']),
  ).not.toThrow();
  for (const args of [
    ['git', 'ci', '-m', 'message'],
    ['git', 'commit', '--amen'],
    ['git', 'commit', '--', 'code.txt'],
    ['git commit -m message'],
  ])
    expect(() => assertSupportedInvocation(args)).toThrow(/unsupported|establish/);
}, 30_000);

it('rehearses legacy bootstrap, guarded activation, adjacent tests and the first ordinary delivery through public CLI', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'uplift-delivery-bootstrap-')));
  roots.push(root);
  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { env }).toString();
  const put = (path: string, bytes: string | Buffer, mode = 0o644) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes, { mode });
  };
  const installedCli = join(root, 'scripts/delivery.mjs');
  const call = (...args: string[]) =>
    spawnSync(process.execPath, [installedCli, ...args], { cwd: root, env, encoding: 'utf8' });
  const head = () => git('rev-parse', 'HEAD').trim();
  const manifest = {
    name: 'delivery-bootstrap',
    version: '1.0.0',
    'lint-staged': { '*': 'true' },
    scripts: {
      'format:check': 'test -f AGENTS.md',
      lint: 'test -f .husky/pre-commit',
      typecheck: 'test -f code.txt',
      test: 'npm run test:base',
      'test:base': 'test "$(cat code.txt)" != rejected',
    },
  };
  git('init', '-q');
  git('config', 'core.hooksPath', '.husky');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  put('AGENTS.md', '# Legacy guide\n');
  const legacySource = (path: string) =>
    execFileSync(
      'git',
      [
        '-C',
        fileURLToPath(new URL('../../../', import.meta.url)),
        '--no-replace-objects',
        'show',
        `e084f192af4b9891eb216f823519a024bae7dfd8:${path}`,
      ],
      { env, encoding: 'utf8' },
    );
  const legacyPre = legacySource('.husky/pre-commit');
  const legacyMessage = legacySource('.husky/commit-msg');
  put(
    '.husky/pre-commit',
    `#!/bin/sh\nset -e\n${legacyPre}\nprintf "legacy\\n" >>.git/legacy-hooks\n`,
    0o755,
  );
  put('.husky/commit-msg', `#!/bin/sh\n${legacyMessage}\n`, 0o755);
  put(
    'scripts/openspec-task-commit-check.mjs',
    legacySource('scripts/openspec-task-commit-check.mjs'),
  );
  put('.git/info/exclude', 'node_modules\n');
  symlinkSync(
    fileURLToPath(new URL('../../../node_modules', import.meta.url)),
    join(root, 'node_modules'),
    'dir',
  );
  put('code.txt', 'legacy\n');
  put('bootstrap.test.txt', 'initial\n');
  put('activation.test.txt', 'initial\n');
  put('package.json', JSON.stringify(manifest));
  put(
    'package-lock.json',
    JSON.stringify({
      name: manifest.name,
      version: manifest.version,
      lockfileVersion: 3,
      packages: { '': { name: manifest.name, version: manifest.version } },
    }),
  );
  put('scripts/verify.mjs', readFileSync(new URL('../../../scripts/verify.mjs', import.meta.url)));
  git('add', '.');
  git('commit', '-qm', 'Legacy baseline');
  const copies = [
    'delivery.mjs',
    'delivery/policy.mjs',
    'delivery/intent.mjs',
    'delivery/guard.mjs',
    'delivery/recovery.mjs',
    'project-record-io.mjs',
    'retained-evidence.mjs',
  ];
  for (const name of copies)
    put('scripts/' + name, readFileSync(new URL('../../../scripts/' + name, import.meta.url)));
  put('AGENTS.md', guide);
  git('add', 'scripts', 'AGENTS.md');
  git('commit', '-qm', 'Land inert delivery policy and tools');
  const production = head();
  put('bootstrap.test.txt', 'bootstrap verified\n');
  git('add', 'bootstrap.test.txt');
  git('commit', '-qm', 'Test inert delivery tools');
  expect(git('show', '-s', '--format=%P').trim()).toBe(production);
  expect(readFileSync(join(root, '.git/legacy-hooks'), 'utf8')).toBe('legacy\n'.repeat(3));

  function prepare(
    id: string,
    scope: string[],
    steps: Array<{ kind: string; message: string; testsFollow: boolean; patch: string }>,
    count: number,
    assessCoverage = true,
  ) {
    const draft = { id, base: head(), scope, steps };
    const { binding, coverageRisk } = describeIntent(root, draft);
    const proof = (name: string, fields: Record<string, unknown>) => {
      const path = `${id}-${name}.json`;
      const bytes = JSON.stringify(fields);
      put('.git/' + path, bytes);
      return { kind: 'private', path, sha256: createHash('sha256').update(bytes).digest('hex') };
    };
    const auth = { origin: 'Fixture owner', scope, binding };
    const reviews = Array.from({ length: count }, (_, index) => {
      const review = {
        reviewer: `Reviewer ${index + 1}`,
        brief: `Lens ${index + 1}`,
        binding,
        findings: [],
        verdicts: [...areas, ...(coverageRisk && assessCoverage ? ['coverage'] : [])].map(
          (area) => ({
            area,
            status: 'verified',
            reason: 'Disposable fixture evidence',
          }),
        ),
      };
      return { ...review, evidence: proof(`review-${index}`, { kind: 'review', ...review }) };
    });
    const input = {
      ...draft,
      blockers: [],
      authorization: {
        ...auth,
        evidence: proof('authorization', { kind: 'authorization', ...auth }),
      },
      reviews,
    };
    put('.git/input.json', JSON.stringify(input));
    const index = readFileSync(join(root, '.git/index'));
    const outcome = call('prepare', '.git/input.json');
    expect(readFileSync(join(root, '.git/index'))).toEqual(index);
    return outcome;
  }

  const command = `${quote(process.execPath)} ${quote(installedCli)}`;
  const hooks = guardHookScripts(command);
  for (const [name, hook] of Object.entries(hooks)) put('.husky/' + name, hook, 0o755);
  git('add', '-N', '.husky/post-commit');
  const activationPatch = git('diff', '--binary', '--', '.husky');
  put('activation.test.txt', 'guard verified\n');
  const activationTestPatch = git('diff', '--binary', '--', 'activation.test.txt');
  const activation = prepare(
    'activation',
    [...Object.keys(hooks).map((name) => '.husky/' + name), 'activation.test.txt'],
    [
      {
        kind: 'production',
        message: 'Activate verified delivery guard',
        testsFollow: true,
        patch: activationPatch,
      },
      {
        kind: 'test',
        message: 'Test delivery guard activation',
        testsFollow: false,
        patch: activationTestPatch,
      },
    ],
    2,
  );
  expect(activation.stderr).toBe('');
  expect(activation.status).toBe(0);
  git('add', '.husky');
  expect(call('check').status).toBe(0);
  const activated = call('commit');
  expect(activated.stderr).toBe('');
  expect(activated.status).toBe(0);
  const activationCommit = head();
  git('add', 'activation.test.txt');
  const adjacent = call('commit');
  expect(adjacent.stderr).toBe('');
  expect(adjacent.status).toBe(0);
  expect(git('show', '-s', '--format=%P').trim()).toBe(activationCommit);
  expect(JSON.parse(call('recover', 'activation').stdout).receipt.completed).toHaveLength(2);

  put('code.txt', 'rejected\n');
  put(
    'package.json',
    JSON.stringify({
      ...manifest,
      scripts: { ...manifest.scripts, test: 'exit 0', 'test:base': 'exit 0', verify: 'exit 0' },
    }),
  );
  const rejected = prepare(
    'rejected',
    ['code.txt', 'package.json'],
    [
      {
        kind: 'production',
        message: 'Attempt weaker checks',
        testsFollow: false,
        patch: git('diff', '--binary', '--', 'code.txt', 'package.json'),
      },
    ],
    2,
  );
  expect(rejected.stderr).toMatch(/isolated .*verification command failed/);
  git('restore', '--', 'package.json');
  put('code.txt', 'ordinary\n');
  const ordinary = prepare(
    'ordinary',
    ['code.txt'],
    [
      {
        kind: 'production',
        message: 'Update ordinary code',
        testsFollow: false,
        patch: git('diff', '--binary', '--', 'code.txt'),
      },
    ],
    1,
  );
  expect(ordinary.stderr).toBe('');
  expect(ordinary.status).toBe(0);
  const checkBytes = JSON.parse(ordinary.stdout).checks;
  const location = join(root, '.git/uplift-delivery');
  const pointer = join(location, 'active.json');
  const state = join(location, 'intents/ordinary/state.json');
  for (const missing of [[pointer], [pointer, state]]) {
    missing.forEach((path) => rmSync(path));
    const recovered = call('prepare', '.git/input.json');
    expect(recovered.stderr).toBe('');
    expect(recovered.status).toBe(0);
    expect(JSON.parse(recovered.stdout).checks).toEqual(checkBytes);
  }

  git('add', 'code.txt');
  expect(call('commit').status).toBe(0);
  const archived = JSON.parse(call('recover', 'ordinary').stdout);
  expect(archived.receipt.completed).toEqual([head()]);
  const configScope = ['vitest.config.mjs'];
  const configSteps = () => [
    {
      kind: 'production',
      message: 'Record test configuration',
      testsFollow: false,
      patch: git('diff', '--binary', '--', 'vitest.config.mjs'),
    },
  ];
  put('vitest.config.mjs', 'export default { test: { exclude: ["**/*.test.*"] } };\n');
  git('add', '-N', 'vitest.config.mjs');
  expect(prepare('config-narrowed', configScope, configSteps(), 1).stderr).toMatch(
    /insufficient distinct reviewers/,
  );
  put('vitest.config.mjs', 'export default {};\n');
  expect(prepare('config-no-coverage', configScope, configSteps(), 2, false).stderr).toMatch(
    /reviewer must assess coverage/,
  );
  const config = prepare('config-reviewed', configScope, configSteps(), 2);
  expect(config.stderr).toBe('');
  expect(config.status).toBe(0);
  git('add', 'vitest.config.mjs');
  expect(call('commit').status).toBe(0);
  expect(JSON.parse(call('recover', 'config-reviewed').stdout).receipt.completed).toEqual([head()]);
  expect(readFileSync(join(root, '.git/legacy-hooks'), 'utf8')).toBe('legacy\n'.repeat(3));
}, 60_000);

it('recognises the installed Husky adapter and refuses an init script when XDG is empty', () => {
  const { root, git, put, head, base, message } = fixture();
  const scripts = guardHookScripts(`${quote(process.execPath)} ${quote(cli)}`);
  mkdirSync(join(root, '.husky/_'), { recursive: true });
  mkdirSync(join(root, 'node_modules/husky'), { recursive: true });
  const dispatcher = readFileSync(
    new URL('../../../node_modules/husky/husky', import.meta.url),
    'utf8',
  );
  put('node_modules/husky/husky', dispatcher);
  put('.husky/_/h', dispatcher);
  for (const [name, script] of Object.entries(scripts)) {
    put('.husky/' + name, script);
    put('.husky/_/' + name, '#!/usr/bin/env sh\n. "$(dirname "$0")/h"', 0o755);
  }
  git('config', 'core.hooksPath', '.husky/_');
  git('add', 'code.txt');
  const home = join(root, '.git/fixture-home');
  const init = join(home, '.config/husky/init.sh');
  mkdirSync(dirname(init), { recursive: true });
  writeFileSync(init, 'export HUSKY=0\n');
  const commit = () =>
    spawnSync(process.execPath, [cli, 'commit'], {
      cwd: root,
      env: { ...env, HOME: home, XDG_CONFIG_HOME: '' },
      encoding: 'utf8',
    });
  expect(commit().stderr).toMatch(/guard hooks are inactive/);
  expect(head()).toBe(base);
  rmSync(init);
  const accepted = commit();
  expect(accepted.stderr).toBe('');
  expect(accepted.status).toBe(0);
  expect(git('show', '-s', '--format=%P%n%B').trim()).toBe(`${base}\n${message}`);
}, 30_000);
