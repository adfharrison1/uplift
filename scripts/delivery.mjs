import { spawnSync } from 'node:child_process';
import {
  accessSync,
  constants,
  existsSync,
  lstatSync,
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { digest, fail, gitEnvironment, safePath } from './project-record-io.mjs';
import { checkCommit, recoverDelivery } from './delivery/guard.mjs';
import {
  deliveryDirectory,
  describeIntent,
  intentBinding,
  prepareIntent,
  validateIntent,
} from './delivery/intent.mjs';
import { deliveryGit, deliveryGitText } from './delivery/policy.mjs';
import { activeIntent, registerIntent, withDeliveryLock } from './delivery/recovery.mjs';

function resolveBaseCheck(scripts, name, ancestors = []) {
  if (ancestors.includes(name)) fail('VERIFY', `cyclic base check: ${name}`);
  const script = scripts?.[name];
  if (typeof script !== 'string' || !script.trim()) fail('VERIFY', `missing base check: ${name}`);
  const delegated = /^\s*npm\s+(?:run|run-script)\s+([\w:-]+)\s*$/.exec(script);
  const lifecycle = /^\s*npm\s+t(?:est)?\s*$/.test(script);
  if (delegated || lifecycle)
    return resolveBaseCheck(scripts, delegated?.[1] ?? 'test', [...ancestors, name]);
  if (/\b(?:npm|npx|pnpm|yarn|bun)\b/.test(script))
    fail('VERIFY', `unsupported delegated base check: ${name}`);
  return script;
}

function runVerification(root, candidate, binding) {
  let previous;
  try {
    previous = activeIntent(root, candidate.id);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (previous) {
    if (intentBinding(previous.candidate) !== binding)
      fail('DELIVERY', 'existing intent ID belongs to a different candidate');
    return validateIntent(root, previous).checks;
  }
  const temporary = mkdtempSync(join(tmpdir(), 'uplift-delivery-verify-'));
  const scratch = join(temporary, 'checkout');
  const outputs = [];
  function run(command, args, env = gitEnvironment()) {
    const result = spawnSync(command, args, {
      cwd: scratch,
      env,
      encoding: 'utf8',
      maxBuffer: 6 * 1024 * 1024,
    });
    outputs.push({
      command,
      args,
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
      error: result.error?.message,
    });
    if (result.status !== 0) {
      if (command === 'npm' && result.stderr?.includes('ENOTCACHED'))
        fail('VERIFY', 'offline dependency cache is incomplete');
      fail('VERIFY', `isolated ${command} verification command failed`);
    }
    return result.stdout;
  }
  try {
    deliveryGitText(temporary, [
      'clone',
      '--local',
      '--no-hardlinks',
      '--no-checkout',
      '--',
      root,
      scratch,
    ]);
    deliveryGitText(scratch, [
      '-c',
      'core.hooksPath=/dev/null',
      'checkout',
      '--detach',
      candidate.base,
    ]);
    const baselineTree = deliveryGitText(scratch, ['rev-parse', 'HEAD^{tree}']);
    deliveryGitText(scratch, ['read-tree', '-m', '-u', baselineTree, candidate.finalTree]);
    if (deliveryGitText(scratch, ['write-tree']) !== candidate.finalTree)
      fail('VERIFY', 'isolated snapshot does not match approved final tree');
    const manifest = JSON.parse(deliveryGitText(root, ['show', `${candidate.base}:package.json`]));
    const checks = ['format:check', 'lint', 'typecheck', 'test'].map((name) => {
      const script = resolveBaseCheck(manifest.scripts, name);
      return { name, command: '/bin/sh', args: ['-c', script] };
    });
    const runner = join(temporary, 'base-verify.mjs');
    writeFileSync(runner, deliveryGit(root, ['show', `${candidate.base}:scripts/verify.mjs`]));
    const source = `import { runVerification } from ${JSON.stringify(pathToFileURL(runner).href)}; process.exitCode = (await runVerification({ checks: ${JSON.stringify(checks)} })).exitCode;`;
    run('npm', ['ci', '--offline', '--ignore-scripts']);
    const environment = gitEnvironment();
    const summaries = run(process.execPath, ['--input-type=module', '-e', source], {
      ...environment,
      PATH: join(scratch, 'node_modules/.bin') + delimiter + environment.PATH,
    });
    for (const { name } of checks)
      if (!summaries.split('\n').some((line) => line.startsWith(`PASS ${name} (`)))
        fail('VERIFY', `missing base check result: ${name}`);
    if (
      deliveryGitText(scratch, ['write-tree']) !== candidate.finalTree ||
      deliveryGitText(scratch, ['diff', '--name-only', '--', '.'])
    )
      fail('VERIFY', 'verification changed the approved snapshot');
    const bytes =
      JSON.stringify({ kind: 'check', name: 'verify', status: 'pass', binding, outputs }, null, 2) +
      '\n';
    const sha256 = digest(bytes);
    const repository = deliveryDirectory(root);
    mkdirSync(safePath(repository, 'uplift-delivery/checks'), { recursive: true, mode: 0o700 });
    const path = `uplift-delivery/checks/${sha256}.json`;
    const target = safePath(repository, path);
    try {
      writeFileSync(target, bytes, { mode: 0o600, flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST' || digest(readFileSync(target)) !== sha256) throw error;
    }
    chmodSync(target, 0o600);
    return [
      { name: 'verify', status: 'pass', binding, evidence: { kind: 'private', path, sha256 } },
    ];
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

function readInput(file) {
  if (!file) fail('DELIVERY', 'provide an input JSON file');
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function guardHookScripts(command, formatter = '') {
  return {
    'pre-commit': `#!/bin/sh\nset -eu\n${command} check --pre\n${formatter}\n${command} check --post\n`,
    'commit-msg': `#!/bin/sh\nexec ${command} check --message "$1"\n`,
    'post-commit': `#!/bin/sh\nexec ${command} recover --post-commit\n`,
  };
}

function assertInstalledHooks(root) {
  if (process.env.HUSKY === '0') fail('DELIVERY', 'delivery guard hooks are inactive');
  const installed = resolve(root, deliveryGitText(root, ['rev-parse', '--git-path', 'hooks']));
  const shellQuote = (value) => "'" + value.replaceAll("'", "'\\''") + "'";
  const command = `${shellQuote(process.execPath)} ${shellQuote(fileURLToPath(import.meta.url))}`;
  const expected = [
    guardHookScripts(command),
    guardHookScripts(command, 'npx lint-staged'),
    guardHookScripts('node scripts/delivery.mjs', 'npx lint-staged'),
  ];
  function matches(directory, scripts, executable) {
    try {
      return Object.entries(scripts).every(([hook, source]) => {
        const path = join(directory, hook);
        if (executable) accessSync(path, constants.X_OK);
        return lstatSync(path).isFile() && readFileSync(path, 'utf8') === source;
      });
    } catch {
      return false;
    }
  }
  if (expected.some((scripts) => matches(installed, scripts, true))) return;
  const husky = resolve(root, '.husky');
  const wrapper = '#!/usr/bin/env sh\n. "$(dirname "$0")/h"';
  const wrappers = Object.fromEntries(Object.keys(expected[0]).map((hook) => [hook, wrapper]));
  if (
    installed === join(husky, '_') &&
    matches(installed, wrappers, true) &&
    expected.some((scripts) => matches(husky, scripts, false))
  ) {
    const init = resolve(
      root,
      process.env.XDG_CONFIG_HOME || `${process.env.HOME ?? ''}/.config`,
      'husky/init.sh',
    );
    try {
      const dispatcher = readFileSync(join(installed, 'h'));
      const dependency = readFileSync(join(root, 'node_modules/husky/husky'));
      if (dispatcher.equals(dependency) && !existsSync(init)) return;
    } catch {
      // The CLI requires a recognised dispatcher before it hands control to Git.
    }
  }
  fail('DELIVERY', 'delivery guard hooks are inactive or unrecognised');
}

export function executeDelivery(root, args) {
  const [command, ...rest] = args;
  if (command === 'prepare') {
    if (rest.length === 2 && rest[0] === '--draft') return describeIntent(root, readInput(rest[1]));
    if (rest.length !== 1) fail('DELIVERY', 'usage: prepare [--draft] input.json');
    const intent = prepareIntent(root, readInput(rest[0]), { runChecks: runVerification });
    return withDeliveryLock(root, () => registerIntent(root, intent));
  }
  if (command === 'check') {
    let phase = 'pre';
    let hook = false;
    let message;
    if (rest.length) {
      const [mode, messagePath] = rest;
      const phases = new Map([
        ['--pre', 'pre'],
        ['--post', 'post'],
        ['--message', 'message'],
      ]);
      phase = phases.get(mode);
      if (!phase || rest.length !== (phase === 'message' ? 2 : 1))
        fail('DELIVERY', 'invalid hook check arguments');
      hook = true;
      if (phase === 'message') message = readFileSync(messagePath, 'utf8');
    }
    return checkCommit(root, { phase, hook, index: process.env.GIT_INDEX_FILE, message });
  }
  if (command === 'commit' && !rest.length) {
    const index = process.env.GIT_INDEX_FILE;
    const { message } = checkCommit(root, { phase: 'pre', index });
    assertInstalledHooks(root);
    const result = spawnSync('git', ['commit', '--cleanup=verbatim', '-m', message], {
      cwd: root,
      env: { ...gitEnvironment(), ...(index ? { GIT_INDEX_FILE: index } : {}) },
      stdio: 'inherit',
    });
    if (result.status !== 0) fail('DELIVERY', 'Git did not complete the approved step');
    return recoverDelivery(root, undefined, { postCommit: true });
  }
  if (command === 'recover' && rest.length <= 1) {
    const [id] = rest;
    return recoverDelivery(root, id === '--post-commit' || id === '--cancel' ? undefined : id, {
      postCommit: id === '--post-commit',
      cancel: id === '--cancel',
      index: process.env.GIT_INDEX_FILE,
    });
  }
  fail('DELIVERY', 'expected prepare, check, commit or recover');
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  try {
    const root = deliveryGitText(process.cwd(), ['rev-parse', '--show-toplevel']);
    const result = executeDelivery(root, process.argv.slice(2));
    if (process.argv[2] !== 'check' && process.argv[3] !== '--post-commit')
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
