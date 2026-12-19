import { EventEmitter } from 'node:events';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';

const root = resolve(import.meta.dirname, '../../..');
interface Component {
  name: string;
  state: string;
  reason: string;
}
interface Result {
  state: string;
  exitCode: number;
  components: Component[];
}
interface Doctor {
  runDoctor(args: string[], host: Record<string, unknown>): Promise<Result>;
}
const doctor = (await import(
  pathToFileURL(join(root, 'scripts/playtest/doctor.mjs')).href
)) as Doctor;
const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((path) => fs.rm(path, { recursive: true, force: true })));
});
async function fixture() {
  const cwd = await fs.mkdtemp(join(tmpdir(), 'uplift-doctor-'));
  dirs.push(cwd);
  const home = join(cwd, 'home');
  const matrixPath = '.agents/skills/uplift-playtest/references/maintenance-matrix.yaml';
  const matrix = parse(await fs.readFile(join(root, matrixPath), 'utf8')) as {
    contract_version: number;
    external_skills: {
      name: string;
      required: boolean;
      commit: string;
      harness_locations: string[];
    }[];
  };
  const put = async (path: string, body = '') => {
    await fs.mkdir(resolve(path, '..'), { recursive: true });
    await fs.writeFile(path, body);
  };
  await put(join(cwd, matrixPath), stringify(matrix));
  const canonical = join(cwd, '.agents/skills/uplift-playtest');
  for (const path of [
    'SKILL.md',
    'references/study.md',
    'references/play.md',
    'references/prototype.md',
    'references/judge.md',
  ])
    await put(join(canonical, path));
  await fs.mkdir(join(cwd, '.claude/skills'), { recursive: true });
  await fs.symlink(canonical, join(cwd, '.claude/skills/uplift-playtest'));
  await put(join(cwd, 'scripts/playtest/media.mjs'));
  await put(
    join(cwd, 'src/interfaces/composition/agentPlaytestContract.ts'),
    'export const AGENT_PLAYTEST_CONTRACT_VERSION = 1;',
  );
  const localSkill = join(cwd, '.playtest/tools/playwright-cli');
  const executable = join(cwd, 'Google Chrome for Testing');
  const codexHome = join(home, '.codex');
  await put(join(localSkill, 'SKILL.md'));
  await put(executable);
  await put(
    join(localSkill, 'references/local-browser.json'),
    JSON.stringify({
      browser: { browserName: 'chromium', launchOptions: { executablePath: executable } },
    }),
  );
  for (const skill of matrix.external_skills.filter((row) => row.name !== 'playwright-cli')) {
    const shared = join(home, '.agents/skills', skill.name);
    await put(join(codexHome, 'skills', skill.name, 'SKILL.md'));
    await put(join(shared, 'SKILL.md'));
    await fs.mkdir(join(home, '.claude/skills'), { recursive: true });
    await fs.symlink(shared, join(home, '.claude/skills', skill.name));
  }
  const { browserLaunch } = (await import(
    pathToFileURL(join(root, 'scripts/playtest/browser.mjs')).href
  )) as { browserLaunch: (host: unknown) => Promise<unknown> };
  const help = await fs.readFile(join(root, 'tests/fixtures/playtest/cli-help.txt'), 'utf8');
  const missing = new Set<string>(),
    calls: { command: string; args: string[] }[] = [];
  const host = {
    cwd,
    home,
    codexHome,
    browserLaunch,
    platform: 'darwin',
    node: 'nvm-node',
    fs: {
      ...fs,
      access: async (path: string) => {
        if (path.startsWith('/opt/homebrew/bin/') || path.startsWith('/usr/local/bin/')) {
          if (missing.has(path.split('/').at(-1) ?? '')) throw new Error(`missing ${path}`);
          return;
        }
        await fs.access(path);
      },
    },
    signals: new EventEmitter(),
    out: () => undefined,
    err: () => undefined,
    exists: async (path: string) => {
      try {
        await fs.lstat(path);
        return true;
      } catch {
        return false;
      }
    },
    run: async (command: string, args: string[]) => {
      calls.push({ command, args });
      if (missing.has(command.split('/').at(-1) ?? '')) throw new Error(`${command} missing`);
      if (command === executable) return 'Google Chrome for Testing 145.0.7632.6';
      if (command === 'nvm-node')
        return args[1] === '--version' ? '0.1.27' : JSON.stringify({ help });
      if (command === 'git') return matrix.external_skills[0]?.commit ?? '';
      if (command.endsWith('/ffmpeg') && args[0] === '-filters')
        return ' T.C drawtext V->V Draw text';
      return `${command} version fixture`;
    },
  };
  return {
    cwd,
    home,
    matrix,
    matrixPath,
    codexHome,
    localSkill,
    executable,
    canonical,
    put,
    missing,
    calls,
    host,
    run: (args: string[] = []) => doctor.runDoctor(args, host),
  };
}
describe('PlaytestDoctor', () => {
  it('reports all components compatible using the installed CLI help fixture and trusted argv', async () => {
    const f = await fixture(),
      result = await f.run();
    expect(result.exitCode).toBe(0);
    expect(result.state).toBe('compatible');
    expect(result.components.every((c) => c.state === 'compatible')).toBe(true);
    expect(f.calls).toContainEqual({
      command: 'nvm-node',
      args: ['/opt/homebrew/bin/playwright-cli', '--help', '--json'],
    });
  });
  it('makes missing FFmpeg a media failure and overall degraded', async () => {
    const f = await fixture();
    f.missing.add('ffmpeg');
    const result = await f.run();
    expect(result.exitCode).toBe(2);
    expect(result.components.find((c) => c.name === 'media helper')?.state).toBe('incompatible');
  });
  it('degrades an optional missing skill', async () => {
    const f = await fixture();
    await fs.rm(join(f.codexHome, 'skills/threejs-materials'), { recursive: true });
    expect((await f.run()).state).toBe('degraded');
  });
  it.each(['missing', 'dangling', 'wrong', 'folder'])(
    'degrades a %s harness link and names the folder',
    async (kind) => {
      const f = await fixture(),
        link = join(f.home, '.claude/skills/threejs-materials');
      await fs.unlink(link);
      if (kind === 'dangling') await fs.symlink(join(f.home, 'absent'), link);
      if (kind === 'wrong') await fs.symlink(f.canonical, link);
      if (kind === 'folder') await fs.mkdir(link);
      const result = await f.run(['--harness=claude']);
      expect(result.state).toBe('degraded');
      expect(
        result.components.find((c) => c.name === 'harness ~/.claude/skills/threejs-materials')
          ?.reason,
      ).toContain(link);
    },
  );
  it('finds six real Codex skills and local Playwright without any Claude links or global Playwright skill', async () => {
    const f = await fixture();
    await fs.rm(join(f.home, '.claude'), { recursive: true });
    await fs.rm(join(f.cwd, '.claude'), { recursive: true });
    const result = await f.run();
    expect(result.exitCode).toBe(0);
    expect(
      result.components.filter((component) => component.name.startsWith('skill threejs-')),
    ).toHaveLength(6);
    expect(
      result.components.find((component) => component.name === 'skill playwright-cli')?.reason,
    ).toContain(f.localSkill);
  });
  it.each(['playwright', 'browser', 'repository', 'matrix', 'version'])(
    'fails missing or incompatible core %s',
    async (kind) => {
      const f = await fixture();
      if (kind === 'playwright') f.missing.add('playwright-cli');
      if (kind === 'browser') await fs.unlink(f.executable);
      if (kind === 'repository') await fs.unlink(join(f.canonical, 'references/judge.md'));
      if (kind === 'matrix') await fs.unlink(join(f.cwd, f.matrixPath));
      if (kind === 'version')
        await f.put(
          join(f.cwd, 'src/interfaces/composition/agentPlaytestContract.ts'),
          'export const AGENT_PLAYTEST_CONTRACT_VERSION = 2;',
        );
      expect((await f.run()).exitCode).toBe(1);
    },
  );
  it('compares an available source stamp and refuses a required mismatch', async () => {
    const f = await fixture();
    await f.put(join(f.localSkill, '.uplift-source-commit'), '0'.repeat(40));
    expect((await f.run()).exitCode).toBe(1);
  });
  it('tries the real Codex skill directory when checkout-local Playwright is absent', async () => {
    const f = await fixture();
    const codexSkill = join(f.codexHome, 'skills/playwright');
    await fs.rename(f.localSkill, codexSkill);
    const result = await f.run();
    expect(result.exitCode).toBe(0);
    expect(result.components.find((c) => c.name === 'skill playwright-cli')?.reason).toContain(
      codexSkill,
    );
  });
  it.each(['version', 'remoteEndpoint', 'cdpEndpoint', 'viewport'])(
    'refuses an incompatible %s',
    async (kind) => {
      const f = await fixture();
      if (kind === 'version') {
        const run = f.host.run;
        f.host.run = (command, args) =>
          command === f.executable
            ? Promise.resolve('Google Chrome for Testing 156.0.1.0')
            : run(command, args);
      } else {
        await f.put(
          join(f.localSkill, 'references/local-browser.json'),
          JSON.stringify({
            browser: {
              browserName: 'chromium',
              launchOptions: { executablePath: f.executable },
              ...(kind === 'viewport'
                ? { contextOptions: { viewport: null } }
                : { [kind]: 'http://127.0.0.1:9000' }),
            },
          }),
        );
      }
      expect((await f.run(['--probe'])).exitCode).toBe(1);
      expect(f.calls.some((call) => call.args.includes('open'))).toBe(false);
    },
  );
  it('detects unsupported CLI help rather than accepting a version string alone', async () => {
    const f = await fixture();
    f.host.run = async (_command, args) => (args[1] === '--version' ? '0.1.27' : '{"help":"open"}');
    expect((await f.run()).components.find((c) => c.name === 'Playwright')?.state).toBe(
      'incompatible',
    );
  });
  it('launches nothing on the ordinary doctor path and rejects unknown flags', async () => {
    const f = await fixture();
    await f.run();
    expect(f.calls.some((c) => c.args.includes('open'))).toBe(false);
    expect((await doctor.runDoctor(['--unknown'], f.host)).exitCode).toBe(1);
  });
  it.each(['bad', null, [{ name: '../escape' }]])(
    'returns an incompatible report for rejected external skill data %j',
    async (external_skills) => {
      const f = await fixture();
      await f.put(join(f.cwd, f.matrixPath), stringify({ ...f.matrix, external_skills }));
      const result = await f.run();
      expect(result.exitCode).toBe(1);
      expect(result.components.find((c) => c.name === 'maintenance matrix')?.state).toBe(
        'incompatible',
      );
    },
  );
  it('reports missing drawtext as an optional capability without disabling frame extraction', async () => {
    const f = await fixture(),
      original = f.host.run;
    f.host.run = (command, args) =>
      command.endsWith('/ffmpeg') && args[0] === '-filters'
        ? Promise.resolve('filters without text')
        : original(command, args);
    const result = await f.run();
    expect(result.exitCode).toBe(2);
    expect(result.components.find((c) => c.name === 'timestamp overlays (drawtext)')?.state).toBe(
      'incompatible',
    );
    expect(result.components.find((c) => c.name === 'media helper')?.state).toBe('compatible');
  });
});
