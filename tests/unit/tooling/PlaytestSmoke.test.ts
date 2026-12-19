import { spawn, type ChildProcess } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
interface RunOptions {
  cwd?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  env?: Readonly<Record<string, string>>;
  terminate?: (pid: number, options: { graceMs: number }) => Promise<void>;
}
interface Result {
  exitCode: number;
  directory: string;
}
interface ProcessRow {
  pid: number;
  parent: number;
  group: number;
  started: string;
  command: string;
}
interface Ownership {
  before(): Promise<void>;
  capture(): Promise<void>;
  assertBrowser(executable: string): Promise<void>;
  stop(): Promise<void>;
}
interface Smoke {
  runSmoke(host: Record<string, unknown>): Promise<Result>;
  browserOwnership(session: string, profile: string, host: Record<string, unknown>): Ownership;
  parseProcesses(text: string): ProcessRow[];
  runProcess(
    command: string,
    args: string[],
    options?: RunOptions & { maxBytes?: number },
  ): Promise<string>;
}
const smoke = (await import(pathToFileURL(join(root, 'scripts/playtest/smoke.mjs')).href)) as Smoke;
const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((path) => fs.rm(path, { recursive: true, force: true })));
});
async function fixture() {
  const cwd = await fs.mkdtemp(join(tmpdir(), 'uplift-smoke-'));
  dirs.push(cwd);
  const matrix = '.agents/skills/uplift-playtest/references/maintenance-matrix.yaml';
  await fs.mkdir(join(cwd, matrix, '..'), { recursive: true });
  await fs.copyFile(join(root, matrix), join(cwd, matrix));
  const calls: {
      command: string;
      args: string[];
      timeoutMs: number | undefined;
      cwd: string | undefined;
    }[] = [],
    terminated: number[] = [],
    phases: string[] = [];
  const messages: string[] = [];
  const sessions = new Set(['unrelated']);
  const signals = new EventEmitter();
  const state = {
    occupied: false,
    startupFailure: false,
    contract: true,
    moved: true,
    blank: false,
    errors: [] as string[],
    blocked: [] as string[],
    closeFailure: false,
    interrupt: false,
    pageMismatch: false,
    profileOpen: false,
    openFailure: false,
    captureFailure: false,
    product: 'Chrome/145.0.7632.6',
  };
  let tick = 0,
    sequence = 0,
    summaryReads = 0,
    viteStarted = false;
  const summary = () => ({
    state: 'drawing',
    labMode: false,
    focusPosition: [summaryReads++ === 0 || !state.moved ? 0 : 1, 0, 0],
    palette: { floor: '#ffffff' },
    stageId: 'stage',
    generation: 1,
  });
  const host = {
    cwd,
    fs,
    signals,
    now: () => tick,
    id: () => `run${sequence++}`,
    out: () => undefined,
    err: (text: string) => {
      messages.push(text);
    },
    port: async () => state.occupied || viteStarted,
    startVite: () => {
      viteStarted = true;
      phases.push('vite');
      return {
        pid: 501,
        check: () => {
          if (state.startupFailure) throw new Error('strictPort startup failure');
        },
      };
    },
    terminate: async (pid: number, options: { graceMs: number }) => {
      expect(options.graceMs).toBe(500);
      terminated.push(pid);
    },
    sleep: async (ms: number, signal: AbortSignal) => {
      tick += ms;
      if (state.interrupt && ms === 1000) signals.emit('SIGINT');
      signal.throwIfAborted();
    },
    ownership: (): Ownership => ({
      before: async () => {
        phases.push('before');
      },
      capture: async () => {
        phases.push('capture');
        if (state.captureFailure)
          throw new Error('browser ownership: expected isolated process group');
      },
      assertBrowser: async () => {
        phases.push('assert-browser');
      },
      stop: async () => {
        phases.push('owned-stop');
        sessions.forEach((s) => {
          if (s !== 'unrelated') sessions.delete(s);
        });
        state.profileOpen = false;
      },
    }),
    browserLaunch: async (): Promise<{
      command: string;
      prefix: string[];
      config: object;
      version?: string;
      executable?: string;
    }> => ({ command: 'playwright', prefix: ['cli'], config: {} }),
    run: async (command: string, args: string[], options: RunOptions = {}) => {
      calls.push({ command, args, timeoutMs: options.timeoutMs, cwd: options.cwd });
      options.signal?.throwIfAborted();
      if (command !== 'playwright') {
        const out = args[args.indexOf('--out') + 1];
        if (!out) throw new Error('missing analysis output');
        await fs.writeFile(out, JSON.stringify({ analysis: { flags: { blank: state.blank } } }));
        return '';
      }
      const session = args.find((arg) => arg.startsWith('-s='))?.slice(3) ?? '';
      if (args.includes('list'))
        return JSON.stringify({ browsers: [...sessions].map((name) => ({ name })) });
      if (args.includes('open')) {
        if (state.openFailure) throw new Error('browser launch failed');
        sessions.add(session);
        state.profileOpen = true;
        return JSON.stringify({ session, pid: 701 });
      }
      if (args.includes('close')) {
        if (state.closeFailure) throw new Error('close failed');
        sessions.delete(session);
        return '';
      }
      if (args.includes('run-code') && args.at(-1)?.includes('Browser.getVersion'))
        return JSON.stringify(state.product);
      if (args.includes('eval')) {
        const expression = args[args.indexOf('eval') + 1] ?? '';
        if (expression.includes('!!globalThis')) return JSON.stringify(state.contract);
        if (expression.endsWith('.version')) return '1';
        if (expression.includes('capabilities')) return '{}';
        if (expression.includes('summary')) return JSON.stringify(summary());
        if (expression.includes('entities'))
          return JSON.stringify({
            stageId: 'stage',
            generation: state.pageMismatch ? 2 : 1,
            records: [
              { entityId: expression.includes('cursor:') ? 'three' : 'one' },
              ...(expression.includes('cursor:') ? [] : [{ entityId: 'two' }]),
            ],
            cursor: expression.includes('cursor:') ? null : 'next',
          });
        throw new Error(`unexpected eval ${expression}`);
      }
      if (
        args.includes('run-code') &&
        args.at(-1) === 'async page => page.__upliftSmokeDiagnostics'
      )
        return JSON.stringify({ errors: state.errors, blocked: state.blocked });
      return '';
    },
  };
  return {
    messages,
    host,
    state,
    calls,
    terminated,
    phases,
    sessions,
    run: () => smoke.runSmoke(host),
  };
}
describe('PlaytestSmoke', () => {
  it.each([true, false])(
    'merges Mac settings and closes the owned session (valid=%s)',
    async (valid) => {
      const f = await fixture();
      const executable = '/fixture/Google Chrome for Testing';
      f.host.browserLaunch = async () => ({
        command: 'playwright',
        prefix: ['cli'],
        config: {
          browser: {
            browserName: 'chromium',
            launchOptions: { executablePath: executable },
            contextOptions: { viewport: { width: 950, height: 680 }, deviceScaleFactor: 1.25 },
          },
        },
        executable,
        version: '145.0.7632.6',
      });
      if (!valid) f.state.product = 'Chrome/158.0.8127.88';
      const result = await f.run();
      expect(result.exitCode).toBe(valid ? 0 : 1);
      const cfg = await fs.readFile(join(result.directory, 'cli.config.json'), 'utf8');
      expect(JSON.parse(cfg).browser).toMatchObject({
        launchOptions: { executablePath: executable },
        contextOptions: { viewport: { width: 950, height: 680 }, deviceScaleFactor: 1.25 },
      });
      expect(f.phases).toContain('assert-browser');
      expect(f.phases).toContain('owned-stop');
      expect(f.calls.some((call) => call.args.includes('goto'))).toBe(valid);
      expect([...f.sessions]).toEqual(['unrelated']);
    },
  );
  it('orders headed open, pre-navigation block, real movement, canvas analysis, bounded pages and owned cleanup', async () => {
    const f = await fixture();
    const result = await f.run();
    expect(result.exitCode).toBe(0);
    expect(
      f.calls.filter((c) => c.command === 'playwright').every((c) => c.cwd === result.directory),
    ).toBe(true);
    const commands = f.calls.map((c) => c.args);
    const open = commands.findIndex((a) => a.includes('open')),
      guard = commands.findIndex((a) => a.some((s) => s.includes("context().route('**/*'"))),
      go = commands.findIndex((a) => a.includes('goto'));
    expect(open).toBeLessThan(guard);
    expect(guard).toBeLessThan(go);
    expect(commands[open]).toContain('--headed');
    const down = commands.findIndex((a) => a.includes('keydown')),
      up = commands.findIndex((a) => a.includes('keyup'));
    expect(commands[down]).toContain('w');
    expect(down).toBeLessThan(up);
    const shot = commands.flat().find((s) => s.includes("locator('canvas').screenshot")) ?? '';
    expect(shot).toContain('[data-shell-layer="dev-hud"]');
    expect(shot).toContain('visibility:hidden');
    expect(commands.filter((a) => a.some((s) => s.includes('.entities(')))).toHaveLength(2);
    expect(f.sessions).toEqual(new Set(['unrelated']));
    expect(f.terminated).toEqual([501]);
    expect(commands.flat()).not.toContain('kill-all');
    expect(f.host.signals.listenerCount('SIGINT')).toBe(0);
  });
  it('refuses an occupied port without starting or killing anything', async () => {
    const f = await fixture();
    f.state.occupied = true;
    expect((await f.run()).exitCode).toBe(1);
    expect(f.phases).toEqual([]);
    expect(f.terminated).toEqual([]);
  });
  it('reports strictPort startup failure and stops its Vite', async () => {
    const f = await fixture();
    f.state.startupFailure = true;
    expect((await f.run()).exitCode).toBe(1);
    expect(f.terminated).toEqual([501]);
    expect(f.calls).toEqual([]);
  });
  it('times out contract polling and still closes the browser/server', async () => {
    const f = await fixture();
    f.state.contract = false;
    expect((await f.run()).exitCode).toBe(1);
    expect(
      f.calls
        .filter((c) => c.args.includes('eval'))
        .every((c) => (c.timeoutMs ?? Infinity) <= 10_000),
    ).toBe(true);
    expect(f.sessions).toEqual(new Set(['unrelated']));
    expect(f.terminated).toEqual([501]);
  });
  it.each(['moved', 'blank', 'pageMismatch', 'errors', 'blocked'] as const)(
    'fails %s assertions while preserving unrelated sessions',
    async (kind) => {
      const f = await fixture();
      if (kind === 'moved') f.state.moved = false;
      else if (kind === 'errors' || kind === 'blocked') f.state[kind] = ['problem'];
      else f.state[kind] = true;
      expect((await f.run()).exitCode).toBe(1);
      expect(f.sessions).toEqual(new Set(['unrelated']));
      expect(f.terminated).toEqual([501]);
      expect(f.calls.flatMap((c) => c.args)).not.toContain('kill-all');
    },
  );
  it.each([false, true])(
    'SIGINT releases input and preserves unrelated sessions with close failure=%s',
    async (closeFailure) => {
      const f = await fixture();
      f.state.interrupt = true;
      f.state.closeFailure = closeFailure;
      expect((await f.run()).exitCode).toBe(130);
      expect(f.calls.some((c) => c.args.includes('keyup'))).toBe(true);
      expect(f.sessions).toEqual(new Set(['unrelated']));
      expect(f.phases).toContain('owned-stop');
      expect(f.terminated).toEqual([501]);
      expect(f.calls.flatMap((c) => c.args)).not.toContain('kill-all');
    },
  );
  it('reports a browser launch failure rather than the ownership check it leaves behind', async () => {
    const f = await fixture();
    f.state.openFailure = true;
    f.state.captureFailure = true;
    expect((await f.run()).exitCode).toBe(1);
    expect(f.messages.join('')).toContain('Smoke failed: browser launch failed');
  });
  it('falls back on owned browser cleanup after close failure during success', async () => {
    const f = await fixture();
    f.state.closeFailure = true;
    expect((await f.run()).exitCode).toBe(0);
    expect(f.sessions).toEqual(new Set(['unrelated']));
    expect(f.phases).toContain('owned-stop');
  });
  it('runs fixed argv without a shell, rejects missing tools and caps output', async () => {
    expect(
      await smoke.runProcess(process.execPath, [
        '-e',
        'process.stdout.write(process.argv[1])',
        '$(touch bad);literal',
      ]),
    ).toBe('$(touch bad);literal');
    await expect(smoke.runProcess('uplift-missing-test-executable', [])).rejects.toThrow();
    await expect(
      smoke.runProcess(process.execPath, ['-e', 'process.stdout.write("x".repeat(5000))'], {
        maxBytes: 100,
      }),
    ).rejects.toThrow('cap');
  });
  it('records only marked process groups and retains descendants after the parent exits', async () => {
    let snapshot = '',
      killed: number[] = [];
    const row = (pid: number, parent: number, group: number, command: string) =>
      `${pid} ${parent} ${group} Mon Dec 7 20:00:00 2026 ${command}\n`;
    const host = {
      run: async () => snapshot,
      terminate: async (pid: number, options: { graceMs: number }) => {
        expect(options.graceMs).toBe(500);
        killed.push(pid);
      },
    };
    const owner = smoke.browserOwnership('unique', '/private/run/profile', host);
    await owner.before();
    const daemon = row(100, 1, 100, 'node cliDaemon.js unique');
    const browser = row(200, 100, 200, 'chrome --user-data-dir=/private/run/profile');
    const child = row(201, 200, 200, 'chrome-helper');
    const unrelated = row(300, 1, 300, 'node cliDaemon.js unrelated');
    snapshot = daemon + browser + child + unrelated;
    await owner.capture();
    snapshot = child + unrelated;
    await owner.stop();
    expect(killed).toEqual([200]);
    killed = [];
    snapshot = row(200, 1, 200, 'unrelated').replace('20:00:00', '20:01:00');
    await expect(owner.stop()).rejects.toThrow('reused');
    expect(killed).toEqual([]);
  });
  it('turns a terminator that throws during interruption into a rejection, not a crash', async () => {
    const abort = new AbortController();
    const uncaught: unknown[] = [];
    const record = (error: unknown) => uncaught.push(error);
    const calls: number[] = [];
    process.on('uncaughtException', record);
    try {
      const running = smoke.runProcess(
        process.execPath,
        ['-e', 'process.stdout.write("ready"); setInterval(() => {}, 1000)'],
        {
          signal: abort.signal,
          // Like signalling a group the kernel refuses: it throws synchronously.
          terminate: (pid: number) => {
            calls.push(pid);
            process.kill(-pid, 'SIGKILL');
            throw Object.assign(new Error('kill EPERM'), { code: 'EPERM' });
          },
        },
      );
      await delay(200);
      abort.abort();
      await expect(running).rejects.toThrow('interrupted');
      await delay(50);
      expect(calls).toHaveLength(1);
      expect(uncaught).toEqual([]);
    } finally {
      process.off('uncaughtException', record);
    }
  });
  it('parses process start times in either locale order and snapshots in the C locale', async () => {
    const rows = smoke.parseProcesses(
      '  100     1   100 Mon Dec  7 20:00:00 2026     node cliDaemon.js a\n' +
        '  200   100   200 Mon  7 Dec 20:00:00 2026     chrome --user-data-dir=/p\n',
    );
    expect(rows).toEqual([
      {
        pid: 100,
        parent: 1,
        group: 100,
        started: 'Mon Dec  7 20:00:00 2026',
        command: 'node cliDaemon.js a',
      },
      {
        pid: 200,
        parent: 100,
        group: 200,
        started: 'Mon  7 Dec 20:00:00 2026',
        command: 'chrome --user-data-dir=/p',
      },
    ]);
    const live = smoke.parseProcesses(
      await smoke.runProcess('ps', ['-axo', 'pid=,ppid=,pgid=,lstart=,command=']),
    );
    expect(live.some((row) => row.pid === process.pid)).toBe(true);
    const envs: unknown[] = [];
    const owner = smoke.browserOwnership('unique', '/private/run/profile', {
      run: async (_command: string, _args: string[], options: { env?: unknown } = {}) => {
        envs.push(options.env);
        return '';
      },
      terminate: async () => undefined,
    });
    await owner.before();
    expect(envs).toEqual([{ LC_ALL: 'C' }]);
    expect(
      await smoke.runProcess(
        process.execPath,
        ['-e', 'process.stdout.write(process.env.LC_ALL ?? "")'],
        {
          env: { LC_ALL: 'C' },
        },
      ),
    ).toBe('C');
  });
  it('native SIGINT cleanup kills only owned groups, including a resistant orphan', async () => {
    const f = await fixture();
    const children: ChildProcess[] = [];
    const terminate = (await import(pathToFileURL(join(root, 'scripts/verify.mjs')).href)) as {
      terminateProcessTree(pid: number, options?: { graceMs: number }): Promise<void>;
    };
    const launch = async (args: string[]) => {
      const source = `const {spawn}=require('node:child_process');
        const child=spawn(process.execPath,['-e',"process.on('SIGTERM',()=>{});process.stdout.write('ready');setInterval(()=>{},1000)"],{stdio:['ignore','pipe','ignore']});
        child.stdout.once('data',()=>process.stdout.write(String(child.pid)+'\\n'));
        setInterval(()=>{},1000);`;
      const child = spawn(process.execPath, ['-e', source, ...args], {
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      children.push(child);
      const grandchild = await new Promise<number>((done, reject) => {
        child.once('error', reject);
        child.stdout?.once('data', (data) => done(Number(String(data).trim())));
      });
      if (!child.pid || !Number.isSafeInteger(grandchild))
        throw new Error('fixture did not publish owned PIDs');
      return { pid: child.pid, grandchild };
    };
    try {
      const unrelated = await launch(['unrelated-native-session']);
      let owned: { pid: number; grandchild: number } | undefined;
      const originalRun = f.host.run;
      f.host.run = async (command, args, options = {}) => {
        if (command === 'ps') return smoke.runProcess(command, args, options);
        if (args.includes('open')) {
          const session = args.find((arg) => arg.startsWith('-s='))?.slice(3);
          if (!session) throw new Error('no owned session');
          owned = await launch(['cliDaemon.js', session]);
        }
        if (args.includes('close')) {
          if (!owned) throw new Error('no owned fixture');
          process.kill(owned.pid, 'SIGTERM');
          await delay(20);
          throw new Error('injected close failure after daemon exited');
        }
        return originalRun(command, args, options);
      };
      f.host.ownership = (session?: string, profile?: string) => {
        if (!session || !profile) throw new Error('missing marker');
        return smoke.browserOwnership(session, profile, f.host);
      };
      f.host.terminate = async (pid, options) => {
        if (pid !== 501) await terminate.terminateProcessTree(pid, options);
        else f.terminated.push(pid);
      };
      f.state.interrupt = true;
      expect((await f.run()).exitCode, f.messages.join()).toBe(130);
      expect(owned).toBeDefined();
      const remaining = smoke.parseProcesses(
        await smoke.runProcess('ps', ['-axo', 'pid=,ppid=,pgid=,lstart=,command=']),
      );
      expect(remaining.some((row) => row.pid === unrelated.pid)).toBe(true);
      expect(remaining.some((row) => row.pid === unrelated.grandchild)).toBe(true);
      expect(remaining.some((row) => row.pid === owned?.pid || row.pid === owned?.grandchild)).toBe(
        false,
      );
      expect(f.calls.flatMap((call) => call.args)).not.toContain('kill-all');
    } finally {
      for (const child of children) {
        if (child.pid)
          try {
            process.kill(-child.pid, 'SIGKILL');
          } catch {
            /* already gone */
          }
      }
    }
  });
});
