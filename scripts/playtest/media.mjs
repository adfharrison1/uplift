/**
 * `npm run playtest:media -- <probe|frames|excerpt> <source> [options]`
 *
 * Local media helper for owner references:
 * - `probe`: the chosen video stream, duration, colour tags and audio presence, as JSON.
 * - `frames [--count N] [--stamp] [--letter X] [--out DIR]`: up to 48 evenly spaced frames as
 *   full-range RGB PNG converted from the source matrix, scene cuts (scene score above 0.3)
 *   and an atomic `manifest.json`.
 * - `excerpt --start S --duration D [--out DIR]`: a keyframe stream copy of at most 120 s,
 *   reporting the actual start and duration.
 *
 * Sources are local regular files in an allow-listed container, read through `file:` with
 * `-protocol_whitelist file` and `-format_whitelist`, so a playlist or concat list cannot pull
 * in other files. Tools run without a shell, never with `-y` (always `-n`), and write only into
 * a fresh directory under `.playtest/`, which is removed again if the run fails. Exit codes:
 * `0` done, `2` refused input or a failed conversion, `3` a missing tool or filter, `1` anything
 * else.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { MAX_FRAME_PIXELS } from './analysis-core.mjs';
import {
  MissingToolError,
  SETUP_POINTER,
  UsageError,
  checkInputPath,
  colourRefusal,
  makeDirectoryInside,
  runTool,
  writeAtomic,
} from './analyse.mjs';

export const MAX_SAMPLED_FRAMES = 48;
export const DEFAULT_SAMPLED_FRAMES = 12;
export const MAX_EXCERPT_SECONDS = 120;
export const MAX_EXCERPT_BYTES = 2 * 1024 * 1024 * 1024;
export const SCENE_THRESHOLD = 0.3;
export const MAX_SOURCE_BYTES = 8 * 1024 * 1024 * 1024;
/** Demuxers a source may use; text playlists (HLS, concat) and image sequences are excluded. */
export const SOURCE_FORMATS = 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpegts,flv,gif';
const EXCERPT_EXTENSIONS = [
  ['matroska', '.mkv'],
  ['webm', '.webm'],
  ['mov', '.mp4'],
  ['mpegts', '.ts'],
  ['avi', '.avi'],
  ['flv', '.flv'],
];
const PROBE_CAP_BYTES = 1024 * 1024;
const SCENE_CAP_BYTES = 4 * 1024 * 1024;
const FRAME_CAP_BYTES = 1024 * 1024;
const LONG_TIMEOUT_MS = 300_000;
const LETTER = /^[A-Z]$/;

/** `HH:MM:SS.mmm`, the only timestamp text that reaches a filter graph. */
export function formatTimestamp(seconds) {
  const millis = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(millis / 3_600_000);
  const minutes = Math.floor((millis % 3_600_000) / 60_000);
  const secs = Math.floor((millis % 60_000) / 1000);
  const rest = millis % 1000;
  const pad = (value, width) => String(value).padStart(width, '0');
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(secs, 2)}.${pad(rest, 3)}`;
}

/**
 * A drawtext filter whose text is only a timestamp and an optional variant letter. Colons are
 * escaped for the filter graph; nothing else can appear.
 */
export function stampFilter(seconds, letter) {
  if (letter !== undefined && !LETTER.test(letter)) {
    throw new UsageError(`a variant letter must be A to Z: ${letter}`);
  }
  const text = `${formatTimestamp(seconds)}${letter === undefined ? '' : ` ${letter}`}`;
  if (!/^\d{2}:\d{2}:\d{2}\.\d{3}( [A-Z])?$/.test(text)) throw new Error('unsafe overlay text');
  return `drawtext=text='${text.replaceAll(':', '\\:')}':x=8:y=8:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.6`;
}

/** Evenly spaced sample times across a clip, at most `MAX_SAMPLED_FRAMES`. */
export function sampleTimes(duration, count) {
  const n = Math.min(MAX_SAMPLED_FRAMES, count);
  return Array.from({ length: n }, (_, index) => (duration * (index + 0.5)) / n);
}

/**
 * Converts the source matrix and range to full-range RGB. An untagged source is read by the
 * usual convention: BT.709 from 720 lines up, BT.601 below. Primaries and transfer are not
 * converted; sources whose tags are not sRGB-compatible are refused before this runs.
 */
export function srgbFilter(colour, height) {
  const untagged = colour.matrix === null || colour.matrix === 'unknown';
  const matrix = untagged ? (height >= 720 ? 'bt709' : 'bt601') : 'auto';
  return `scale=in_color_matrix=${matrix}:in_range=auto:out_range=full,format=rgb24`;
}

function parseArgs(argv) {
  const [operation, source, ...rest] = argv;
  if (!['probe', 'frames', 'excerpt'].includes(operation)) {
    throw new UsageError('expected an operation: probe, frames or excerpt');
  }
  const options = { operation, source, count: DEFAULT_SAMPLED_FRAMES, stamp: false };
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index];
    const value = rest[index + 1];
    const needValue = () => {
      if (value === undefined) throw new UsageError(`${arg} needs a value`);
      index += 1;
      return value;
    };
    const number = (text) => {
      const parsed = Number(text);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new UsageError(`${arg} needs a non-negative number`);
      }
      return parsed;
    };
    if (arg === '--count') {
      options.count = number(needValue());
      if (!Number.isInteger(options.count) || options.count < 1) {
        throw new UsageError('--count needs a whole number of at least 1');
      }
    } else if (arg === '--start') options.start = number(needValue());
    else if (arg === '--duration') options.duration = number(needValue());
    else if (arg === '--out') options.out = needValue();
    else if (arg === '--letter') options.letter = needValue();
    else if (arg === '--stamp') options.stamp = true;
    else throw new UsageError(`unknown option ${arg}`);
  }
  if (operation === 'excerpt' && (options.start === undefined || options.duration === undefined)) {
    throw new UsageError('excerpt needs --start and --duration');
  }
  if (options.letter !== undefined && !options.stamp) {
    throw new UsageError('--letter needs --stamp');
  }
  return options;
}

export function defaultDeps() {
  return {
    run: runTool,
    fs: { lstat, mkdir, readFile, realpath, rename, rm, writeFile },
    hashFile: (path) =>
      new Promise((resolvePromise, reject) => {
        const hash = createHash('sha256');
        createReadStream(path, { flags: 'r' })
          .on('data', (chunk) => hash.update(chunk))
          .on('error', reject)
          .on('end', () => resolvePromise(hash.digest('hex')));
      }),
    cwd: process.cwd(),
    pid: process.pid,
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
  };
}

/** A source this helper will read: a local regular file, never a protocol or pattern. */
async function checkSource(source, deps) {
  if (typeof source === 'string' && source.includes('%')) {
    throw new UsageError(`refusing a source name containing %, which ffmpeg may expand: ${source}`);
  }
  return checkInputPath(source, deps.cwd, deps.fs, MAX_SOURCE_BYTES);
}

/**
 * Checks a requested output directory before any tool runs: inside `.playtest/`, not the
 * source, without `%`, not existing. Returns the absolute path, or `undefined` for the default.
 */
async function checkOutput(deps, requested, sourcePath) {
  if (requested === undefined) return undefined;
  const directory = resolve(deps.cwd, requested);
  if (directory === sourcePath) throw new UsageError(`the output equals the source: ${requested}`);
  if (requested.includes('%')) {
    throw new UsageError(`refusing an output containing %, which ffmpeg may expand: ${requested}`);
  }
  const root = join(deps.cwd, '.playtest');
  if (directory === root || !directory.startsWith(`${root}/`)) {
    throw new UsageError(`an output directory must be inside .playtest/: ${requested}`);
  }
  let exists = true;
  try {
    await deps.fs.lstat(directory);
  } catch {
    exists = false;
  }
  if (exists) throw new UsageError(`the output directory already exists: ${requested}`);
  return directory;
}

/** Creates the checked output directory, or a fresh default under `.playtest/media/`. */
async function freshDirectory(deps, checked, fallbackName) {
  const message = 'an output directory must be inside .playtest/';
  if (checked !== undefined) {
    await makeDirectoryInside(deps.fs, deps.cwd, dirname(checked), message);
    try {
      // Non-recursive, so a concurrent run that creates the same folder fails here instead of
      // sharing it and deleting the other run's output on failure.
      await deps.fs.mkdir(checked, { recursive: false });
    } catch (error) {
      if (error?.code === 'EEXIST')
        throw new UsageError(`the output directory already exists: ${checked}`);
      throw error;
    }
    return checked;
  }
  const parent = join(deps.cwd, '.playtest', 'media');
  await makeDirectoryInside(deps.fs, deps.cwd, parent, message);
  for (let attempt = 1; attempt < 1000; attempt += 1) {
    const candidate = join(parent, attempt === 1 ? fallbackName : `${fallbackName}-${attempt}`);
    try {
      // Non-recursive, so a concurrent run that takes the name first moves this one on.
      await deps.fs.mkdir(candidate, { recursive: false });
      return candidate;
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
    }
  }
  throw new UsageError(`no free output name for ${fallbackName}`);
}

function stderrTail(result) {
  if (result.timedOut === true) return ' (timed out)';
  if (result.overflow === true) return ' (too much output)';
  const tail = (result.stderr ?? '').trim().split('\n').slice(-2).join(' ').slice(0, 300);
  return tail.length === 0 ? '' : ` (${tail})`;
}

/** Options that confine every read of the source to the checked file and container. */
const SOURCE_INPUT = ['-protocol_whitelist', 'file', '-format_whitelist', SOURCE_FORMATS];

async function probe(deps, absolute) {
  const result = await deps.run(
    'ffprobe',
    [
      '-v',
      'error',
      ...SOURCE_INPUT,
      '-show_entries',
      'stream=index,codec_type,width,height,pix_fmt,color_transfer,color_primaries,color_space,color_range,duration:stream_disposition=attached_pic:format=format_name,duration,start_time',
      '-of',
      'json',
      `file:${absolute}`,
    ],
    { maxBytes: PROBE_CAP_BYTES },
  );
  const name = basename(absolute);
  if (result.code !== 0) throw new UsageError(`unreadable media ${name}${stderrTail(result)}`);
  let parsed;
  try {
    parsed = JSON.parse(result.stdout.toString('utf8'));
  } catch {
    throw new UsageError(`unreadable media ${name}: ffprobe returned no stream information`);
  }
  const formatName =
    typeof parsed?.format?.format_name === 'string' ? parsed.format.format_name : '';
  const allowed = SOURCE_FORMATS.split(',');
  if (!formatName.split(',').some((format) => allowed.includes(format))) {
    throw new UsageError(
      `${name} is a ${formatName || 'unknown'} file, not an allowed video container`,
    );
  }
  const streams = Array.isArray(parsed?.streams) ? parsed.streams : [];
  // The picture stream, never an attached cover image; every command maps this index.
  const video = streams.find(
    (stream) => stream.codec_type === 'video' && stream.disposition?.attached_pic !== 1,
  );
  const audio = streams.filter((stream) => stream.codec_type === 'audio');
  if (video === undefined) throw new UsageError(`no video stream in ${name}`);
  const width = video.width;
  const height = video.height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new UsageError(`no usable video stream in ${name}`);
  }
  const durations = [Number(parsed?.format?.duration), Number(video.duration)].filter(
    (value) => Number.isFinite(value) && value > 0,
  );
  const startTime = Number(parsed?.format?.start_time);
  return {
    name,
    formatName,
    videoStream: Number.isInteger(video.index) ? video.index : 0,
    width,
    height,
    overPixelCap: width * height > MAX_FRAME_PIXELS,
    // The video stream can be shorter than the container (longer audio, padding).
    duration: durations.length === 0 ? null : Math.min(...durations),
    startTime: Number.isFinite(startTime) ? startTime : 0,
    pixelFormat: typeof video.pix_fmt === 'string' ? video.pix_fmt : null,
    colour: {
      transfer: video.color_transfer ?? null,
      primaries: video.color_primaries ?? null,
      matrix: video.color_space ?? null,
      range: video.color_range ?? null,
    },
    colourRefusal: colourRefusal(video),
    // Sound is only detected, never listened to.
    audio: { streams: audio.length, silent: audio.length === 0, soundAssessed: false },
  };
}

/** Scene cuts on a downscaled copy; a timeout or overflow makes them unavailable, not fatal. */
async function sceneCuts(deps, absolute, info) {
  const result = await deps.run(
    'ffmpeg',
    [
      '-v',
      'error',
      '-nostdin',
      ...SOURCE_INPUT,
      '-i',
      `file:${absolute}`,
      '-map',
      `0:${info.videoStream}`,
      '-an',
      '-vf',
      `scale=320:-2,select='gt(scene,${SCENE_THRESHOLD})',metadata=mode=print:file=-`,
      '-f',
      'null',
      '-',
    ],
    { maxBytes: SCENE_CAP_BYTES, timeoutMs: LONG_TIMEOUT_MS },
  );
  if (result.code !== 0) {
    return { available: false, cuts: [], note: `scene detection unavailable${stderrTail(result)}` };
  }
  const cuts = [];
  let time = null;
  for (const line of result.stdout.toString('utf8').split('\n')) {
    const frame = /pts_time:(-?[0-9.]+)/.exec(line);
    if (frame !== null) time = Number(frame[1]) - info.startTime;
    const score = /lavfi\.scene_score=([0-9.]+)/.exec(line);
    if (score !== null && time !== null) cuts.push({ time, score: Number(score[1]) });
  }
  return { available: true, cuts, note: null };
}

async function hasDrawtext(deps) {
  const result = await deps.run('ffmpeg', ['-hide_banner', '-filters'], { maxBytes: 1024 * 1024 });
  return result.code === 0 && / drawtext /.test(result.stdout.toString('utf8'));
}

async function extractFrame(deps, absolute, info, seconds, path, filter) {
  const result = await deps.run(
    'ffmpeg',
    [
      '-v',
      'error',
      '-nostdin',
      '-n',
      ...SOURCE_INPUT,
      '-ss',
      seconds.toFixed(3),
      '-i',
      `file:${absolute}`,
      '-map',
      `0:${info.videoStream}`,
      '-frames:v',
      '1',
      '-an',
      '-vf',
      filter,
      path,
    ],
    { maxBytes: FRAME_CAP_BYTES },
  );
  // ffmpeg exits 0 with no file when the time is past the video; the file must exist.
  let written;
  try {
    written = (await deps.fs.lstat(path)).isFile();
  } catch {
    written = false;
  }
  if (result.code !== 0 || !written) {
    throw new UsageError(
      `no frame at ${formatTimestamp(seconds)} in ${info.name}${stderrTail(result)}`,
    );
  }
}

/** The last keyframe at or before `seconds` (relative to the clip start), or `null`. */
async function keyframeAtOrBefore(deps, absolute, info, seconds) {
  const result = await deps.run(
    'ffprobe',
    [
      '-v',
      'error',
      ...SOURCE_INPUT,
      '-select_streams',
      String(info.videoStream),
      '-skip_frame',
      'nokey',
      '-read_intervals',
      `%${(info.startTime + seconds + 0.001).toFixed(3)}`,
      '-show_entries',
      'frame=pts_time',
      '-of',
      'csv=p=0',
      `file:${absolute}`,
    ],
    { maxBytes: PROBE_CAP_BYTES, timeoutMs: LONG_TIMEOUT_MS },
  );
  if (result.code !== 0) return null;
  const times = result.stdout
    .toString('utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => Number(line) - info.startTime)
    .filter((time) => Number.isFinite(time) && time <= seconds + 1e-6);
  return times.length === 0 ? null : Math.max(...times);
}

async function runFrames(options, deps, source, info, sha256) {
  if (info.colourRefusal !== null) {
    throw new UsageError(`${info.name} cannot be read as sRGB: ${info.colourRefusal}`);
  }
  if (info.overPixelCap) {
    throw new UsageError(
      `${info.name} is ${info.width}x${info.height}, over the ${MAX_FRAME_PIXELS} pixel cap`,
    );
  }
  if (info.duration === null) throw new UsageError(`${info.name} has no duration to sample`);
  if (options.stamp && !(await hasDrawtext(deps))) {
    throw new MissingToolError(`this ffmpeg has no drawtext filter for --stamp; ${SETUP_POINTER}`);
  }
  const scenes = await sceneCuts(deps, source, info);
  const directory = await freshDirectory(
    deps,
    options.checkedOut,
    `${basename(source, extname(source))}-frames`,
  );
  try {
    const filter = srgbFilter(info.colour, info.height);
    const times = sampleTimes(info.duration, options.count);
    const frames = [];
    for (const [index, seconds] of times.entries()) {
      const number = String(index + 1).padStart(2, '0');
      const file = `frame-${number}.png`;
      await extractFrame(deps, source, info, seconds, join(directory, file), filter);
      const previous = index === 0 ? 0 : times[index - 1];
      const frame = {
        file,
        seconds: Number(seconds.toFixed(3)),
        timestamp: formatTimestamp(seconds),
        sceneCutBefore: scenes.available
          ? scenes.cuts.some((cut) => cut.time > previous && cut.time <= seconds)
          : null,
      };
      if (options.stamp) {
        const stamped = `frame-${number}-stamped.png`;
        await extractFrame(
          deps,
          source,
          info,
          seconds,
          join(directory, stamped),
          `${filter},${stampFilter(seconds, options.letter)}`,
        );
        frame.stamped = stamped;
      }
      frames.push(frame);
    }
    const manifest = {
      tool: 'playtest:media',
      operation: 'frames',
      source: {
        path: source,
        sha256,
        format: info.formatName,
        width: info.width,
        height: info.height,
        duration: info.duration,
        colour: info.colour,
      },
      audio: info.audio,
      sampling: { requested: options.count, sampled: frames.length, cap: MAX_SAMPLED_FRAMES },
      sceneThreshold: SCENE_THRESHOLD,
      sceneDetection: scenes.available ? 'available' : scenes.note,
      sceneCuts: scenes.cuts.map((cut) => ({ ...cut, timestamp: formatTimestamp(cut.time) })),
      frames,
      output:
        'full-range RGB PNG converted from the source matrix; primaries and transfer are sRGB-compatible by the colour gate, not converted; stamped copies are for viewing, not analysis',
    };
    await writeAtomic(
      deps.fs,
      join(directory, 'manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`,
      deps.pid,
    );
    return directory;
  } catch (error) {
    await deps.fs.rm(directory, { recursive: true, force: true });
    throw error;
  }
}

function excerptExtension(formatName) {
  const formats = formatName.split(',');
  return EXCERPT_EXTENSIONS.find(([format]) => formats.includes(format))?.[1] ?? '.mkv';
}

async function runExcerpt(options, deps, source, info, sha256) {
  if (info.duration !== null && options.start >= info.duration) {
    throw new UsageError(
      `--start ${options.start} is past the end of ${info.name} (${info.duration} s)`,
    );
  }
  const requested = Math.min(options.duration, MAX_EXCERPT_SECONDS);
  if (requested <= 0) throw new UsageError('--duration must be above 0');
  const directory = await freshDirectory(
    deps,
    options.checkedOut,
    `${basename(source, extname(source))}-excerpt`,
  );
  try {
    const target = join(directory, `excerpt${excerptExtension(info.formatName)}`);
    const result = await deps.run(
      'ffmpeg',
      [
        '-v',
        'error',
        '-nostdin',
        '-n',
        ...SOURCE_INPUT,
        '-ss',
        options.start.toFixed(3),
        '-i',
        `file:${source}`,
        '-map',
        `0:${info.videoStream}`,
        '-map',
        '0:a?',
        '-t',
        requested.toFixed(3),
        '-c',
        'copy',
        '-avoid_negative_ts',
        'make_zero',
        '-fs',
        String(MAX_EXCERPT_BYTES),
        target,
      ],
      { maxBytes: FRAME_CAP_BYTES, timeoutMs: LONG_TIMEOUT_MS },
    );
    if (result.code !== 0) {
      throw new UsageError(`could not cut an excerpt from ${info.name}${stderrTail(result)}`);
    }
    const actualStart = await keyframeAtOrBefore(deps, source, info, options.start);
    const cut = await probe(deps, target);
    const manifest = {
      tool: 'playtest:media',
      operation: 'excerpt',
      source: { path: source, sha256, format: info.formatName, duration: info.duration },
      audio: info.audio,
      requested: {
        start: options.start,
        duration: options.duration,
        cappedDuration: requested,
        cap: MAX_EXCERPT_SECONDS,
      },
      actual: {
        start: actualStart,
        startTimestamp: actualStart === null ? null : formatTimestamp(actualStart),
        duration: cut.duration,
        note:
          actualStart === null
            ? 'the keyframe before the requested start could not be read'
            : 'a stream copy starts at the keyframe at or before the requested start',
      },
      file: basename(target),
    };
    await writeAtomic(
      deps.fs,
      join(directory, 'manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`,
      deps.pid,
    );
    return directory;
  } catch (error) {
    await deps.fs.rm(directory, { recursive: true, force: true });
    throw error;
  }
}

/** Runs the command; returns the exit code. */
export async function runMedia(argv, deps = defaultDeps()) {
  try {
    const options = parseArgs(argv);
    const { absolute: source } = await checkSource(options.source, deps);
    options.checkedOut = await checkOutput(deps, options.out, source);
    const info = await probe(deps, source);
    if (options.operation === 'probe') {
      deps.out(
        `${JSON.stringify({ tool: 'playtest:media', operation: 'probe', source, ...info }, null, 2)}\n`,
      );
      return 0;
    }
    const sha256 = await deps.hashFile(source);
    const directory =
      options.operation === 'frames'
        ? await runFrames(options, deps, source, info, sha256)
        : await runExcerpt(options, deps, source, info, sha256);
    deps.out(`${directory}\n`);
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      deps.err(`playtest:media: ${error.message}\n`);
      return 2;
    }
    if (error instanceof MissingToolError) {
      deps.err(`playtest:media: ${error.message}\n`);
      return 3;
    }
    deps.err(`playtest:media: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runMedia(process.argv.slice(2));
}
