/** Offline readiness report. External tools are observed, never installed or upgraded. */
import { join, resolve } from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { z } from 'zod';
import { playtestTool } from './browser.mjs';
import { defaultHost, MATRIX, REQUIRED_COMMANDS, withBrowser } from './smoke.mjs';

export function doctorHost() {
  const host = defaultHost();
  return {
    ...host,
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
  const harnessArgs = argv.filter((arg) => arg.startsWith('--harness='));
  if (
    argv.some((arg) => !['--probe', '--harness=codex', '--harness=claude'].includes(arg)) ||
    new Set(argv).size !== argv.length ||
    harnessArgs.length > 1
  ) {
    host.err('usage: npm run playtest:doctor -- [--probe] [--harness=codex|claude]\n');
    return { exitCode: 1 };
  }
  const harness = harnessArgs[0]?.slice('--harness='.length) ?? 'codex';
  const run = (command, args) => host.run(command, args, { cwd: host.cwd, timeoutMs: 5000 });
  const requireFile = async (path) => {
    if (!(await host.exists(path))) throw new Error(`missing ${path}`);
  };
  const requireLink = async (link, target) => {
    if (
      !(await host.fs.lstat(link)).isSymbolicLink() ||
      (await host.fs.realpath(link)) !== (await host.fs.realpath(target))
    )
      throw new Error(`${link}: missing or wrong harness link`);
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
                    .regex(/^(?:~\/|\.playtest\/)[^\\]+$/)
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
  let launch;
  await check('browser', true, async () => {
    launch = await host.browserLaunch(host);
    return launch.version
      ? `Chrome for Testing ${launch.version} executable verified via ${launch.configPath}; launch checked with --probe`
      : 'Playwright platform browser; launch checked with --probe';
  });
  await check('Playwright', true, async () => {
    const tool = await playtestTool(host, 'playwright-cli');
    const cli = (args) =>
      host.platform === 'darwin' ? run(host.node, [tool, ...args]) : run(tool, args);
    const version = (await cli(['--version'])).trim();
    if (!/^(?:Version )?\d+\.\d+\.\d+/.test(version))
      throw new Error(`unrecognized version: ${version}`);
    const raw = await cli(['--help', '--json']);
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
    return `${tool} ${version}; CLI commands present`;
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
    if (harness === 'claude')
      await requireLink(join(host.cwd, '.claude/skills/uplift-playtest'), canonical);
    return `canonical skill available for ${harness}`;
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
    await check(tool, false, async () => {
      const path = await playtestTool(host, tool);
      return `${path}: ${(await run(path, ['-version'])).split('\n')[0]}`;
    });
  await check('timestamp overlays (drawtext)', false, async () => {
    const filters = await run(await playtestTool(host, 'ffmpeg'), ['-filters']);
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
    const playwright = skill.name === 'playwright-cli';
    const selected = playwright
      ? launch?.skill
      : join(
          harness === 'codex' ? join(host.codexHome, 'skills') : join(host.home, '.agents/skills'),
          skill.name,
        );
    await check(`skill ${skill.name}`, skill.required, async () => {
      if (!selected) {
        if (host.platform === 'darwin') throw new Error('Playwright skill config unavailable');
        return `platform CLI available; skill installation unknown, declared source ${skill.commit}`;
      }
      await requireFile(join(selected, 'SKILL.md'));
      if (!playwright && (await host.fs.lstat(selected)).isSymbolicLink())
        throw new Error('Three.js skill must be a real folder');
      let actual;
      let provenance;
      if (await host.exists(join(selected, '.git'))) {
        actual = (await run('git', ['-C', selected, 'rev-parse', 'HEAD'])).trim();
        provenance = 'Git HEAD';
      } else if (await host.exists(join(selected, '.uplift-source-commit'))) {
        actual = (await host.fs.readFile(join(selected, '.uplift-source-commit'), 'utf8')).trim();
        provenance = 'local provenance stamp';
      }
      if (actual !== undefined && actual !== skill.commit)
        throw new Error(`source pin mismatch: expected ${skill.commit}, got ${actual}`);
      return actual
        ? `${selected}: ${provenance} matches declared source commit ${actual}`
        : `${selected}: source pin unattested, declared ${skill.commit}`;
    });
    if (harness === 'claude' && !playwright) {
      const link = join(host.home, '.claude/skills', skill.name);
      await check(`harness ~/.claude/skills/${skill.name}`, false, async () => {
        await requireLink(link, selected);
        return 'link resolves to shared skill';
      });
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
      return `headed open/close and context deviceScaleFactor honoured${launch?.version ? `; Chrome/${launch.version} verified` : ''}`;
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
