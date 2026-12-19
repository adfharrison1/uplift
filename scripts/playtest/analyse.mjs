/**
 * `npm run playtest:analyse -- <image> [--input <json>] [--out <report.json>]`
 *
 * Reads an image once, hashes those bytes, then probes and decodes the same bytes through stdin
 * with ffprobe and ffmpeg (`-f image2pipe`, pipe protocol only, no shell, no autorotation), and
 * writes a descriptive analysis report (see `analysis-core.mjs`) under `.playtest/`. Exit codes:
 * `0` written, `2` malformed or refused input, `3` a required tool is missing, `1` anything else.
 * Exit `2` and `3` write no report.
 */
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, lstat, mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { pathToFileURL } from 'node:url';
import { playtestTool } from './browser.mjs';
import {
  AnalysisInputSchema,
  MAX_FRAME_PIXELS,
  analyseFrame,
  outsideRectangles,
} from './analysis-core.mjs';

export const SETUP_POINTER = 'see README.md#agent-playtesting-tools';
export const MAX_IMAGE_BYTES = 256 * 1024 * 1024;
export const MAX_INPUT_JSON_BYTES = 1024 * 1024;
export const TOOL_TIMEOUT_MS = 60_000;
const STDERR_CAP_BYTES = 64 * 1024;
const PROBE_CAP_BYTES = 256 * 1024;
// Tags the tools can read as sRGB without a gamut or transfer conversion. Anything else (HDR
// transfers, BT.2020, Display P3 and other wide gamuts) is refused rather than mislabelled.
const SRGB_COMPATIBLE_PRIMARIES = new Set(['bt709', 'smpte170m', 'bt470bg', 'bt470m', 'unknown']);
const SRGB_COMPATIBLE_TRANSFERS = new Set([
  'bt709',
  'iec61966-2-1',
  'smpte170m',
  'bt470bg',
  'bt470m',
  'gamma22',
  'gamma28',
  'unknown',
]);

/** Why a stream cannot be read as sRGB, or `null` when its colour tags allow it. */
export function colourRefusal(stream) {
  const transfer = stream?.color_transfer;
  const primaries = stream?.color_primaries;
  if (typeof transfer === 'string' && !SRGB_COMPATIBLE_TRANSFERS.has(transfer)) {
    return `transfer ${transfer} (HDR or non-sRGB)`;
  }
  if (typeof primaries === 'string' && !SRGB_COMPATIBLE_PRIMARIES.has(primaries)) {
    return `primaries ${primaries} (wide gamut)`;
  }
  return null;
}

const outside = (from, to) => {
  const path = relative(from, to);
  return path.startsWith('..') || isAbsolute(path);
};

/**
 * Creates `directory` (recursively) only after proving it stays inside `<cwd>/.playtest`: the
 * root may not be a symbolic link, and the deepest existing ancestor must resolve inside the
 * root, so a link inside `.playtest` can never make this create anything outside it.
 */
export async function makeDirectoryInside(fs, cwd, directory, message) {
  const root = join(cwd, '.playtest');
  if (outside(root, directory)) throw new UsageError(message);
  try {
    if ((await fs.lstat(root)).isSymbolicLink())
      throw new UsageError(`.playtest is a symbolic link`);
  } catch (error) {
    if (error instanceof UsageError) throw error;
    await fs.mkdir(root, { recursive: false });
  }
  const realRoot = await fs.realpath(root);
  let ancestor = directory;
  for (;;) {
    try {
      await fs.lstat(ancestor);
      break;
    } catch {
      ancestor = dirname(ancestor);
    }
  }
  if (outside(realRoot, await fs.realpath(ancestor))) throw new UsageError(message);
  await fs.mkdir(directory, { recursive: true });
}
const ALPHA_FORMATS = /^(rgba|bgra|argb|abgr|ya|yuva|gbrap|pal8)/;

export class UsageError extends Error {}
export class MissingToolError extends Error {}

/**
 * Runs a tool without a shell, writing `input` to its stdin and collecting at most `maxBytes`
 * of stdout. Kills it after `timeoutMs`. Rejects with a `MissingToolError` when absent.
 */
export async function runTool(command, args, { maxBytes, input, timeoutMs = TOOL_TIMEOUT_MS }) {
  const requested = command;
  if (process.platform === 'darwin' && (command === 'ffmpeg' || command === 'ffprobe')) {
    try {
      command = await playtestTool({ platform: process.platform, fs: { access } }, command);
    } catch {
      throw new MissingToolError(`${requested} is unavailable; ${SETUP_POINTER}`);
    }
  }
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks = [];
    let size = 0;
    let stderr = '';
    let overflow = false;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        overflow = true;
        child.kill('SIGKILL');
        return;
      }
      chunks.push(chunk);
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < STDERR_CAP_BYTES) stderr += chunk.toString('utf8');
    });
    // A tool that exits before reading all of stdin closes the pipe; that is not our failure.
    child.stdin.on('error', () => undefined);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(
        error.code === 'ENOENT'
          ? new MissingToolError(`${command} is not installed; ${SETUP_POINTER}`)
          : error,
      );
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolvePromise({
        code: overflow || timedOut ? null : code,
        overflow,
        timedOut,
        stdout: Buffer.concat(chunks),
        stderr: stderr.slice(0, STDERR_CAP_BYTES),
      });
    });
    child.stdin.end(input ?? Buffer.alloc(0));
  });
}

/**
 * Shared input rules for media tools: an existing regular file (symbolic links refused), never
 * a flag or a URL, within a byte cap.
 */
export async function checkInputPath(path, cwd, fs, maxBytes) {
  if (typeof path !== 'string' || path.length === 0)
    throw new UsageError('an input path is required');
  if (path.startsWith('-'))
    throw new UsageError(`refusing an input that looks like a flag: ${path}`);
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(path) && !isAbsolute(path)) {
    throw new UsageError(`refusing a URL or protocol input: ${path}`);
  }
  const absolute = resolve(cwd, path);
  let stats;
  try {
    stats = await fs.lstat(absolute);
  } catch {
    throw new UsageError(`no such file: ${path}`);
  }
  if (!stats.isFile()) throw new UsageError(`not a regular file: ${path}`);
  if (stats.size > maxBytes) {
    throw new UsageError(`${path} is ${stats.size} bytes, over the ${maxBytes} byte cap`);
  }
  return { absolute, stats };
}

/**
 * Reports go only to a `.json` file under `<cwd>/.playtest/`, and never onto the image or the
 * input JSON (compared by device and inode, so case-insensitive and linked paths are caught).
 */
async function checkOutputPath(out, cwd, fs, protectedFiles) {
  if (extname(out).toLowerCase() !== '.json')
    throw new UsageError(`a report must be a .json file: ${out}`);
  await makeDirectoryInside(
    fs,
    cwd,
    dirname(out),
    `a report must be written under .playtest/: ${out}`,
  );
  let existing;
  try {
    existing = await fs.lstat(out);
  } catch {
    return;
  }
  if (!existing.isFile()) throw new UsageError(`refusing to replace a non-file: ${out}`);
  for (const stats of protectedFiles) {
    if (stats.dev === existing.dev && stats.ino === existing.ino) {
      throw new UsageError(`refusing to overwrite an input with the report: ${out}`);
    }
  }
}

function parseArgs(argv) {
  const options = { image: undefined, input: undefined, out: undefined };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--input' || arg === '--out') {
      const value = argv[index + 1];
      if (value === undefined) throw new UsageError(`${arg} needs a value`);
      options[arg.slice(2)] = value;
      index += 1;
    } else if (arg.startsWith('--')) {
      throw new UsageError(`unknown option ${arg}`);
    } else if (options.image === undefined) {
      options.image = arg;
    } else {
      throw new UsageError(`unexpected argument ${arg}`);
    }
  }
  return options;
}

export function defaultDeps() {
  return {
    run: runTool,
    fs: { lstat, mkdir, readFile, realpath, rename, rm, writeFile },
    cwd: process.cwd(),
    pid: process.pid,
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
  };
}

/** Writes through a temporary sibling and a rename, removing the temporary file on failure. */
export async function writeAtomic(fs, path, text, pid) {
  await fs.mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${pid}`;
  try {
    await fs.writeFile(temporary, text, { flag: 'wx' });
    await fs.rename(temporary, path);
  } catch (error) {
    await fs.rm(temporary, { force: true });
    throw error;
  }
}

function stderrTail(result) {
  const tail = result.stderr.trim().split('\n').slice(-2).join(' ').slice(0, 300);
  return tail.length === 0 ? '' : ` (${tail})`;
}

export async function probe(deps, name, bytes) {
  const result = await deps.run(
    'ffprobe',
    [
      '-v',
      'error',
      '-protocol_whitelist',
      'pipe',
      '-f',
      'image2pipe',
      '-show_entries',
      'stream=width,height,pix_fmt,color_transfer,color_primaries',
      '-of',
      'json',
      '-i',
      'pipe:0',
    ],
    { maxBytes: PROBE_CAP_BYTES, input: bytes },
  );
  if (result.code !== 0) throw new UsageError(`undecodable image ${name}${stderrTail(result)}`);
  let parsed;
  try {
    parsed = JSON.parse(result.stdout.toString('utf8'));
  } catch {
    throw new UsageError(`undecodable image ${name}: ffprobe returned no stream information`);
  }
  const stream = parsed?.streams?.[0];
  const width = stream?.width;
  const height = stream?.height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new UsageError(`undecodable image ${name}: no image stream`);
  }
  if (width * height > MAX_FRAME_PIXELS) {
    throw new UsageError(`${name} is ${width}x${height}, over the ${MAX_FRAME_PIXELS} pixel cap`);
  }
  const refusal = colourRefusal(stream);
  if (refusal !== null) {
    throw new UsageError(`${name} cannot be read as sRGB: ${refusal}; export an sRGB frame`);
  }
  const pixelFormat = typeof stream.pix_fmt === 'string' ? stream.pix_fmt : null;
  return { width, height, pixelFormat };
}

export async function decode(deps, name, bytes, width, height, { requireOpaque = false } = {}) {
  const expected = width * height * (requireOpaque ? 4 : 3);
  const result = await deps.run(
    'ffmpeg',
    [
      '-v',
      'error',
      '-nostdin',
      '-protocol_whitelist',
      'pipe',
      '-noautorotate',
      '-f',
      'image2pipe',
      '-i',
      'pipe:0',
      '-frames:v',
      '1',
      '-f',
      'rawvideo',
      '-pix_fmt',
      requireOpaque ? 'rgba' : 'rgb24',
      'pipe:1',
    ],
    { maxBytes: expected, input: bytes },
  );
  if (result.code !== 0 || result.stdout.length !== expected) {
    throw new UsageError(
      `undecodable image ${name}: no single ${width}x${height} frame${stderrTail(result)}`,
    );
  }
  const raw = new Uint8Array(result.stdout.buffer, result.stdout.byteOffset, result.stdout.length);
  if (!requireOpaque) return raw;
  const rgb = new Uint8Array(width * height * 3);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const start = pixel * 4;
    if (raw[start + 3] !== 255)
      throw new UsageError(`${name}: capture contains transparent pixels`);
    rgb[pixel * 3] = raw[start];
    rgb[pixel * 3 + 1] = raw[start + 1];
    rgb[pixel * 3 + 2] = raw[start + 2];
  }
  return rgb;
}

/** Runs the command; returns the exit code. */
export async function runAnalyse(argv, deps = defaultDeps()) {
  try {
    const options = parseArgs(argv);
    const image = await checkInputPath(options.image, deps.cwd, deps.fs, MAX_IMAGE_BYTES);
    const protectedFiles = [image.stats];
    let input = {};
    if (options.input !== undefined) {
      const inputFile = await checkInputPath(
        options.input,
        deps.cwd,
        deps.fs,
        MAX_INPUT_JSON_BYTES,
      );
      protectedFiles.push(inputFile.stats);
      let raw;
      try {
        raw = JSON.parse(await deps.fs.readFile(inputFile.absolute, 'utf8'));
      } catch {
        throw new UsageError(`input is not JSON: ${options.input}`);
      }
      const parsed = AnalysisInputSchema.safeParse(raw);
      if (!parsed.success)
        throw new UsageError(`invalid input ${options.input}: ${parsed.error.message}`);
      input = parsed.data;
    }
    // One read: the hashed bytes are exactly the bytes probed and decoded.
    const bytes = await deps.fs.readFile(image.absolute);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const name = basename(image.absolute);
    const out =
      options.out === undefined
        ? join(
            deps.cwd,
            '.playtest',
            'analysis',
            `${basename(image.absolute, extname(image.absolute))}-${sha256.slice(0, 8)}.json`,
          )
        : resolve(deps.cwd, options.out);
    await checkOutputPath(out, deps.cwd, deps.fs, protectedFiles);

    const { width, height, pixelFormat } = await probe(deps, name, bytes);
    const outside = outsideRectangles(input, width, height);
    if (outside.length > 0) {
      throw new UsageError(
        `rectangles outside the ${width}x${height} frame of ${name}: ${outside.join(', ')}`,
      );
    }
    const data = await decode(deps, name, bytes, width, height);
    const analysis = analyseFrame({ width, height, data }, input);
    if (analysis.pixels === 0)
      throw new UsageError(`ignore regions cover the whole frame of ${name}`);
    const notes = [
      'colour profiles are not applied; pixels are read as sRGB',
      'orientation metadata is ignored; pixels are read as stored',
      ...(pixelFormat !== null && ALPHA_FORMATS.test(pixelFormat)
        ? [`the ${pixelFormat} source has alpha or a palette; alpha is dropped without compositing`]
        : []),
    ];
    const report = {
      tool: 'playtest:analyse',
      reportVersion: 1,
      source: { path: image.absolute, sha256, width, height, pixelFormat, notes },
      input,
      analysis,
    };
    await writeAtomic(deps.fs, out, `${JSON.stringify(report, null, 2)}\n`, deps.pid);
    deps.out(`${out}\n`);
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      deps.err(`playtest:analyse: ${error.message}\n`);
      return 2;
    }
    if (error instanceof MissingToolError) {
      deps.err(`playtest:analyse: ${error.message}\n`);
      return 3;
    }
    deps.err(`playtest:analyse: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runAnalyse(process.argv.slice(2));
}
