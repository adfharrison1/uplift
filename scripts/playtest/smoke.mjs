/** Local headed canary. No browser library dependency or application setters. */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { createConnection } from 'node:net';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { terminateProcessTree } from '../verify.mjs';
import { browserEnvironment, browserLaunch, verifyBrowser } from './browser.mjs';

export const ORIGIN = 'http://127.0.0.1:5173';
export const MATRIX = '.agents/skills/uplift-playtest/references/maintenance-matrix.yaml';
export const REQUIRED_COMMANDS = [
  'open',
  'close',
  'goto',
  'run-code',
  'eval',
  'keydown',
  'keyup',
  'screenshot',
  'console',
  'list',
];

/**
 * Trusted argv only. One capped output budget, bounded lifetime, owned process group.
 * `options.terminate` replaces the process-tree terminator for tests.
 */
export function runProcess(command, args, options = {}) {
  const terminate = options.terminate ?? terminateProcessTree;
  return new Promise((done, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env === undefined ? process.env : { ...process.env, ...options.env },
      shell: false,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '',
      errors = '',
      bytes = 0,
      failure,
      stopping;
    // Called from abort, timeout and output listeners: a terminator that throws (such as
    // `EPERM` from signalling a group) must become this call's failure, never an uncaught
    // exception that kills the run before its own cleanup.
    const stop = (reason) => {
      failure ??= reason;
      stopping ??= Promise.resolve()
        .then(() => terminate(child.pid, { graceMs: 500 }))
        .catch((error) => {
          failure ??= error;
        });
    };
    const receive = (chunk, stderr) => {
      bytes += chunk.length;
      if (bytes > (options.maxBytes ?? 1024 * 1024)) {
        stop(new Error(`${command}: output cap exceeded`));
        return;
      }
      if (stderr) errors += chunk;
      else output += chunk;
    };
    child.stdout.on('data', (chunk) => receive(chunk, false));
    child.stderr.on('data', (chunk) => receive(chunk, true));
    const abort = () => stop(new Error('interrupted'));
    const timer = setTimeout(
      () => stop(new Error(`${command}: timeout`)),
      options.timeoutMs ?? 30_000,
    );
    options.signal?.addEventListener('abort', abort, { once: true });
    if (options.signal?.aborted) abort();
    child.once('error', (error) => {
      failure ??= error;
    });
    child.once('close', async (code) => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
      try {
        await stopping;
      } catch (error) {
        failure ??= error;
      }
      if (failure) reject(failure);
      else if (code !== 0) reject(new Error(`${command}: exit ${code}: ${errors || output}`));
      else done(output);
    });
  });
}
export function portOccupied(port = 5173) {
  return new Promise((done, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      done(true);
    });
    socket.once('error', (error) => {
      socket.destroy();
      if (error.code === 'ECONNREFUSED') done(false);
      else reject(error);
    });
    socket.once('timeout', () => {
      socket.destroy();
      reject(new Error('port probe timed out'));
    });
  });
}
export function parseProcesses(text) {
  return text
    .trim()
    .split('\n')
    .flatMap((line) => {
      const match = line
        .trim()
        // `lstart` is five fields whose order follows the locale (`Mon Dec  7` or `Mon  7 Dec`).
        .match(/^(\d+)\s+(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\d+)\s+(.*)$/);
      return match
        ? [
            {
              pid: +match[1],
              parent: +match[2],
              group: +match[3],
              started: match[4],
              command: match[5],
            },
          ]
        : [];
    });
}
/** Markers are generated for this launch, never an arbitrary session name or PID. */
export function browserOwnership(session, profile, host) {
  const groups = new Map();
  const matches = (row) =>
    row.command.includes(`cliDaemon.js ${session}`) ||
    row.command.includes(`--user-data-dir=${profile}`);
  const snapshot = async () =>
    parseProcesses(
      // The C locale keeps start times comparable between snapshots whatever the user's locale.
      await host.run('ps', ['-axo', 'pid=,ppid=,pgid=,lstart=,command='], {
        timeoutMs: 3000,
        env: { LC_ALL: 'C' },
      }),
    );
  return {
    async before() {
      if ((await snapshot()).some(matches))
        throw new Error('browser ownership marker already exists');
    },
    async capture() {
      const rows = await snapshot();
      for (const row of rows.filter((row) => matches(row) && row.pid === row.group)) {
        const prior = groups.get(row.group);
        groups.set(row.group, {
          root: row,
          members: [
            ...(prior?.members ?? []),
            ...rows.filter((member) => member.group === row.group),
          ],
        });
      }
      if (rows.some((row) => matches(row) && !groups.has(row.group)))
        throw new Error('browser ownership: expected isolated process group');
    },
    async assertBrowser(executable) {
      const rows = await snapshot();
      if (
        !rows.some(
          (row) =>
            row.command.startsWith(`${executable} `) &&
            row.command.includes(`--user-data-dir=${profile}`) &&
            groups.has(row.group),
        )
      )
        throw new Error(
          'browser ownership: verified executable is not running with the owned profile',
        );
    },
    async stop() {
      const rows = await snapshot();
      for (const [group, owned] of groups) {
        const current = rows.find((row) => row.pid === owned.root.pid);
        if (current && current.started !== owned.root.started)
          throw new Error('browser PID was reused; refusing teardown');
        if (
          rows.some(
            (row) =>
              row.group === group &&
              owned.members.some(
                (member) => member.pid === row.pid && member.started === row.started,
              ),
          )
        )
          await host.terminate(group, { graceMs: 500 });
      }
    },
  };
}
export function defaultHost() {
  return {
    cwd: process.cwd(),
    platform: process.platform,
    node: process.execPath,
    home: homedir(),
    codexHome: process.env.CODEX_HOME || join(homedir(), '.codex'),
    browserLaunch,
    fs,
    run: runProcess,
    port: portOccupied,
    terminate: terminateProcessTree,
    signals: process,
    sleep: (ms, signal) => delay(ms, undefined, { signal }),
    now: () => Date.now(),
    id: () => randomUUID(),
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
    startVite(cwd) {
      const child = spawn(
        process.execPath,
        [
          join(cwd, 'node_modules/vite/bin/vite.js'),
          '--host',
          '127.0.0.1',
          '--port',
          '5173',
          '--strictPort',
        ],
        { cwd, detached: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      let failure,
        bytes = 0;
      const consume = (chunk) => {
        bytes += chunk.length;
        if (bytes > 1024 * 1024) {
          failure = new Error('Vite output cap exceeded');
          void Promise.resolve()
            .then(() => terminateProcessTree(child.pid))
            .catch(() => undefined);
        }
      };
      child.stdout.on('data', consume);
      child.stderr.on('data', consume);
      child.once('error', (error) => {
        failure = error;
      });
      child.once('exit', (code) => {
        failure ??= new Error(`Vite startup/process exit ${code} (strictPort)`);
      });
      return {
        pid: child.pid,
        check() {
          if (failure) throw failure;
        },
      };
    },
    ownership: browserOwnership,
  };
}

/** A named blank-page launch; its route guard is installed before any game navigation. */
export async function withBrowser(host, directory, signal, action) {
  const launch = await host.browserLaunch(host);
  const session = `uplift-smoke-${host.id()}`,
    profile = join(directory, 'browser-profile');
  const owner = host.ownership(session, profile, host);
  const cli = (args, options = {}) =>
    host.run(launch.command, [...launch.prefix, `-s=${session}`, ...args], {
      cwd: directory,
      signal,
      env: browserEnvironment(directory),
      ...options,
    });
  await owner.before();
  let launched = false,
    result,
    failure;
  try {
    const listed = JSON.parse(await cli(['list', '--json']));
    if (!Array.isArray(listed.browsers) || listed.browsers.some((row) => row.name === session))
      throw new Error('session already exists or list is invalid');
    const config = join(directory, 'cli.config.json');
    await host.fs.writeFile(
      config,
      JSON.stringify({
        ...launch.config,
        browser: {
          ...launch.config.browser,
          contextOptions: {
            ...launch.config.browser?.contextOptions,
            viewport: launch.config.browser?.contextOptions?.viewport ?? {
              width: 1000,
              height: 700,
            },
            deviceScaleFactor:
              host.browserScale ?? launch.config.browser?.contextOptions?.deviceScaleFactor ?? 1,
          },
        },
      }),
    );
    launched = true; // Also clean a partially successful open.
    let openFailure;
    try {
      await cli(['open', '--headed', `--profile=${profile}`, `--config=${config}`, '--json']);
    } catch (error) {
      openFailure = error;
    }
    try {
      await owner.capture();
    } catch (error) {
      // Report the launch failure, not the ownership check it left behind.
      openFailure ??= error;
    }
    if (openFailure !== undefined) throw openFailure;
    if (launch.executable) await owner.assertBrowser(launch.executable);
    await verifyBrowser(cli, launch.version);
    result = await action(cli);
  } catch (error) {
    failure = error;
  } finally {
    if (launched) {
      try {
        await owner.capture();
      } catch (error) {
        failure ??= error;
      }
      try {
        await cli(['close'], { signal: undefined, timeoutMs: 3000 });
      } catch {
        /* Fall back to recorded, run-owned groups below; never global cleanup. */
      }
      try {
        await owner.stop();
        const listed = JSON.parse(
          await cli(['list', '--json'], { signal: undefined, timeoutMs: 3000 }),
        );
        if (listed.browsers.some((row) => row.name === session))
          failure ??= new Error('owned browser session remains after close');
      } catch (error) {
        failure ??= error;
      }
    }
  }
  if (failure) throw failure;
  return result;
}

/** Blocks every request outside the local game origin; run before any navigation. */
export const guard = `async page => {
  const diagnostics = { blocked: [], errors: [] };
  page.__upliftSmokeDiagnostics = diagnostics;
  page.on('pageerror', e => diagnostics.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') diagnostics.errors.push(m.text()); });
  const local = url => { const u = new URL(url); return (u.protocol === 'http:' || u.protocol === 'ws:') && u.hostname === '127.0.0.1' && u.port === '5173'; };
  await page.context().route('**/*', route => {
    if (local(route.request().url())) return route.continue();
    diagnostics.blocked.push(route.request().url()); return route.abort();
  });
  await page.context().routeWebSocket('**/*', route => {
    if (local(route.url())) route.connectToServer();
    else { diagnostics.blocked.push(route.url()); route.close(); }
  });
}`;
const contract = (expression) => `() => globalThis.__UPLIFT_AGENT_PLAYTEST__${expression}`;
export async function runSmoke(host = defaultHost()) {
  const abort = new globalThis.AbortController();
  let signalName, vite, directory;
  const onInterrupt = () => {
    signalName = 'SIGINT';
    abort.abort();
  };
  const onTerminate = () => {
    signalName = 'SIGTERM';
    abort.abort();
  };
  const timer = setTimeout(() => abort.abort(), 120_000);
  host.signals.on('SIGINT', onInterrupt);
  host.signals.on('SIGTERM', onTerminate);
  let failure;
  try {
    if (await host.port())
      throw new Error('127.0.0.1:5173 is occupied; existing process preserved');
    const matrix = parse(await host.fs.readFile(join(host.cwd, MATRIX), 'utf8'));
    const key = matrix.surfaces?.find((row) => row.id === 'controls')?.movement_key;
    if (!/^[a-z]$/.test(key ?? '') || !Number.isSafeInteger(matrix.contract_version))
      throw new Error('invalid matrix controls/contract version');
    directory = join(host.cwd, '.playtest', `smoke-${host.id()}`);
    await host.fs.mkdir(directory, { recursive: true });
    vite = host.startVite(host.cwd);
    const wait = async (predicate, timeoutMs, message) => {
      const deadline = host.now() + timeoutMs;
      while (host.now() < deadline) {
        abort.signal.throwIfAborted();
        vite.check();
        if (await predicate(Math.max(1, deadline - host.now()))) return;
        await host.sleep(100, abort.signal);
      }
      throw new Error(message);
    };
    await wait(() => host.port(), 30_000, 'Vite readiness timeout (30 s)');
    await withBrowser(host, directory, abort.signal, async (cli) => {
      await cli(['run-code', guard]);
      await cli(['goto', ORIGIN]);
      const evaluate = async (expression, options = {}) =>
        JSON.parse(await cli(['--raw', 'eval', expression], options));
      await wait(
        (remaining) =>
          evaluate('() => !!globalThis.__UPLIFT_AGENT_PLAYTEST__', { timeoutMs: remaining }),
        10_000,
        'contract polling timeout (10 s)',
      );
      const version = await evaluate(contract('.version'));
      if (version !== matrix.contract_version) throw new Error('contract version mismatch');
      await evaluate(contract('.capabilities()'));
      let before;
      await wait(
        async (remaining) => {
          before = await evaluate(contract('.summary()'), { timeoutMs: remaining });
          return before.state === 'drawing' && before.focusPosition !== null && !before.labMode;
        },
        10_000,
        'drawing state timeout',
      );
      try {
        await cli(['keydown', key]);
        await host.sleep(1000, abort.signal);
      } finally {
        await cli(['keyup', key], { signal: undefined, timeoutMs: 3000 });
      }
      const after = await evaluate(contract('.summary()'));
      const capture = join(directory, 'canvas.png');
      await cli([
        'run-code',
        `async page => { await page.locator('canvas').screenshot({path:${JSON.stringify(capture)},scale:'device',style:'[data-shell-layer="dev-hud"],[data-shell-layer="diegetic"]{visibility:hidden!important}'}); }`,
      ]);
      await host.fs.writeFile(join(directory, 'summary.json'), JSON.stringify(after, null, 2));
      const input = join(directory, 'input.json'),
        reportPath = join(directory, 'analysis.json');
      await host.fs.writeFile(input, JSON.stringify({ palette: after.palette }));
      await host.run(
        process.execPath,
        [
          join(host.cwd, 'scripts/playtest/analyse.mjs'),
          capture,
          '--input',
          input,
          '--out',
          reportPath,
        ],
        { cwd: host.cwd, signal: abort.signal, timeoutMs: 30_000 },
      );
      const report = JSON.parse(await host.fs.readFile(reportPath, 'utf8'));
      if (report.analysis?.flags?.blank !== false) throw new Error('blank or invalid capture');
      if (
        !Array.isArray(after.focusPosition) ||
        after.focusPosition.every((n, i) => n === before.focusPosition[i])
      )
        throw new Error('focus did not move');
      const first = await evaluate(contract('.entities({limit:2})'));
      const second =
        first.cursor === null
          ? null
          : await evaluate(contract(`.entities({limit:2,cursor:${JSON.stringify(first.cursor)}})`));
      const pages = second ? [first, second] : [first];
      if (
        pages.some(
          (p) =>
            p.error ||
            !Array.isArray(p.records) ||
            p.records.length > 2 ||
            p.stageId !== after.stageId ||
            p.generation !== after.generation,
        ) ||
        new Set(pages.flatMap((p) => p.records.map((r) => r.entityId))).size !==
          pages.reduce((n, p) => n + p.records.length, 0)
      )
        throw new Error('entity pages inconsistent');
      const consoleOutput = await cli(['--raw', 'console', 'error']);
      const diagnostics = JSON.parse(
        await cli(['--raw', 'run-code', 'async page => page.__upliftSmokeDiagnostics']),
      );
      if (
        diagnostics.errors.length ||
        diagnostics.blocked.length ||
        /\[ERROR\]/.test(consoleOutput)
      )
        throw new Error(`console or blocked-request errors: ${JSON.stringify(diagnostics)}`);
      vite.check();
      host.out(`Smoke passed; inspect ${capture}\n`);
    });
  } catch (error) {
    failure = error;
  } finally {
    clearTimeout(timer);
    host.signals.off('SIGINT', onInterrupt);
    host.signals.off('SIGTERM', onTerminate);
    if (vite?.pid) {
      try {
        await host.terminate(vite.pid, { graceMs: 500 });
      } catch (error) {
        failure ??= error;
      }
    }
  }
  if (failure) host.err(`Smoke failed: ${failure.message}\n`);
  return {
    exitCode: failure ? (signalName === 'SIGINT' ? 130 : signalName === 'SIGTERM' ? 143 : 1) : 0,
    directory,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length > 2) {
    process.stderr.write('usage: npm run playtest:smoke\n');
    process.exitCode = 1;
  } else process.exitCode = (await runSmoke()).exitCode;
}
