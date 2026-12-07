/** Offline readiness report. External tools are observed, never installed or upgraded. */
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { z } from 'zod';
import { defaultHost, MATRIX, REQUIRED_COMMANDS, withBrowser } from './smoke.mjs';

export function doctorHost() {
  const host = defaultHost();
  return {
    ...host,
    home: homedir(),
    async exists(path) {
      try {
        await host.fs.lstat(path);
        return true;
      } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
      }
    },
  };
}
export async function runDoctor(argv = [], host = doctorHost()) {
  const components = [];
  const record = (name, core, state, reason) => components.push({ name, core, state, reason });
  const check = async (name, core, fn) => {
    try {
      record(name, core, 'compatible', await fn());
    } catch (error) {
      record(name, core, 'incompatible', error.message);
    }
  };
  if (argv.some((arg) => arg !== '--probe') || argv.length > 1) {
    host.err('usage: npm run playtest:doctor -- [--probe]\n');
    return { exitCode: 1 };
  }
  const run = (command, args) => host.run(command, args, { cwd: host.cwd, timeoutMs: 5000 });
  const requireFile = async (path) => {
    if (!(await host.exists(path))) throw new Error(`missing ${path}`);
  };
  let matrix;
  await check('maintenance matrix', true, async () => {
    const candidate = z
      .object({
        contract_version: z.number().int().positive(),
        external_skills: z
          .array(
            z.object({
              name: z.string().regex(/^[a-z0-9-]+$/),
              required: z.boolean(),
              commit: z.string().regex(/^[0-9a-f]{40}$/),
              harness_locations: z
                .array(
                  z
                    .string()
                    .regex(/^~\/[^\\]+$/)
                    .refine((value) => !value.split('/').includes('..')),
                )
                .min(1),
            }),
          )
          .min(1),
        surfaces: z.array(z.object({ id: z.string(), movement_key: z.string().optional() })),
      })
      .parse(parse(await host.fs.readFile(join(host.cwd, MATRIX), 'utf8')));
    if (
      !candidate.external_skills.some((row) => row.name === 'playwright-cli' && row.required) ||
      !/^[a-z]$/.test(candidate.surfaces.find((row) => row.id === 'controls')?.movement_key ?? '')
    )
      throw new Error('invalid core matrix configuration');
    matrix = candidate;
    return 'initial configuration loaded; full reference resolution is separate';
  });
  await check('Playwright', true, async () => {
    const version = (await run('playwright', ['--version'])).trim();
    if (!/^Version \d+\.\d+\.\d+/.test(version))
      throw new Error(`unrecognized version: ${version}`);
    const raw = await run('playwright', ['cli', '--help', '--json']);
    let help;
    try {
      help = JSON.parse(raw).help;
    } catch {
      help = raw;
    }
    if (typeof help !== 'string') throw new Error('CLI help missing');
    for (const command of REQUIRED_COMMANDS)
      if (!new RegExp(`^\\s*${command}(?:\\s|$)`, 'm').test(help))
        throw new Error(`unsupported CLI: missing ${command}`);
    return `${version}; smoke commands present (not a local-byte source-pin attestation)`;
  });
  await check('browser', true, async () => {
    const cache = join(host.home, 'Library/Caches/ms-playwright');
    const names = await host.fs.readdir(cache).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const candidates = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
    for (const name of names.filter((n) => /^chromium-\d+$/.test(n))) {
      for (const suffix of [
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
        'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      ])
        candidates.push(join(cache, name, suffix));
    }
    for (const path of candidates)
      if (await host.exists(path)) return `found ${path}; launch checked only with --probe`;
    throw new Error('headed Chromium/Chrome missing; see README.md#agent-playtesting-tools');
  });
  await check('repository skill', true, async () => {
    const canonical = join(host.cwd, '.agents/skills/uplift-playtest');
    for (const file of [
      'SKILL.md',
      'references/study.md',
      'references/play.md',
      'references/prototype.md',
      'references/judge.md',
    ])
      await requireFile(join(canonical, file));
    const link = join(host.cwd, '.claude/skills/uplift-playtest');
    if (
      !(await host.fs.lstat(link)).isSymbolicLink() ||
      (await host.fs.realpath(link)) !== (await host.fs.realpath(canonical))
    )
      throw new Error('repository skill link is missing or wrong');
    return 'canonical skill and repository harness link present';
  });
  await check('contract version', true, async () => {
    const text = await host.fs.readFile(
      join(host.cwd, 'src/interfaces/composition/agentPlaytestContract.ts'),
      'utf8',
    );
    const version = Number(text.match(/AGENT_PLAYTEST_CONTRACT_VERSION\s*=\s*(\d+)/)?.[1]);
    if (version !== matrix?.contract_version)
      throw new Error(
        `contract version mismatch: source ${version}, matrix ${matrix?.contract_version}`,
      );
    return `version ${version}`;
  });
  for (const tool of ['ffmpeg', 'ffprobe'])
    await check(tool, false, async () => (await run(tool, ['-version'])).split('\n')[0]);
  await check('timestamp overlays (drawtext)', false, async () => {
    const filters = await run('ffmpeg', ['-filters']);
    if (!/^\s*\S+\s+drawtext\s/m.test(filters))
      throw new Error(
        'drawtext unavailable: stamped overlays disabled; frame extraction and excerpts can still work',
      );
    return 'drawtext present';
  });
  await check('media helper', false, async () => {
    await requireFile(join(host.cwd, 'scripts/playtest/media.mjs'));
    if (components.some((c) => ['ffmpeg', 'ffprobe'].includes(c.name) && c.state !== 'compatible'))
      throw new Error('media helper unavailable: FFmpeg/ffprobe missing');
    return 'script and tools present';
  });
  for (const skill of matrix?.external_skills ?? []) {
    const shared = join(host.home, '.agents/skills', skill.name);
    await check(`skill ${skill.name}`, skill.required, async () => {
      await requireFile(join(shared, 'SKILL.md'));
      if ((await host.fs.lstat(shared)).isSymbolicLink())
        throw new Error('shared skill must be a real folder');
      let actual;
      if (await host.exists(join(shared, '.git')))
        actual = (await run('git', ['-C', shared, 'rev-parse', 'HEAD'])).trim();
      else if (await host.exists(join(shared, '.uplift-source-commit')))
        actual = (await host.fs.readFile(join(shared, '.uplift-source-commit'), 'utf8')).trim();
      if (actual !== undefined && actual !== skill.commit)
        throw new Error(`source pin mismatch: expected ${skill.commit}, got ${actual}`);
      return actual ? `source commit ${actual}` : 'present; no Git/stamp, source pin unattested';
    });
    for (const location of skill.harness_locations ?? []) {
      if (location === '~/.agents/skills') continue;
      const folder = location.startsWith('~/') ? join(host.home, location.slice(2)) : location;
      const link = join(folder, skill.name);
      try {
        if (
          !(await host.fs.lstat(link)).isSymbolicLink() ||
          (await host.fs.realpath(link)) !== (await host.fs.realpath(shared))
        )
          throw new Error('must link to shared skill');
        record(
          `harness ${location}/${skill.name}`,
          false,
          'compatible',
          'link resolves to shared skill',
        );
      } catch (error) {
        record(
          `harness ${location}/${skill.name}`,
          false,
          'degraded',
          `${link}: missing, dangling or wrong link (${error.message})`,
        );
      }
    }
  }
  if (argv.includes('--probe') && !components.some((c) => c.core && c.state !== 'compatible')) {
    await check('headed browser probe', true, async () => {
      const directory = join(host.cwd, '.playtest', `doctor-${host.id()}`);
      await host.fs.mkdir(directory, { recursive: true });
      const controller = new globalThis.AbortController(),
        timer = setTimeout(() => controller.abort(), 30_000);
      const interrupt = () => controller.abort();
      host.signals.on('SIGINT', interrupt);
      host.signals.on('SIGTERM', interrupt);
      try {
        await withBrowser(
          { ...host, browserScale: 1.25 },
          directory,
          controller.signal,
          async (cli) => {
            const scale = JSON.parse(await cli(['--raw', 'eval', '() => devicePixelRatio']));
            if (scale !== 1.25) throw new Error('deviceScaleFactor context config not honoured');
          },
        );
      } finally {
        clearTimeout(timer);
        host.signals.off('SIGINT', interrupt);
        host.signals.off('SIGTERM', interrupt);
      }
      return 'headed open/close and context deviceScaleFactor honoured';
    });
  }
  const state = components.some((c) => c.core && c.state !== 'compatible')
    ? 'incompatible'
    : components.some((c) => c.state !== 'compatible')
      ? 'degraded'
      : 'compatible';
  const result = {
    state,
    components,
    exitCode: state === 'compatible' ? 0 : state === 'degraded' ? 2 : 1,
  };
  host.out(`${JSON.stringify(result, null, 2)}\n`);
  return result;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  process.exitCode = (await runDoctor(process.argv.slice(2))).exitCode;
