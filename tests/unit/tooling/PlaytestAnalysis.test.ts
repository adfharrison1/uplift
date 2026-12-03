import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

interface Frame {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface AnalysisInput {
  readonly palette?: Readonly<Record<string, string>>;
  readonly rectangles?: ReadonlyArray<Rect & { readonly id: string }>;
  readonly ignore?: ReadonlyArray<Rect>;
  readonly bands?: number;
  readonly tiers?: ReadonlyArray<Rect & { readonly id: string }>;
  readonly reservedHues?: {
    readonly hues: ReadonlyArray<{
      readonly id: string;
      readonly hex: string;
      readonly toleranceDegrees: number;
      readonly minChroma?: number;
    }>;
    readonly signals?: ReadonlyArray<Rect>;
  };
}

interface Analysis {
  readonly pixels: number;
  readonly lightness: { readonly median: number; readonly std: number; readonly p99: number };
  readonly bands: {
    readonly occupancy: readonly number[];
    readonly over2Percent: number;
    readonly threeBands: readonly number[];
  };
  readonly figureGround: ReadonlyArray<{
    readonly id: string;
    readonly insideMedianL: number | null;
    readonly surroundMedianL: number | null;
    readonly deltaL: number | null;
    readonly surroundPixels: number;
  }>;
  readonly dominant: ReadonlyArray<{
    readonly share: number;
    readonly hex: string;
    readonly nearestRole: string | null;
    readonly deltaE: number | null;
  }>;
  readonly tiers?: ReadonlyArray<{ readonly id: string; readonly threeBands: readonly number[] }>;
  readonly reservedHues?: ReadonlyArray<{ readonly id: string; readonly collisions: number }>;
  readonly flags: { readonly uniform: boolean; readonly blank: boolean; readonly flat: boolean };
}

interface CoreModule {
  analyseFrame: (
    frame: Frame,
    input?: AnalysisInput,
    options?: { blankL?: number; flatStd?: number; fullScanPixels?: number },
  ) => Analysis;
  AnalysisInputSchema: { safeParse: (value: unknown) => { success: boolean } };
  srgbToOklab: (r: number, g: number, b: number) => [number, number, number];
  simulateCvd: (frame: Frame, kind: 'protan' | 'deutan') => Frame;
  greyscale: (frame: Frame) => Frame;
  srgbToLinear: (channel: number) => number;
  linearToSrgb: (value: number) => number;
  BLANK_L_THRESHOLD: number;
  FLAT_STD_THRESHOLD: number;
}

interface RunResult {
  readonly code: number | null;
  readonly overflow: boolean;
  readonly timedOut?: boolean;
  readonly stdout: Buffer;
  readonly stderr: string;
}

interface RunOptions {
  readonly maxBytes: number;
  readonly input?: Buffer;
  readonly timeoutMs?: number;
}

interface AnalyseDeps {
  run: (command: string, args: string[], options: RunOptions) => Promise<RunResult>;
  fs: Record<string, unknown>;
  cwd: string;
  pid: number;
  out: (text: string) => void;
  err: (text: string) => void;
}

interface AnalyseModule {
  runAnalyse: (argv: string[], deps: AnalyseDeps) => Promise<number>;
  defaultDeps: () => AnalyseDeps;
  runTool: (command: string, args: string[], options: RunOptions) => Promise<RunResult>;
  MissingToolError: new (message: string) => Error;
}

const corePath = resolve('scripts/playtest/analysis-core.mjs');
const analysePath = resolve('scripts/playtest/analyse.mjs');

async function loadCore(): Promise<CoreModule> {
  return (await import(pathToFileURL(corePath).href)) as CoreModule;
}

async function loadAnalyse(): Promise<AnalyseModule> {
  return (await import(pathToFileURL(analysePath).href)) as AnalyseModule;
}

type Rgb = readonly [number, number, number];

/** A frame filled by `paint(x, y)`. */
function frame(width: number, height: number, paint: (x: number, y: number) => Rgb): Frame {
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(paint(x, y), (y * width + x) * 3);
    }
  }
  return { width, height, data };
}

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];
const GREY: Rgb = [128, 128, 128];
const RED: Rgb = [220, 30, 30];

const within = (rect: Rect, x: number, y: number): boolean =>
  x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;

describe('playtest analysis readings', () => {
  it('flags a uniform frame with one occupied band', async () => {
    const { analyseFrame } = await loadCore();
    const result = analyseFrame(frame(16, 16, () => GREY));
    expect(result.flags).toEqual({ uniform: true, blank: false, flat: true });
    expect(result.bands.over2Percent).toBe(1);
  });

  it('flags a black frame as blank and a low-variance frame as flat', async () => {
    const { analyseFrame } = await loadCore();
    expect(analyseFrame(frame(16, 16, () => BLACK)).flags.blank).toBe(true);
    const lowVariance = analyseFrame(
      frame(16, 16, (x) => (x % 2 === 0 ? [120, 120, 120] : [122, 122, 122])),
    );
    expect(lowVariance.flags).toEqual({ uniform: false, blank: false, flat: true });
    const twoTone = analyseFrame(frame(16, 16, (x) => (x < 8 ? BLACK : WHITE)));
    expect(twoTone.flags).toEqual({ uniform: false, blank: false, flat: false });
  });

  it('calls a frame blank only when at least 99 % of its pixels are dark', async () => {
    const { analyseFrame } = await loadCore();
    const darkUntil = (bright: number) =>
      analyseFrame(frame(200, 1, (x) => (x < 200 - bright ? BLACK : WHITE))).flags.blank;
    expect(darkUntil(1)).toBe(true);
    expect(darkUntil(2)).toBe(true);
    expect(darkUntil(3)).toBe(false);
  });

  it('samples dominant colours above the full-scan limit without aliasing against the row width', async () => {
    const { analyseFrame } = await loadCore();
    // Alternating columns with a limit giving a stride of 2 on an even width, as a 4 MP+
    // Retina capture does: an unstaggered stride would see only one colour.
    const result = analyseFrame(
      frame(64, 64, (x) => (x % 2 === 0 ? BLACK : WHITE)),
      {},
      { fullScanPixels: 2048 },
    );
    expect(result.dominant.map((colour) => colour.hex).sort()).toEqual(['#000000', '#ffffff']);
    for (const colour of result.dominant) expect(colour.share).toBeCloseTo(0.5, 2);
  });

  it('wraps reserved hue angles across the negative axis', async () => {
    const { analyseFrame, srgbToOklab } = await loadCore();
    // A blue-violet whose Oklab hue lies near -78 degrees, matched by a target on its other side.
    const violet: Rgb = [60, 40, 230];
    const [, a, b] = srgbToOklab(...violet);
    expect(Math.atan2(b, a)).toBeLessThan(0);
    const result = analyseFrame(
      frame(4, 4, () => violet),
      {
        reservedHues: { hues: [{ id: 'violet', hex: '#3c28e6', toleranceDegrees: 1 }] },
      },
    );
    expect(result.reservedHues).toEqual([{ id: 'violet', collisions: 16 }]);
  });

  it('rejects malformed analysis input', async () => {
    const { AnalysisInputSchema } = await loadCore();
    expect(AnalysisInputSchema.safeParse({ bands: 11 }).success).toBe(false);
    expect(AnalysisInputSchema.safeParse({ bands: 1 }).success).toBe(false);
    expect(AnalysisInputSchema.safeParse({ unknown: true }).success).toBe(false);
    expect(AnalysisInputSchema.safeParse({ palette: { stone: 'grey' } }).success).toBe(false);
    const many = Array.from({ length: 65 }, () => ({ x: 0, y: 0, width: 1, height: 1 }));
    expect(AnalysisInputSchema.safeParse({ ignore: many }).success).toBe(false);
    expect(AnalysisInputSchema.safeParse({ ignore: many.slice(0, 64) }).success).toBe(true);
  });

  it('reports known bands for a two-tone frame', async () => {
    const { analyseFrame } = await loadCore();
    const result = analyseFrame(frame(64, 32, (x) => (x < 32 ? BLACK : WHITE)));
    expect(result.bands.occupancy).toEqual([0.5, 0, 0, 0, 0.5]);
    expect(result.bands.threeBands).toEqual([0.5, 0, 0.5]);
    expect(result.bands.over2Percent).toBe(2);
    expect(result.dominant.map((colour) => colour.hex).sort()).toEqual(['#000000', '#ffffff']);
  });

  it('measures figure-to-ground against a ring that excludes other rectangles', async () => {
    const { analyseFrame } = await loadCore();
    const square = { id: 'figure', x: 12, y: 12, width: 8, height: 8 };
    const neighbour = { id: 'neighbour', x: 21, y: 12, width: 2, height: 8 };
    const image = frame(32, 32, (x, y) =>
      within(square, x, y) || within(neighbour, x, y) ? WHITE : BLACK,
    );
    const alone = analyseFrame(image, { rectangles: [square] });
    expect(alone.figureGround[0]).toMatchObject({
      id: 'figure',
      insideMedianL: 1,
      surroundMedianL: 0,
    });
    expect(alone.figureGround[0]?.deltaL).toBeCloseTo(1, 3);
    const both = analyseFrame(image, { rectangles: [square, neighbour] });
    const figure = both.figureGround[0];
    expect(figure?.surroundPixels).toBe((alone.figureGround[0]?.surroundPixels ?? 0) - 16);
    expect(figure?.surroundMedianL).toBe(0);
  });

  it('excludes an ignored letterbox from every reading', async () => {
    const { analyseFrame } = await loadCore();
    const bars = (y: number): boolean => y < 4 || y >= 28;
    const image = frame(32, 32, (_x, y) => (bars(y) ? BLACK : GREY));
    const ignore = [
      { x: 0, y: 0, width: 32, height: 4 },
      { x: 0, y: 28, width: 32, height: 4 },
    ];
    const ignored = analyseFrame(image, { ignore });
    expect(ignored.pixels).toBe(32 * 24);
    expect(ignored.flags.uniform).toBe(true);
    expect(ignored.dominant).toHaveLength(1);
    expect(ignored.bands.over2Percent).toBe(1);
    expect(analyseFrame(image).flags.uniform).toBe(false);
    // A letterbox bar inside a figure ring, a tier and a reserved hue changes none of them.
    const redBars = frame(32, 32, (_x, y) => (bars(y) ? RED : GREY));
    const readings = analyseFrame(redBars, {
      ignore,
      rectangles: [{ id: 'figure', x: 8, y: 4, width: 16, height: 8 }],
      tiers: [{ id: 'all', x: 0, y: 0, width: 32, height: 32 }],
      reservedHues: { hues: [{ id: 'alarm', hex: '#dc1e1e', toleranceDegrees: 15 }] },
    });
    expect(readings.figureGround[0]?.deltaL).toBe(0);
    expect(readings.tiers?.[0]?.threeBands).toEqual([0, 1, 0]);
    expect(readings.reservedHues).toEqual([{ id: 'alarm', collisions: 0 }]);
  });

  it('gives dominant colours without roles when no palette is passed', async () => {
    const { analyseFrame } = await loadCore();
    const result = analyseFrame(frame(8, 8, (x) => (x < 4 ? GREY : RED)));
    expect(
      result.dominant.every((colour) => colour.nearestRole === null && colour.deltaE === null),
    ).toBe(true);
  });

  it('measures one frame against two palettes with different distances', async () => {
    const { analyseFrame } = await loadCore();
    const image = frame(8, 8, () => [70, 80, 95]);
    const near = analyseFrame(image, { palette: { stone: '#465060' } }).dominant[0];
    const far = analyseFrame(image, { palette: { torch: '#e0a040', stone: '#ffffff' } })
      .dominant[0];
    expect(near?.nearestRole).toBe('stone');
    expect(far?.nearestRole).toBe('torch');
    expect(near?.deltaE ?? 1).toBeLessThan(0.05);
    expect(far?.deltaE ?? 0).toBeGreaterThan(0.3);
    // No palette or theme colour is built into the core.
    expect(readFileSync(corePath, 'utf8')).not.toMatch(/['"]#[0-9a-fA-F]{6}['"]/);
  });

  it('counts reserved-hue pixels outside the signal rectangles', async () => {
    const { analyseFrame } = await loadCore();
    const signal = { x: 0, y: 0, width: 4, height: 4 };
    const image = frame(8, 8, (x) => (x < 4 ? RED : GREY));
    const result = analyseFrame(image, {
      reservedHues: {
        hues: [{ id: 'alarm', hex: '#dc1e1e', toleranceDegrees: 15 }],
        signals: [signal],
      },
      tiers: [{ id: 'left', x: 0, y: 0, width: 4, height: 8 }],
    });
    expect(result.reservedHues).toEqual([{ id: 'alarm', collisions: 4 * 8 - 16 }]);
    expect(result.tiers?.[0]?.threeBands.reduce((total, value) => total + value, 0)).toBeCloseTo(
      1,
      6,
    );
  });

  it('simulates colour-blindness and greyscale on known pixels', async () => {
    const { simulateCvd, greyscale, srgbToLinear, linearToSrgb } = await loadCore();
    const image = frame(2, 1, (x) => (x === 0 ? WHITE : [255, 0, 0]));
    for (const kind of ['protan', 'deutan'] as const) {
      const view = simulateCvd(image, kind);
      expect([...view.data.slice(0, 3)]).toEqual([255, 255, 255]);
    }
    // Machado 2009 protanopia (severity 1.0), first column, on linear pure red.
    // Machado 2009 severity 1.0: the first matrix column applied to linear pure red.
    const protanRed = simulateCvd(image, 'protan').data.slice(3, 6);
    expect([...protanRed]).toEqual([0.152286, 0.114503, -0.003882].map(linearToSrgb));
    const deutanRed = simulateCvd(image, 'deutan').data.slice(3, 6);
    expect([...deutanRed]).toEqual([0.367322, 0.280085, -0.01182].map(linearToSrgb));
    expect(srgbToLinear(255)).toBe(1);
    const grey = greyscale(image).data;
    expect([...grey.slice(0, 3)]).toEqual([255, 255, 255]);
    // Neutral grey at red's Oklab L (0.628), which is linear L^3 in sRGB.
    expect([...grey.slice(3, 6)]).toEqual(Array(3).fill(linearToSrgb(0.6279553606 ** 3)));
  });
});

describe('playtest:analyse command', () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  function workspace(): { root: string; image: string; outDir: string } {
    const root = mkdtempSync(join(tmpdir(), 'uplift-analyse-'));
    roots.push(root);
    const image = join(root, 'capture%d.png');
    writeFileSync(image, 'image bytes; the runner is faked');
    return { root, image, outDir: join(root, '.playtest', 'analysis') };
  }

  interface FakeOptions {
    readonly width?: number;
    readonly height?: number;
    readonly probeCode?: number;
    readonly missing?: string;
    readonly stream?: Record<string, unknown>;
  }

  function fakeRun(options: FakeOptions = {}) {
    const width = options.width ?? 4;
    const height = options.height ?? 2;
    const calls: Array<{ command: string; args: string[]; input: Buffer | undefined }> = [];
    return {
      calls,
      run: async (command: string, args: string[], runOptions: RunOptions): Promise<RunResult> => {
        calls.push({ command, args, input: runOptions.input });
        const { MissingToolError } = await loadAnalyse();
        if (command === options.missing) throw new MissingToolError(`${command} is not installed`);
        if (command === 'ffprobe') {
          return {
            code: options.probeCode ?? 0,
            overflow: false,
            stdout: Buffer.from(
              JSON.stringify({ streams: [{ width, height, pix_fmt: 'rgb24', ...options.stream }] }),
            ),
            stderr:
              options.probeCode === undefined ? '' : 'Invalid data found when processing input',
          };
        }
        const pixels = Buffer.alloc(width * height * 3);
        for (let index = 0; index < width * height; index += 1) {
          pixels.set(index % width < width / 2 ? [0, 0, 0] : [255, 255, 255], index * 3);
        }
        return { code: 0, overflow: false, stdout: pixels, stderr: '' };
      },
    };
  }

  async function deps(
    root: string,
    run: AnalyseDeps['run'],
    fsOverrides: Record<string, unknown> = {},
  ) {
    const { defaultDeps } = await loadAnalyse();
    const base = defaultDeps();
    const errors: string[] = [];
    return {
      errors,
      deps: {
        ...base,
        run,
        cwd: root,
        fs: { ...base.fs, ...fsOverrides },
        out: () => undefined,
        err: (text: string) => {
          errors.push(text);
        },
      },
    };
  }

  const reports = (outDir: string): string[] => {
    try {
      return readdirSync(outDir);
    } catch {
      return [];
    }
  };

  it('decodes the hashed bytes through stdin with pipe-only tools and writes a report', async () => {
    const { runAnalyse } = await loadAnalyse();
    const { root, image, outDir } = workspace();
    const fake = fakeRun();
    const { deps: injected } = await deps(root, fake.run);
    expect(await runAnalyse([image], injected)).toBe(0);
    const [name] = reports(outDir);
    expect(name).toMatch(/^capture%d-[0-9a-f]{8}\.json$/);
    const report = JSON.parse(readFileSync(join(outDir, name ?? ''), 'utf8')) as {
      source: { width: number; notes: string[] };
      analysis: Analysis;
    };
    expect(report.source.width).toBe(4);
    expect(report.source.notes.join(' ')).toContain('orientation metadata is ignored');
    expect(report.analysis.bands.threeBands).toEqual([0.5, 0, 0.5]);
    const bytes = readFileSync(image);
    for (const call of fake.calls) {
      // The file name (with its %d) never reaches a tool: the bytes go on stdin.
      expect(call.args.join(' ')).not.toContain('capture');
      expect(call.args).toEqual(
        expect.arrayContaining(['-protocol_whitelist', 'pipe', '-f', 'image2pipe', 'pipe:0']),
      );
      expect(call.args).not.toContain('-y');
      expect(call.input?.equals(bytes)).toBe(true);
    }
    expect(fake.calls.find((call) => call.command === 'ffmpeg')?.args).toContain('-noautorotate');
  });

  it('refuses bad inputs with exit 2, a message naming the input, and no report', async () => {
    const { runAnalyse } = await loadAnalyse();
    const cases: Array<{
      name: string;
      argv: (paths: ReturnType<typeof workspace>) => string[];
      run?: ReturnType<typeof fakeRun>;
      names: string;
    }> = [
      { name: 'missing', argv: ({ root }) => [join(root, 'absent.png')], names: 'absent.png' },
      { name: 'flag', argv: () => ['-i'], names: '-i' },
      { name: 'url', argv: () => ['http://example.com/a.png'], names: 'http://example.com/a.png' },
      {
        name: 'directory',
        argv: ({ root }) => {
          mkdirSync(join(root, 'folder.png'));
          return [join(root, 'folder.png')];
        },
        names: 'folder.png',
      },
      {
        name: 'symbolic link',
        argv: ({ root, image }) => {
          symlinkSync(image, join(root, 'link.png'));
          return [join(root, 'link.png')];
        },
        names: 'link.png',
      },
      {
        name: 'undecodable',
        argv: ({ image }) => [image],
        run: fakeRun({ probeCode: 1 }),
        names: 'capture%d.png',
      },
      {
        name: 'over cap',
        argv: ({ image }) => [image],
        run: fakeRun({ width: 5000, height: 4000 }),
        names: 'capture%d.png',
      },
      {
        name: 'hdr',
        argv: ({ image }) => [image],
        run: fakeRun({ stream: { color_transfer: 'smpte2084' } }),
        names: 'capture%d.png',
      },
      {
        name: 'wide gamut',
        argv: ({ image }) => [image],
        run: fakeRun({ stream: { color_primaries: 'bt2020' } }),
        names: 'capture%d.png',
      },
      {
        name: 'outside rectangle',
        argv: ({ image, root }) => {
          const input = join(root, 'input.json');
          writeFileSync(
            input,
            JSON.stringify({ rectangles: [{ id: 'x', x: 3, y: 0, width: 2, height: 1 }] }),
          );
          return [image, '--input', input];
        },
        names: 'capture%d.png',
      },
      {
        name: 'whole frame ignored',
        argv: ({ image, root }) => {
          const input = join(root, 'input.json');
          writeFileSync(input, JSON.stringify({ ignore: [{ x: 0, y: 0, width: 4, height: 2 }] }));
          return [image, '--input', input];
        },
        names: 'capture%d.png',
      },
      {
        name: 'non-JSON input',
        argv: ({ image, root }) => {
          writeFileSync(join(root, 'input.json'), '{ not json');
          return [image, '--input', join(root, 'input.json')];
        },
        names: 'input.json',
      },
      {
        name: 'output outside .playtest',
        argv: ({ image, root }) => [image, '--out', join(root, 'report.json')],
        names: 'report.json',
      },
      {
        name: 'output not JSON',
        argv: ({ image, root }) => [image, '--out', join(root, '.playtest', 'report.png')],
        names: 'report.png',
      },
      {
        name: 'output onto the input JSON, case-folded',
        argv: ({ image, root }) => {
          mkdirSync(join(root, '.playtest'), { recursive: true });
          const input = join(root, '.playtest', 'input.json');
          writeFileSync(input, '{}');
          return [image, '--input', input, '--out', join(root, '.playtest', 'INPUT.json')];
        },
        names: 'INPUT.json',
      },
    ];
    for (const testCase of cases) {
      const paths = workspace();
      const fake = testCase.run ?? fakeRun();
      const { deps: injected, errors } = await deps(paths.root, fake.run);
      expect(await runAnalyse(testCase.argv(paths), injected), testCase.name).toBe(2);
      expect(reports(paths.outDir), testCase.name).toEqual([]);
      expect(errors.join(''), testCase.name).toContain(testCase.names);
      if (testCase.name === 'over cap') {
        expect(fake.calls.map((call) => call.command)).toEqual(['ffprobe']);
      }
    }
  });

  it('exits 3 with the setup pointer when ffprobe or ffmpeg is missing', async () => {
    const { runAnalyse } = await loadAnalyse();
    for (const tool of ['ffprobe', 'ffmpeg']) {
      const { root, image, outDir } = workspace();
      const { deps: injected, errors } = await deps(root, fakeRun({ missing: tool }).run);
      expect(await runAnalyse([image], injected), tool).toBe(3);
      expect(reports(outDir), tool).toEqual([]);
      expect(errors.join(''), tool).toContain(tool);
    }
  });

  it('maps a missing executable, an output overflow and a timeout in the real runner', async () => {
    const { runTool, MissingToolError } = await loadAnalyse();
    await expect(runTool('uplift-no-such-tool', [], { maxBytes: 10 })).rejects.toBeInstanceOf(
      MissingToolError,
    );
    await expect(runTool('uplift-no-such-tool', [], { maxBytes: 10 })).rejects.toThrow(
      'README.md#agent-playtesting-tools',
    );
    const node = process.execPath;
    const loud = await runTool(node, ['-e', "process.stdout.write('x'.repeat(5000))"], {
      maxBytes: 100,
    });
    expect(loud).toMatchObject({ code: null, overflow: true });
    const echo = await runTool(node, ['-e', 'process.stdin.pipe(process.stdout)'], {
      maxBytes: 100,
      input: Buffer.from('bytes in'),
    });
    expect(echo).toMatchObject({ code: 0, overflow: false });
    expect(echo.stdout.toString()).toBe('bytes in');
    const slow = await runTool(node, ['-e', 'setTimeout(() => {}, 10000)'], {
      maxBytes: 100,
      timeoutMs: 200,
    });
    expect(slow).toMatchObject({ code: null, timedOut: true });
  });

  it('leaves no partial report when the final rename fails', async () => {
    const { runAnalyse } = await loadAnalyse();
    const { root, image, outDir } = workspace();
    const { deps: injected } = await deps(root, fakeRun().run, {
      rename: () => Promise.reject(new Error('disk full')),
    });
    expect(await runAnalyse([image], injected)).toBe(1);
    expect(reports(outDir)).toEqual([]);
  });

  it('notes alpha sources instead of silently treating them as opaque', async () => {
    const { runAnalyse } = await loadAnalyse();
    const { root, image, outDir } = workspace();
    const { deps: injected } = await deps(root, fakeRun({ stream: { pix_fmt: 'rgba' } }).run);
    expect(await runAnalyse([image], injected)).toBe(0);
    const [name] = reports(outDir);
    const report = JSON.parse(readFileSync(join(outDir, name ?? ''), 'utf8')) as {
      source: { notes: string[] };
    };
    expect(report.source.notes.join(' ')).toContain('alpha is dropped');
  });
});
