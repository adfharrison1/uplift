import { createHash } from 'node:crypto';
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  readdirSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

interface Frame {
  width: number;
  height: number;
  data: Uint8Array;
}
interface Deps {
  cwd: string;
  pid: number;
  seed: () => number;
  loadFrame: (bytes: Buffer, name: string) => Promise<Frame>;
  out: (text: string) => void;
  err: (text: string) => void;
  fs: {
    writeFile: (path: string, data: string | Buffer, options?: { flag: string }) => Promise<void>;
  };
}
interface JudgeModule {
  defaultDeps: () => Deps;
  runJudge: (args: string[], deps: Deps) => Promise<number>;
  shuffled: (ids: string[], seed: number) => string[];
}
async function load(): Promise<JudgeModule> {
  return (await import(
    pathToFileURL(resolve('scripts/playtest/judge-sheet.mjs')).href
  )) as JudgeModule;
}
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
const captureParams = {
  viewport: { width: 4, height: 4 },
  device_scale_factor: 1,
  renderer_pixel_ratio: 1,
  antialias: false,
};
const pose = {
  position: [1, 0, 2],
  yawRadians: 0,
  cameraPosition: [1, 6, 9],
  cameraTarget: [1, 0, 2],
  fovDegrees: 42,
};
const sidecar = () => ({
  yawRadians: 0,
  capture_params: captureParams,
  summary: {
    state: 'drawing',
    paused: true,
    labMode: false,
    packId: 'pack',
    stageId: 'stage',
    spaceId: 'space',
    focusEntityId: 'focus',
    focusPosition: [1, 0, 2],
    camera: { position: [1, 6, 9], target: [1, 0, 2], fovDegrees: 42 },
    canvas: { cssWidth: 4, cssHeight: 4, pixelRatio: 1 },
  },
});
async function fixture() {
  const module = await load();
  const cwd = mkdtempSync(join(tmpdir(), 'uplift-judge-'));
  roots.push(cwd);
  const errors: string[] = [],
    writes: string[] = [];
  const deps = module.defaultDeps();
  const originalWrite = deps.fs.writeFile.bind(deps.fs);
  deps.cwd = cwd;
  deps.out = () => undefined;
  deps.err = (text) => errors.push(text);
  deps.seed = () => 123;
  deps.fs = {
    ...deps.fs,
    writeFile: async (path, data, options) => {
      writes.push(path);
      await originalWrite(path, data, options);
    },
  };
  deps.loadFrame = async () => ({
    width: 4,
    height: 4,
    data: Uint8Array.from({ length: 48 }, (_, i) => i * 5),
  });
  const json = (path: string, data: unknown) =>
    writeFileSync(join(cwd, path), JSON.stringify(data));
  const variants = ['incumbent', 'challenger'].map((id) => {
    const capture = `${id}.png`,
      bytes = Buffer.from(id);
    writeFileSync(join(cwd, capture), bytes);
    writeFileSync(join(cwd, `${id}.patch`), 'diff --git a/file b/file\n');
    json(`${id}-sidecar.json`, sidecar());
    json(`${id}-readings.json`, {
      source: { sha256: createHash('sha256').update(bytes).digest('hex') },
      analysis: {
        lightness: { median: 0.5, p10: 0.2, p90: 0.8 },
        flags: { blank: false, flat: false, uniform: false },
      },
    });
    return {
      id,
      description: `secret-${id}`,
      variables: ['encoding'],
      params: { quality: 90 },
      capture,
      sidecar: `${id}-sidecar.json`,
      readings: `${id}-readings.json`,
      patch: `${id}.patch`,
    };
  });
  const round = {
    id: 'test',
    scenario: 'room',
    scope: 'encoding',
    build_commit: 'a'.repeat(40),
    round_kind: 'single_variable',
    screen: { width: 1792, height: 1120 },
    capture_params: captureParams,
    pose,
    variants,
  };
  json('input.json', round);
  const run = () => module.runJudge(['input.json'], deps);
  const directory = join(cwd, '.playtest/rounds/test');
  return { cwd, deps, module, round, json, run, directory, errors, writes };
}

describe('PlaytestJudgeSheet', () => {
  it.each([
    'warming',
    'lab',
    'unpaused',
    'position',
    'yaw',
    'camera',
    'target',
    'fov',
    'identity',
    'scale',
  ])('refuses %s sidecars before publishing a sheet', async (axis) => {
    const f = await fixture(),
      s = sidecar();
    if (axis === 'warming') s.summary.state = 'warming';
    if (axis === 'lab') s.summary.labMode = true;
    if (axis === 'unpaused') s.summary.paused = false;
    if (axis === 'position') s.summary.focusPosition = [2, 0, 2];
    if (axis === 'yaw') s.yawRadians = 0.1;
    if (axis === 'camera') s.summary.camera.position = [2, 6, 9];
    if (axis === 'target') s.summary.camera.target = [2, 0, 2];
    if (axis === 'fov') s.summary.camera.fovDegrees = 60;
    if (axis === 'identity') s.summary.stageId = 'different';
    if (axis === 'scale') s.summary.canvas.pixelRatio = 2;
    f.json('challenger-sidecar.json', s);
    expect(await f.run()).toBe(2);
    expect(existsSync(join(f.directory, 'sheet.html'))).toBe(false);
  });
  it('accepts a sidecar whose pose drifts only within tolerance', async () => {
    const f = await fixture(),
      s = sidecar();
    s.summary.focusPosition = [1.009, 0, 2];
    s.yawRadians = Math.PI / 400;
    s.summary.camera.fovDegrees += 0.0009;
    f.json('challenger-sidecar.json', s);
    expect(await f.run()).toBe(0);
    expect(existsSync(join(f.directory, 'sheet.html'))).toBe(true);
  });
  it('lists unfair or untuned challengers for retuning, and refuses unexplained bad frames', async () => {
    const f = await fixture();
    f.json('input.json', { ...f.round, comparison_mode: 'matched_capture', tolerance: 0.05 });
    const report = {
      source: { sha256: createHash('sha256').update('challenger').digest('hex') },
      analysis: {
        lightness: { median: 0.7, p10: 0.2, p90: 0.8 },
        flags: { blank: false, flat: false, uniform: false },
      },
    };
    f.json('challenger-readings.json', report);
    expect(await f.run()).toBe(2);
    expect(f.errors.join()).toContain('retune challengers before showing: challenger');
    report.analysis.lightness.median = 0.5;
    report.analysis.flags.uniform = true;
    f.json('challenger-readings.json', report);
    expect(await f.run()).toBe(2);
    expect(f.errors.join()).toContain('recapture or explanation');
  });
  it.each([0.2, 0.75])(
    'publishes nonblank lightness %s without tuning by default',
    async (median) => {
      const f = await fixture();
      f.json('challenger-readings.json', {
        source: { sha256: createHash('sha256').update('challenger').digest('hex') },
        analysis: {
          lightness: { median, p10: 0.1, p90: 0.9 },
          flags: { blank: false, flat: false, uniform: false },
        },
      });
      expect(await f.run()).toBe(0);
      const saved = JSON.parse(readFileSync(join(f.directory, 'round.json'), 'utf8'));
      expect(saved.round.comparison_mode).toBe('unconstrained');
      expect(saved.round.tolerance).toBeUndefined();
    },
  );
  it('accepts an explanation for a flat scene but refuses a blank capture', async () => {
    const f = await fixture();
    f.json('input.json', {
      ...f.round,
      variants: f.round.variants.map((variant) => ({ ...variant, explanation: 'Evenly lit wall' })),
    });
    const report = {
      source: { sha256: createHash('sha256').update('challenger').digest('hex') },
      analysis: {
        lightness: { median: 0.5, p10: 0.5, p90: 0.5 },
        flags: { blank: true, flat: true, uniform: true },
      },
    };
    f.json('challenger-readings.json', report);
    expect(await f.run()).toBe(2);
    expect(f.errors.join()).toContain('blank capture');
    report.analysis.flags.blank = false;
    f.json('challenger-readings.json', report);
    expect(await f.run()).toBe(0);
  });
  it('refuses tuning metadata in an unconstrained round', async () => {
    const f = await fixture();
    f.json('input.json', {
      ...f.round,
      variants: f.round.variants.map((variant) => ({ ...variant, tuning_pass: 'inapplicable' })),
    });
    expect(await f.run()).toBe(2);
    expect(f.errors.join()).toContain('constrained challenger');
  });
  it('refuses a whole-frame blank even with a hash-bound healthy report', async () => {
    const f = await fixture();
    const original = f.deps.loadFrame;
    f.deps.loadFrame = async (...args) => {
      const frame = await original(...args);
      if (args[1] === 'challenger.png') frame.data.fill(0);
      return frame;
    };
    expect(await f.run()).toBe(2);
    expect(f.errors.join()).toContain('blank or broken capture');
    expect(existsSync(f.directory)).toBe(false);
  });
  it.each([
    [0.05, 0.55, 0],
    [0.05, 0.550001, 2],
    [1e-20, 0.5000000000000001, 2],
  ])('applies decimal tolerance %s to %s with result %s', async (tolerance, median, status) => {
    const f = await fixture();
    f.json('input.json', {
      ...f.round,
      comparison_mode: 'matched_capture',
      tolerance,
      variants: f.round.variants.map((variant, index) =>
        index === 0 ? variant : { ...variant, tuning_pass: 'measured' },
      ),
    });
    f.json('challenger-readings.json', {
      source: { sha256: createHash('sha256').update('challenger').digest('hex') },
      analysis: {
        lightness: { median, p10: 0.2, p90: 0.8 },
        flags: { blank: false, flat: false, uniform: false },
      },
    });
    expect(await f.run()).toBe(status);
  });
  it('rejects a saved round with neither a current mode nor legacy settings', async () => {
    const f = await fixture();
    expect(await f.run()).toBe(0);
    const path = join(f.directory, 'round.json');
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    delete saved.round.comparison_mode;
    const original = JSON.stringify(saved);
    writeFileSync(path, original);
    writeFileSync(join(f.cwd, 'words'), 'Choice');
    expect(
      await f.module.runJudge(['reveal', f.directory, 'A', '--words-file', 'words'], f.deps),
    ).toBe(2);
    expect(readFileSync(path, 'utf8')).toBe(original);
  });
  it.each([
    { tolerance: 0.05 },
    { comparison_mode: 'matched_capture' },
    { comparison_mode: 'matched_capture', tolerance: -1 },
    { comparison_mode: 'reference_target', tolerance: 0 },
    { tuning_target: 'incumbent' },
  ])('refuses ambiguous or inapplicable comparison settings %j', async (settings) => {
    const f = await fixture();
    f.json('input.json', { ...f.round, ...settings });
    expect(await f.run()).toBe(2);
    expect(f.errors.join()).toContain('invalid round');
  });
  it('preserves saved legacy reference settings when revealing a pick', async () => {
    const f = await fixture();
    expect(await f.run()).toBe(0);
    const path = join(f.directory, 'round.json');
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    delete saved.round.comparison_mode;
    const targets = { reference: 'old-ref', lightness: { median: 0.6, p10: 0.2, p90: 0.8 } };
    Object.assign(saved.round, { tuning_target: 'reference', targets, tolerance: 0.12 });
    writeFileSync(path, JSON.stringify(saved));
    writeFileSync(join(f.cwd, 'words'), 'Historical choice');
    expect(
      await f.module.runJudge(['reveal', f.directory, 'A', '--words-file', 'words'], f.deps),
    ).toBe(0);
    expect(JSON.parse(readFileSync(path, 'utf8')).round).toMatchObject({
      tuning_target: 'reference',
      targets,
      tolerance: 0.12,
    });
    expect(readFileSync(join(f.directory, 'sheet.html'), 'utf8')).toContain('old-ref');
  });
  it('shuffles every order with near-uniform frequency, including the earlier rounds seeds', async () => {
    const { shuffled } = await load();
    const tally = (ids: string[]) => {
      const counts = new Map<string, number>();
      for (let seed = 0; seed < 4800; seed += 1) {
        const order = shuffled(ids, seed).join('');
        counts.set(order, (counts.get(order) ?? 0) + 1);
      }
      return counts;
    };
    // 24 orders over 4,800 seeds: 200 each if uniform. A bare LCG's low bits reached only 12.
    const four = tally(['a', 'b', 'c', 'd']);
    expect(four.size).toBe(24);
    for (const count of four.values()) {
      expect(count).toBeGreaterThan(150);
      expect(count).toBeLessThan(250);
    }
    expect(four.get('abcd') ?? 0).toBeLessThan(250);
    const two = tally(['a', 'b']);
    expect([...two.keys()].sort()).toEqual(['ab', 'ba']);
    for (const count of two.values()) expect(Math.abs(count - 2400)).toBeLessThan(150);
    // Both earlier rounds' seeds gave the unshuffled order before the fix.
    for (const seed of [1248905412, 1970458812])
      expect(shuffled(['a', 'b', 'c', 'd'], seed).join('')).not.toBe('abcd');
    // Deterministic for a seed, and a permutation of its input.
    expect(shuffled(['a', 'b', 'c', 'd'], 42)).toEqual(shuffled(['a', 'b', 'c', 'd'], 42));
    expect([...shuffled(['a', 'b', 'c', 'd'], 42)].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('writes reproducible shuffle before assets/sheet and exposes only neutral images and controls', async () => {
    const f = await fixture();
    expect(await f.run()).toBe(0);
    const record = JSON.parse(readFileSync(join(f.directory, 'round.json'), 'utf8')) as {
      shuffle: { seed: number; order: string[] };
    };
    expect(record.shuffle).toEqual({
      seed: 123,
      order: f.module.shuffled(['incumbent', 'challenger'], 123),
    });
    expect(f.writes[0]).toContain('round.json.tmp-');
    const html = readFileSync(join(f.directory, 'sheet.html'), 'utf8');
    for (const secret of [
      'secret-incumbent',
      'secret-challenger',
      'median',
      'shuffle',
      'incumbent',
      '<details>',
      'http://',
      'https://',
    ])
      expect(html).not.toContain(secret);
    for (const view of ['colour', 'greyscale', 'deutan', 'protan'])
      expect(existsSync(join(f.directory, `A-${view}.png`))).toBe(true);
    expect(html).toContain('A-colour-crop-view.html');
    expect(html).toContain('Back to full pictures');
    for (const view of ['A-colour-view.html', 'A-colour-crop-view.html']) {
      const viewer = readFileSync(join(f.directory, view), 'utf8');
      expect(viewer).toContain('href="sheet.html"');
      expect(viewer).toContain('Back to comparison');
      expect(viewer).toContain('Larger');
      expect(viewer).toContain('Fit window');
      expect(viewer).not.toContain('secret-incumbent');
    }
    expect(readFileSync(join(f.directory, 'A-colour.png')).subarray(0, 8)).toEqual(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    );
    expect(await f.run()).toBe(1); // Never overwrite a published round.
  });
  it('reveals descriptions and byte-exact UTF-8 owner words with a rebuildable entry draft', async () => {
    const f = await fixture();
    await f.run();
    const words = Buffer.from('  Café — A\r\nsecond line\n');
    writeFileSync(join(f.cwd, 'words'), words);
    expect(
      await f.module.runJudge(['reveal', f.directory, 'A', '--words-file', 'words'], f.deps),
    ).toBe(0);
    const draft = JSON.parse(readFileSync(join(f.directory, 'entry-draft.json'), 'utf8')) as {
      owner_words: string;
      variants: { letter: string; capture: string; patch: string }[];
    };
    expect(Buffer.from(draft.owner_words)).toEqual(words);
    expect(
      draft.variants.every(
        (v) => existsSync(v.capture) && existsSync(v.patch) && /^[AB]$/.test(v.letter),
      ),
    ).toBe(true);
    const html = readFileSync(join(f.directory, 'sheet.html'), 'utf8');
    expect(html).toContain('<details>');
    expect(html).toContain('secret-incumbent');
    expect(html).toContain('Brightness (0–1)');
    expect(html).toContain('<details><summary>Technical details');
    expect(html).not.toContain('<details open');
    expect(
      await f.module.runJudge(['reveal', f.directory, 'B', '--words-file', 'words'], f.deps),
    ).toBe(2);
  });
  it.each([true, false])(
    'records none or a dry-run pick without a library draft (dry=%s)',
    async (dry) => {
      const f = await fixture();
      f.json('input.json', { ...f.round, dry_run: dry });
      await f.run();
      writeFileSync(join(f.cwd, 'words'), 'feedback');
      expect(
        await f.module.runJudge(
          ['reveal', f.directory, dry ? 'A' : 'none', '--words-file', 'words'],
          f.deps,
        ),
      ).toBe(0);
      expect(existsSync(join(f.directory, 'entry-draft.json'))).toBe(false);
      expect(readFileSync(join(f.directory, 'round.json'), 'utf8')).toContain('feedback');
    },
  );
  it('withholds reference differences until reveal and tunes against reference targets', async () => {
    const f = await fixture();
    f.json('input.json', {
      ...f.round,
      comparison_mode: 'reference_target',
      tolerance: 0,
      variants: f.round.variants.map((variant, index) =>
        index === 0
          ? variant
          : {
              ...variant,
              tuning_pass: 'measured',
              explanation: 'The challenger uses a different light level',
            },
      ),
      targets: { reference: 'owner-ref', lightness: { median: 0.8, p10: 0.2, p90: 0.8 } },
    });
    expect(await f.run()).toBe(2);
    const report = {
      source: { sha256: createHash('sha256').update('challenger').digest('hex') },
      analysis: {
        lightness: { median: 0.8, p10: 0.2, p90: 0.8 },
        flags: { blank: false, flat: false, uniform: false },
      },
    };
    f.json('challenger-readings.json', report);
    expect(await f.run()).toBe(0);
    expect(readFileSync(join(f.directory, 'sheet.html'), 'utf8')).not.toContain('owner-ref');
    writeFileSync(join(f.cwd, 'words'), 'none');
    await f.module.runJudge(['reveal', f.directory, 'none', '--words-file', 'words'], f.deps);
    expect(readFileSync(join(f.directory, 'sheet.html'), 'utf8')).toContain('differences');
    expect(readFileSync(join(f.directory, 'sheet.html'), 'utf8')).toContain('-0.3');
  });
  it('refuses a fifth variant and a mismatched report', async () => {
    const f = await fixture();
    f.json('input.json', {
      ...f.round,
      variants: Array.from({ length: 5 }, (_, i) => ({ ...f.round.variants[0], id: `v${i}` })),
    });
    expect(await f.run()).toBe(2);
    expect(existsSync(f.directory)).toBe(false);
    f.json('input.json', {
      ...f.round,
      variants: f.round.variants.map((v) => ({ ...v, variables: [''] })),
    });
    expect(await f.run()).toBe(2);
    f.json('input.json', f.round);
    writeFileSync(join(f.cwd, 'challenger.png'), 'changed');
    expect(await f.run()).toBe(2);
  });
  it('contains output paths and removes a failed build, permitting retry', async () => {
    const f = await fixture();
    f.deps.loadFrame = async () => {
      throw new Error('decode failure');
    };
    expect(await f.run()).toBe(1);
    expect(existsSync(f.directory)).toBe(false);
    expect(readdirSync(join(f.cwd, '.playtest/rounds'))).toEqual([]);
    const outside = mkdtempSync(join(tmpdir(), 'uplift-judge-out-'));
    roots.push(outside);
    symlinkSync(outside, join(f.cwd, '.playtest/rounds/test'));
    expect(
      await f.module.runJudge(['reveal', f.directory, 'none', '--words-file', 'words'], f.deps),
    ).toBe(2);
    expect(readdirSync(outside)).toEqual([]);
  });
  it('can read and retry a saved round after accepting a words file at the input cap', async () => {
    const f = await fixture();
    await f.run();
    const words = 'x'.repeat(1024 * 1024);
    writeFileSync(join(f.cwd, 'words'), words);
    const args = ['reveal', f.directory, 'A', '--words-file', 'words'];
    expect(await f.module.runJudge(args, f.deps)).toBe(0);
    expect(await f.module.runJudge(args, f.deps)).toBe(0);
    const draft = JSON.parse(readFileSync(join(f.directory, 'entry-draft.json'), 'utf8')) as {
      owner_words: string;
    };
    expect(draft.owner_words).toBe(words);
  });
  it('retains the owner pick after a publication failure and permits the same reveal to recover', async () => {
    const f = await fixture();
    await f.run();
    writeFileSync(join(f.cwd, 'words'), 'verbatim');
    const write = f.deps.fs.writeFile.bind(f.deps.fs);
    f.deps.fs.writeFile = async (path, data, options) => {
      if (path.includes('sheet.html.tmp')) throw new Error('disk failure');
      await write(path, data, options);
    };
    expect(
      await f.module.runJudge(['reveal', f.directory, 'A', '--words-file', 'words'], f.deps),
    ).toBe(1);
    f.deps.fs.writeFile = write;
    expect(
      await f.module.runJudge(['reveal', f.directory, 'A', '--words-file', 'words'], f.deps),
    ).toBe(0);
    expect(existsSync(join(f.directory, 'entry-draft.json'))).toBe(true);
  });
});
