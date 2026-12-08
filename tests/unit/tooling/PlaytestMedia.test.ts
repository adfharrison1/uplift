import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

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

type Run = (command: string, args: string[], options: RunOptions) => Promise<RunResult>;

interface MediaDeps {
  run: Run;
  fs: Record<string, (...args: never[]) => unknown>;
  hashFile: (path: string) => Promise<string>;
  cwd: string;
  pid: number;
  out: (text: string) => void;
  err: (text: string) => void;
}

interface MediaModule {
  runMedia: (argv: string[], deps: MediaDeps) => Promise<number>;
  defaultDeps: () => MediaDeps;
  stampFilter: (seconds: number, letter?: string) => string;
  formatTimestamp: (seconds: number) => string;
  srgbFilter: (colour: { matrix: string | null }, height: number) => string;
  MAX_SAMPLED_FRAMES: number;
  MAX_EXCERPT_SECONDS: number;
}

interface AnalyseModule {
  runTool: Run;
  SETUP_POINTER: string;
}

async function loadMedia(): Promise<MediaModule> {
  return (await import(pathToFileURL(resolve('scripts/playtest/media.mjs')).href)) as MediaModule;
}

async function loadAnalyse(): Promise<AnalyseModule> {
  return (await import(
    pathToFileURL(resolve('scripts/playtest/analyse.mjs')).href
  )) as AnalyseModule;
}

const ok = (stdout = ''): RunResult => ({
  code: 0,
  overflow: false,
  stdout: Buffer.from(stdout),
  stderr: '',
});

interface FakeOptions {
  readonly audio?: boolean;
  readonly format?: string;
  readonly transfer?: string;
  readonly primaries?: string;
  readonly width?: number;
  readonly height?: number;
  readonly duration?: number;
  readonly videoDuration?: number;
  readonly startTime?: number;
  readonly coverArt?: boolean;
  readonly cuts?: readonly number[];
  readonly sceneTimeout?: boolean;
  readonly drawtext?: boolean;
  readonly keyframes?: readonly number[];
  /** 1-based frame numbers ffmpeg "succeeds" on without writing a file. */
  readonly unwritten?: readonly number[];
}

/**
 * Answers ffprobe and ffmpeg by their arguments, records every call, and writes the files a
 * real ffmpeg would write, so the helper's own existence checks are exercised.
 */
function fakeRun(options: FakeOptions = {}) {
  const calls: Array<{ command: string; args: string[] }> = [];
  const run: Run = async (command, args) => {
    calls.push({ command, args });
    const joined = args.join(' ');
    if (command === 'ffprobe' && joined.includes('-skip_frame')) {
      return ok((options.keyframes ?? [0, 1, 2, 3]).map((time) => `${time.toFixed(6)}\n`).join(''));
    }
    if (command === 'ffprobe') {
      const excerpt = joined.includes('excerpt');
      const video = {
        index: options.coverArt === true ? 1 : 0,
        codec_type: 'video',
        width: options.width ?? 160,
        height: options.height ?? 90,
        pix_fmt: 'yuv420p',
        ...(options.videoDuration === undefined ? {} : { duration: String(options.videoDuration) }),
        ...(options.transfer === undefined ? {} : { color_transfer: options.transfer }),
        ...(options.primaries === undefined ? {} : { color_primaries: options.primaries }),
        disposition: { attached_pic: 0 },
      };
      const cover = {
        index: 0,
        codec_type: 'video',
        width: 600,
        height: 600,
        disposition: { attached_pic: 1 },
      };
      const streams = [
        ...(options.coverArt === true ? [cover] : []),
        video,
        ...(options.audio === true ? [{ codec_type: 'audio' }] : []),
      ];
      return ok(
        JSON.stringify({
          streams,
          format: {
            format_name: options.format ?? 'mov,mp4,m4a,3gp,3g2,mj2',
            duration: String(excerpt ? 2 : (options.duration ?? 4)),
            start_time: String(options.startTime ?? 0),
          },
        }),
      );
    }
    if (joined.includes('-filters')) {
      return ok(
        options.drawtext === true
          ? ' T.C drawtext          V->V       Draw text\n'
          : ' .. showinfo   V->V\n',
      );
    }
    if (joined.includes('scene')) {
      if (options.sceneTimeout === true) {
        return { code: null, overflow: false, timedOut: true, stdout: Buffer.alloc(0), stderr: '' };
      }
      return ok(
        (options.cuts ?? [])
          .map(
            (time) =>
              `frame:0 pts:0 pts_time:${time + (options.startTime ?? 0)}\nlavfi.scene_score=0.5\n`,
          )
          .join(''),
      );
    }
    const target = args.at(-1) ?? '';
    const frame = /frame-(\d+)(-stamped)?\.png$/.exec(target);
    if (frame === null || !(options.unwritten ?? []).includes(Number(frame[1]))) {
      writeFileSync(target, 'written');
    }
    return ok();
  };
  return { calls, run };
}

describe('playtest:media', () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  function workspace(name = "clip with spaces 'quoted' $(touch pwned).mp4") {
    const root = mkdtempSync(join(tmpdir(), 'uplift-media-'));
    roots.push(root);
    mkdirSync(join(root, '.playtest', 'references'), { recursive: true });
    const source = join(root, '.playtest', 'references', name);
    writeFileSync(source, 'clip bytes');
    return { root, source };
  }

  async function deps(root: string, run: Run) {
    const { defaultDeps } = await loadMedia();
    const base = defaultDeps();
    const errors: string[] = [];
    const outputs: string[] = [];
    return {
      errors,
      outputs,
      deps: {
        ...base,
        run,
        cwd: root,
        out: (text: string) => {
          outputs.push(text);
        },
        err: (text: string) => {
          errors.push(text);
        },
      },
    };
  }

  const manifestOf = <T>(outputs: string[]): T =>
    JSON.parse(readFileSync(join((outputs[0] ?? '').trim(), 'manifest.json'), 'utf8')) as T;

  it('reads the source as one confined file: argument and writes only inside the fresh folder, for every operation', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace();
    const before = statSync(source).mtimeMs;
    for (const argv of [
      ['probe', source],
      ['frames', source, '--count', '2'],
      ['excerpt', source, '--start', '1', '--duration', '1'],
    ]) {
      const fake = fakeRun();
      const { deps: injected, outputs } = await deps(root, fake.run);
      expect(await runMedia(argv, injected), argv[0]).toBe(0);
      const folder = argv[0] === 'probe' ? null : (outputs[0] ?? '').trim();
      for (const call of fake.calls) {
        expect(call.args, argv[0]).not.toContain('-y');
        if (call.args.includes(`file:${source}`)) {
          expect(call.args.join(' ')).toContain(
            '-protocol_whitelist file -format_whitelist mov,mp4',
          );
        }
        const isWriter =
          call.command === 'ffmpeg' && !call.args.includes('-filters') && call.args.at(-1) !== '-';
        if (isWriter) {
          expect(call.args).toContain('-n');
          expect(call.args.at(-1)?.startsWith(`${folder ?? ''}/`)).toBe(true);
        }
      }
    }
    expect(readFileSync(source, 'utf8')).toBe('clip bytes');
    expect(statSync(source).mtimeMs).toBe(before);
  });

  it('refuses bad sources and outputs before any spawn', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace();
    const percent = workspace('frame%d.mp4');
    mkdirSync(join(root, '.playtest', 'taken'));
    const cases: string[][] = [
      ['frames', 'http://example.com/clip.mp4'],
      ['frames', 'concat:a.mp4|b.mp4'],
      ['probe', '-i'],
      ['frames', percent.source],
      ['frames', source, '--out', source],
      ['frames', source, '--out', join(root, 'outside')],
      ['frames', source, '--out', join(root, '.playtest', 'o%d')],
      ['frames', source, '--out', join(root, '.playtest', 'taken')],
      ['frames', source, '--count', '0'],
      ['frames', source, '--count', '2.5'],
      ['excerpt', source, '--start', '1'],
      ['frames', source, '--letter', 'A'],
    ];
    for (const argv of cases) {
      const fake = fakeRun();
      const { deps: injected, errors } = await deps(root, fake.run);
      expect(await runMedia(argv, injected), argv.join(' ')).toBe(2);
      expect(fake.calls, argv.join(' ')).toEqual([]);
      expect(errors.join(''), argv.join(' ')).toMatch(/playtest:media: /);
    }
  });

  it('refuses a playlist or concat container that would read other files', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace('list.m3u8');
    for (const format of ['hls', 'concat']) {
      const fake = fakeRun({ format });
      const { deps: injected, errors } = await deps(root, fake.run);
      expect(await runMedia(['frames', source], injected), format).toBe(2);
      expect(errors.join(''), format).toContain('not an allowed video container');
      expect(
        fake.calls.map((call) => call.command),
        format,
      ).toEqual(['ffprobe']);
    }
  });

  it('never creates a folder outside .playtest through a symbolic link', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace();
    const outside = mkdtempSync(join(tmpdir(), 'uplift-outside-'));
    roots.push(outside);
    symlinkSync(outside, join(root, '.playtest', 'link'));
    const { deps: injected } = await deps(root, fakeRun().run);
    expect(
      await runMedia(['frames', source, '--out', join(root, '.playtest', 'link', 'new')], injected),
    ).toBe(2);
    expect(readdirSync(outside)).toEqual([]);
  });

  it('fails rather than sharing an output folder another run creates after the check', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace();
    const target = join(root, '.playtest', 'raced');
    const { deps: injected, errors } = await deps(root, fakeRun().run);
    const realLstat = injected.fs.lstat as unknown as (path: string) => Promise<unknown>;
    let raced = false;
    injected.fs = {
      ...injected.fs,
      lstat: (async (path: string) => {
        if (path === target && !raced) {
          // Another run takes the folder between this run's check and its creation.
          raced = true;
          mkdirSync(target);
          writeFileSync(join(target, 'other-run.txt'), 'kept');
          throw Object.assign(new Error('missing'), { code: 'ENOENT' });
        }
        return realLstat(path);
      }) as never,
    };
    expect(await runMedia(['frames', source, '--count', '2', '--out', target], injected)).toBe(2);
    expect(errors.join('')).toContain('already exists');
    expect(readFileSync(join(target, 'other-run.txt'), 'utf8')).toBe('kept');
  });

  it('picks a fresh default folder name and removes the folder when a run fails', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace('clip.mp4');
    for (let run = 0; run < 2; run += 1) {
      const { deps: injected } = await deps(root, fakeRun().run);
      expect(await runMedia(['frames', source, '--count', '1'], injected)).toBe(0);
    }
    expect(readdirSync(join(root, '.playtest', 'media')).sort()).toEqual([
      'clip-frames',
      'clip-frames-2',
    ]);
    // ffmpeg "succeeds" without writing frame 2 (past the end of the video).
    const { deps: failing, errors } = await deps(root, fakeRun({ unwritten: [2] }).run);
    expect(await runMedia(['frames', source, '--count', '3'], failing)).toBe(2);
    expect(errors.join('')).toContain('no frame at 00:00:02.000');
    expect(readdirSync(join(root, '.playtest', 'media')).sort()).toEqual([
      'clip-frames',
      'clip-frames-2',
    ]);
  });

  it('caps sampling at 48 frames and excerpts at 120 s, reporting the actual start and duration', async () => {
    const { runMedia, MAX_SAMPLED_FRAMES, MAX_EXCERPT_SECONDS } = await loadMedia();
    const { root, source } = workspace();
    const frames = fakeRun({ duration: 600 });
    const { deps: frameDeps, outputs } = await deps(root, frames.run);
    expect(await runMedia(['frames', source, '--count', '500'], frameDeps)).toBe(0);
    expect(frames.calls.filter((call) => call.args.at(-1)?.endsWith('.png'))).toHaveLength(
      MAX_SAMPLED_FRAMES,
    );
    expect(manifestOf<{ sampling: object }>(outputs).sampling).toMatchObject({
      requested: 500,
      sampled: 48,
    });

    // A clip starting at 1.5 s with keyframes every 2 s: the excerpt from 3 s starts at 2 s.
    const excerpt = fakeRun({ duration: 600, startTime: 1.5, keyframes: [1.5, 3.5, 5.5] });
    const { deps: excerptDeps, outputs: excerptOut } = await deps(root, excerpt.run);
    expect(
      await runMedia(['excerpt', source, '--start', '3', '--duration', '500'], excerptDeps),
    ).toBe(0);
    const cut = excerpt.calls.find((call) => call.args.includes('copy'));
    expect(cut?.args).toEqual(
      expect.arrayContaining(['-t', MAX_EXCERPT_SECONDS.toFixed(3), '-c', 'copy', '-n', '-fs']),
    );
    expect(cut?.args.at(-1)?.endsWith('excerpt.mp4')).toBe(true);
    expect(manifestOf<{ requested: object; actual: object }>(excerptOut)).toMatchObject({
      requested: { cappedDuration: 120 },
      actual: { start: 2, startTimestamp: '00:00:02.000', duration: 2 },
    });

    const unknown = fakeRun({ keyframes: [] });
    const { deps: unknownDeps, outputs: unknownOut } = await deps(root, unknown.run);
    expect(
      await runMedia(['excerpt', source, '--start', '1', '--duration', '1'], unknownDeps),
    ).toBe(0);
    expect(manifestOf<{ actual: object }>(unknownOut).actual).toMatchObject({
      start: null,
      startTimestamp: null,
    });
  });

  it('samples within the video stream when the container runs longer, and maps the picture stream', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace();
    const fake = fakeRun({ duration: 10, videoDuration: 4, coverArt: true });
    const { deps: injected, outputs } = await deps(root, fake.run);
    expect(await runMedia(['frames', source, '--count', '4'], injected)).toBe(0);
    const manifest = manifestOf<{ frames: Array<{ timestamp: string }> }>(outputs);
    expect(manifest.frames.map((frame) => frame.timestamp)).toEqual([
      '00:00:00.500',
      '00:00:01.500',
      '00:00:02.500',
      '00:00:03.500',
    ]);
    for (const call of fake.calls.filter(
      (entry) => entry.command === 'ffmpeg' && !entry.args.includes('-filters'),
    )) {
      expect(call.args.join(' ')).toContain('-map 0:1');
    }
  });

  it('reports a silent clip as silent without claiming sound was assessed', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace();
    for (const audio of [false, true]) {
      const { deps: injected, outputs } = await deps(root, fakeRun({ audio }).run);
      expect(await runMedia(['probe', source], injected)).toBe(0);
      const probe = JSON.parse(outputs.join('')) as { audio: object };
      expect(probe.audio).toMatchObject({ silent: !audio, soundAssessed: false });
    }
  });

  it('converts to full-range RGB PNG, refuses HDR and wide gamut, and flags scene cuts', async () => {
    const { runMedia, srgbFilter } = await loadMedia();
    const { root, source } = workspace();
    const fake = fakeRun({ cuts: [2] });
    const { deps: injected, outputs } = await deps(root, fake.run);
    expect(await runMedia(['frames', source, '--count', '4'], injected)).toBe(0);
    const extraction = fake.calls.find((call) => call.args.at(-1)?.endsWith('.png'));
    expect(extraction?.args.join(' ')).toContain('in_range=auto:out_range=full,format=rgb24');
    const scene = fake.calls.find((call) => call.args.join(' ').includes('scene'));
    expect(scene?.args.join(' ')).toContain("scale=320:-2,select='gt(scene,0.3)'");
    const manifest = manifestOf<{
      sceneDetection: string;
      frames: Array<{ timestamp: string; sceneCutBefore: boolean }>;
    }>(outputs);
    expect(manifest.sceneDetection).toBe('available');
    expect(manifest.frames.map((frame) => [frame.timestamp, frame.sceneCutBefore])).toEqual([
      ['00:00:00.500', false],
      ['00:00:01.500', false],
      ['00:00:02.500', true],
      ['00:00:03.500', false],
    ]);
    // Untagged sources follow the usual convention: BT.601 below 720 lines, BT.709 from 720.
    expect(srgbFilter({ matrix: null }, 480)).toContain('in_color_matrix=bt601');
    expect(srgbFilter({ matrix: null }, 1080)).toContain('in_color_matrix=bt709');
    expect(srgbFilter({ matrix: 'bt709' }, 480)).toContain('in_color_matrix=auto');

    for (const tags of [
      { transfer: 'smpte2084' },
      { transfer: 'arib-std-b67' },
      { primaries: 'bt2020' },
      { primaries: 'smpte432' },
    ]) {
      const refused = fakeRun(tags);
      const { deps: refusedDeps, errors } = await deps(root, refused.run);
      expect(await runMedia(['frames', source], refusedDeps), JSON.stringify(tags)).toBe(2);
      expect(errors.join(''), JSON.stringify(tags)).toContain('cannot be read as sRGB');
      expect(
        refused.calls.map((call) => call.command),
        JSON.stringify(tags),
      ).toEqual(['ffprobe']);
    }
  });

  it('caps decoded pixels for frames, while probe and excerpt still read large clips', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace();
    const big = fakeRun({ width: 8000, height: 4000 });
    const { deps: frameDeps, errors } = await deps(root, big.run);
    expect(await runMedia(['frames', source], frameDeps)).toBe(2);
    expect(errors.join('')).toContain('pixel cap');
    expect(big.calls.map((call) => call.command)).toEqual(['ffprobe']);
    const { deps: probeDeps, outputs } = await deps(
      root,
      fakeRun({ width: 8000, height: 4000 }).run,
    );
    expect(await runMedia(['probe', source], probeDeps)).toBe(0);
    expect(JSON.parse(outputs.join(''))).toMatchObject({ overPixelCap: true });
  });

  it('keeps the frames when scene detection times out, marking cuts unknown', async () => {
    const { runMedia } = await loadMedia();
    const { root, source } = workspace();
    const { deps: injected, outputs } = await deps(root, fakeRun({ sceneTimeout: true }).run);
    expect(await runMedia(['frames', source, '--count', '2'], injected)).toBe(0);
    const manifest = manifestOf<{
      sceneDetection: string;
      frames: Array<{ sceneCutBefore: boolean | null }>;
    }>(outputs);
    expect(manifest.sceneDetection).toContain('timed out');
    expect(manifest.frames.every((frame) => frame.sceneCutBefore === null)).toBe(true);
  });

  it('builds overlays only from timestamps and letters, and needs drawtext', async () => {
    const { runMedia, stampFilter, formatTimestamp } = await loadMedia();
    expect(formatTimestamp(3723.5)).toBe('01:02:03.500');
    expect(stampFilter(61.25, 'B')).toMatch(/^drawtext=text='00\\:01\\:01\.250 B':/);
    expect(() => stampFilter(1, "A'; movie=/etc/passwd")).toThrow();
    expect(() => stampFilter(1, 'a')).toThrow();

    const { root, source } = workspace();
    const stamped = fakeRun({ drawtext: true });
    const { deps: injected } = await deps(root, stamped.run);
    expect(
      await runMedia(['frames', source, '--count', '1', '--stamp', '--letter', 'C'], injected),
    ).toBe(0);
    const overlay = stamped.calls.find((call) => call.args.join(' ').includes('drawtext'));
    const vf = overlay?.args[overlay.args.indexOf('-vf') + 1] ?? '';
    expect(vf.slice(vf.indexOf('drawtext'))).toBe(stampFilter(2, 'C'));
    expect(vf).not.toContain('clip');

    const { deps: noDrawtext, errors } = await deps(root, fakeRun({ drawtext: false }).run);
    expect(await runMedia(['frames', source, '--stamp'], noDrawtext)).toBe(3);
    expect(errors.join('')).toContain('drawtext');
  });

  it('exits 3 with the README pointer from the real runner when a tool is missing', async () => {
    const { runMedia } = await loadMedia();
    const { runTool, SETUP_POINTER } = await loadAnalyse();
    const { root, source } = workspace();
    for (const tool of ['ffprobe', 'ffmpeg']) {
      const fake = fakeRun();
      // The named tool resolves to an executable that does not exist; the rest stay faked.
      const run: Run = (command, args, options) =>
        command === tool
          ? runTool(`uplift-missing-${tool}`, args, options)
          : fake.run(command, args, options);
      const { deps: injected, errors } = await deps(root, run);
      expect(await runMedia(['frames', source], injected), tool).toBe(3);
      expect(errors.join(''), tool).toContain(`uplift-missing-${tool}`);
      expect(errors.join(''), tool).toContain(SETUP_POINTER);
    }
  });
});
