import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import process from 'node:process';
import { fail, gitEnvironment } from '../project-record-io.mjs';
import { deliveryDirectory, validateIntent, verifyIntent } from './intent.mjs';
import { deliveryGitText } from './policy.mjs';
import {
  activeIntent,
  archiveDelivery,
  cancelPreparedIntent,
  inspectProgress,
  processIsAlive,
  withDeliveryLock,
  writeDeliveryState,
} from './recovery.mjs';

// ps supplies only parent IDs. Darwin KERN_PROCARGS2 supplies the NUL-delimited argv.
// The kernel and process table are trusted; errors and ambiguous forms fail closed.
const darwinArguments = String.raw`
import ctypes as c, json, os, struct, subprocess, sys
lib = c.CDLL(None, use_errno=True)
pid = int(sys.argv[1])
for _ in range(12):
    if pid <= 1:
        break
    procpath = c.create_string_buffer(4096)
    if lib.proc_pidpath(pid, procpath, len(procpath)) <= 0:
        break
    if os.path.basename(os.fsdecode(procpath.value)) == 'git':
        mib = (c.c_int * 3)(1, 49, pid)
        length = c.c_size_t(0)
        if lib.sysctl(mib, 3, None, c.byref(length), None, 0) != 0 or length.value < 5:
            break
        buf = c.create_string_buffer(length.value)
        if lib.sysctl(mib, 3, buf, c.byref(length), None, 0) != 0:
            break
        raw = buf.raw[:length.value]
        argc = struct.unpack_from('i', raw)[0]
        tail = raw[4:].partition(b'\0')[2].lstrip(b'\0')
        argv = tail.split(b'\0', argc)
        if 1 <= argc < 10000 and len(argv) > argc:
            print(json.dumps({'pid': pid, 'argv': [item.decode('utf-8', 'strict') for item in argv[:argc]]}))
            sys.exit(0)
        break
    pid = int(subprocess.check_output(['/bin/ps', '-o', 'ppid=', '-p', str(pid)], text=True).strip())
sys.exit(1)
`;

function linuxArguments(pid) {
  for (let depth = 0; depth < 12 && pid > 1; depth++) {
    const status = readFileSync(`/proc/${pid}/status`, 'utf8');
    if (/^Name:\s+git$/m.test(status))
      return { pid, argv: readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0').slice(0, -1) };
    pid = Number(/^PPid:\s+(\d+)$/m.exec(status)?.[1]);
  }
  return undefined;
}

function invokingGit() {
  try {
    if (process.platform === 'darwin') {
      return JSON.parse(
        execFileSync('/usr/bin/python3', ['-I', '-c', darwinArguments, String(process.ppid)], {
          encoding: 'utf8',
          env: gitEnvironment(),
          stdio: ['ignore', 'pipe', 'ignore'],
          maxBuffer: 1024 * 1024,
        }),
      );
    }
    if (process.platform === 'linux') {
      const found = linuxArguments(process.ppid);
      if (found) return found;
    }
  } catch {
    // The diagnostic must not include argument bytes or a partial command.
  }
  fail('DELIVERY', 'unable to establish invoking Git command');
}

export function assertSupportedInvocation(argv) {
  if (!Array.isArray(argv) || typeof argv[0] !== 'string' || basename(argv[0]) !== 'git')
    fail('DELIVERY', 'unable to establish invoking Git command');
  let index = 1;
  for (; argv[index] === '-C' || argv[index] === '-c'; index += 2) {
    if (typeof argv[index + 1] !== 'string') fail('DELIVERY', 'unsupported Git invocation');
    if (argv[index] === '-c' && !/^commit\.gpgsign=(?:true|false)$/.test(argv[index + 1]))
      fail('DELIVERY', 'unsupported Git configuration override');
  }
  if (argv[index++] !== 'commit') fail('DELIVERY', 'unsupported Git invocation');
  let message = false;
  for (; index < argv.length; index++) {
    const option = argv[index];
    if (option === '-m' || option === '--message') {
      if (message || typeof argv[++index] !== 'string')
        fail('DELIVERY', 'unsupported commit message options');
      message = true;
    } else if (option.startsWith('--message=')) {
      if (message) fail('DELIVERY', 'unsupported commit message options');
      message = true;
    } else if (!['-a', '--all', '-q', '--quiet', '--cleanup=verbatim'].includes(option)) {
      fail('DELIVERY', 'unsupported commit options or pathspec');
    }
  }
}

function assertGitContext(root) {
  const args = [
    'rev-parse',
    '--path-format=absolute',
    '--absolute-git-dir',
    '--git-common-dir',
    '--show-toplevel',
  ];
  const disallowed = [
    'GIT_NAMESPACE',
    'GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES',
    'GIT_QUARANTINE_PATH',
    'GIT_REPLACE_REF_BASE',
    'GIT_SHALLOW_FILE',
  ];
  if (disallowed.some((name) => process.env[name] !== undefined))
    fail('DELIVERY', 'unsupported Git repository environment');
  let actual;
  try {
    actual = execFileSync('git', ['--no-replace-objects', ...args], {
      cwd: root,
      env: process.env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    fail('DELIVERY', 'unable to establish actual Git repository context');
  }
  if (actual !== deliveryGitText(root, args))
    fail('DELIVERY', 'actual Git repository context differs from the prepared repository');
}

function assertRepositoryState(root, state) {
  const gitDir = deliveryDirectory(root);
  for (const path of [
    'MERGE_HEAD',
    'CHERRY_PICK_HEAD',
    'REVERT_HEAD',
    'rebase-apply',
    'rebase-merge',
    'sequencer',
    'BISECT_START',
  ])
    if (existsSync(resolve(gitDir, path))) fail('DELIVERY', 'repository operation in progress');
  if (deliveryGitText(root, ['symbolic-ref', 'HEAD']) !== state.branch)
    fail('DELIVERY', 'current branch differs from prepared delivery');
}

function indexTree(root, index) {
  const source = resolve(
    root,
    index ?? deliveryGitText(root, ['rev-parse', '--git-path', 'index']),
  );
  if (!lstatSync(source).isFile()) fail('DELIVERY', 'effective index must be a regular file');
  const temporary = mkdtempSync(join(tmpdir(), 'uplift-effective-index-'));
  try {
    const copy = join(temporary, 'index');
    copyFileSync(source, copy);
    return deliveryGitText(root, ['write-tree'], { index: copy });
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

export function checkCommit(root, actual) {
  if (!['pre', 'post', 'message'].includes(actual.phase)) fail('DELIVERY', 'unknown check phase');
  const invocation = actual.hook ? invokingGit() : undefined;
  if (invocation) {
    assertSupportedInvocation(invocation.argv);
    assertGitContext(root);
  }
  return withDeliveryLock(root, () => {
    const intent = activeIntent(root);
    const { state, tip, completed, done } = inspectProgress(root, intent);
    if (done || completed.length !== state.completed.length)
      fail('DELIVERY', 'recover committed progress before the next check');
    assertRepositoryState(root, state);
    const tree = indexTree(root, actual.index);
    const step = verifyIntent(root, intent, { phase: actual.phase, completed, parent: tip, tree });
    if (!invocation) return step;
    const arm = { parent: tip, step: completed.length, phase: actual.phase, pid: invocation.pid };
    if (actual.phase === 'pre' && state.armed?.pid !== arm.pid && processIsAlive(state.armed?.pid))
      fail('DELIVERY', 'another Git process owns the current hook sequence');
    if (actual.phase !== 'pre') {
      const expectedPhase = actual.phase === 'post' ? 'pre' : 'post';
      if (
        state.armed?.phase !== expectedPhase ||
        state.armed.parent !== tip ||
        state.armed.step !== completed.length ||
        state.armed.pid !== arm.pid
      )
        fail('DELIVERY', 'previous hook check is missing or stale');
    }
    if (actual.phase === 'message' && actual.message !== step.message + '\n')
      fail('DELIVERY', 'commit message differs from approved step');
    writeDeliveryState(root, intent, { ...state, armed: arm });
    return step;
  });
}

export function recoverDelivery(
  root,
  id,
  { onStep, postCommit = false, cancel = false, index } = {},
) {
  return withDeliveryLock(root, () => {
    const intent = activeIntent(root, id);
    if (cancel) return cancelPreparedIntent(root, intent);
    const { state, completed, done } = inspectProgress(root, intent);
    if (completed.length !== state.completed.length) {
      onStep?.('before-progress');
      writeDeliveryState(root, intent, { ...state, completed, armed: null });
    }
    if (done) return { completed, receipt: archiveDelivery(root, intent, completed, { onStep }) };
    if (postCommit) return { completed };
    validateIntent(root, intent);
    assertRepositoryState(root, state);
    const tree = indexTree(root, index);
    const next = intent.candidate.steps[completed.length];
    const parent = completed.at(-1) ?? intent.candidate.base;
    const parentTree = deliveryGitText(root, ['rev-parse', `${parent}^{tree}`]);
    if (![parentTree, next.preTree, next.tree].includes(tree))
      fail('DELIVERY', 'unexpected staged content; preserved index');
    return { completed, next: completed.length + 1 };
  });
}
