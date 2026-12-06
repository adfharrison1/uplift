import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { z } from 'zod';
import { afterEach, describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const CAPTURE_BYTES = 600_000;
const LIBRARY_BYTES = 25_000_000;
const text = z.string().refine((value) => value.trim().length > 0, 'must not be blank');
const finite = z.number().finite();
const vector = z.tuple([finite, finite, finite]);
const size = z.object({ width: finite.positive().int(), height: finite.positive().int() });
const letter = z.enum(['A', 'B', 'C', 'D']);
const identifier = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const readings = z
  .object({
    descriptive: z.literal(true),
    lightness: z
      .object({
        median: finite.min(0).max(1),
        p10: finite.min(0).max(1),
        p90: finite.min(0).max(1),
      })
      .passthrough(),
  })
  .passthrough();
const variant = z.object({
  id: identifier,
  letter,
  description: text,
  variables: z.array(text).min(1),
  params: z.record(z.string(), z.unknown()),
  patch: text,
  capture: text,
  crops: z.array(text),
  readings,
});
const entry = z.object({
  id: identifier,
  date: z.iso.date(),
  scope: text,
  status: z.enum(['current', 'superseded']),
  supersedes: identifier.nullable(),
  preference_kind: z.enum(['preference_among_options', 'stated_requirement']),
  round_kind: z.enum(['bundle', 'single_variable']),
  scenario: z.object({
    pack: text,
    stage: text,
    pose: z.object({
      position: vector,
      yawRadians: finite,
      cameraPosition: vector,
      cameraTarget: vector,
      fovDegrees: finite.positive(),
    }),
  }),
  build_commit: z.string().regex(/^[0-9a-f]{40}$/),
  capture_params: z.object({
    viewport: size,
    device_scale_factor: finite.positive(),
    renderer_pixel_ratio: finite.positive(),
    antialias: z.boolean(),
    gpu: text.nullable(),
  }),
  shuffle: z.object({
    seed: z.number().int().min(0).max(0xffffffff),
    order: z.array(identifier).min(2).max(4),
  }),
  variants: z.array(variant).min(2).max(4),
  owner_pick: letter,
  owner_words: text,
});
const librarySchema = z.object({ entries: z.array(entry) }).strict();

/** Scan ordinary files once; never follow a link out of the library or admit unbudgeted files. */
function treeIssues(directory: string): string[] {
  let total = 0;
  const issues: string[] = [];
  function walk(path: string): void {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) {
      issues.push(`${path}: symbolic links are not library assets`);
      return;
    }
    if (stat.isDirectory()) for (const child of readdirSync(path)) walk(join(path, child));
    else if (stat.isFile()) total += stat.size;
    else issues.push(`${path}: not an ordinary library file`);
  }
  walk(directory);
  if (total > LIBRARY_BYTES)
    issues.push(`design/look/: ${total} bytes exceeds ${LIBRARY_BYTES} byte library cap`);
  return issues;
}

function assetIssues(repo: string, id: string, path: string, kind: 'capture' | 'patch'): string[] {
  const label = `${id}: ${path}`;
  const folder = `design/look/${kind === 'capture' ? 'captures' : 'variants'}/${id}/`;
  if (
    isAbsolute(path) ||
    path.includes('\\') ||
    path.split('/').includes('..') ||
    !path.startsWith(folder)
  )
    return [`${label}: must stay under ${folder}`];
  try {
    let cursor = repo;
    for (const part of path.split('/')) {
      cursor = join(cursor, part);
      if (lstatSync(cursor).isSymbolicLink()) return [`${label}: symbolic link refused`];
    }
    const absolute = resolve(repo, path);
    const confined = relative(realpathSync(join(repo, 'design/look')), realpathSync(absolute));
    if (isAbsolute(confined) || confined.startsWith('..')) return [`${label}: outside library`];
    const stat = lstatSync(absolute);
    if (!stat.isFile()) return [`${label}: not a regular file`];
    if (kind === 'patch') return extname(path) === '.patch' ? [] : [`${label}: expected .patch`];
    if (stat.size > CAPTURE_BYTES)
      return [`${label}: ${stat.size} bytes exceeds ${CAPTURE_BYTES} byte capture cap`];
    const bytes = readFileSync(absolute);
    const extension = extname(path).toLowerCase();
    const valid =
      extension === '.png'
        ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : ['.jpg', '.jpeg'].includes(extension)
          ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
          : extension === '.webp' &&
            bytes.subarray(0, 4).toString() === 'RIFF' &&
            bytes.subarray(8, 12).toString() === 'WEBP';
    return valid ? [] : [`${label}: expected PNG, JPEG or WebP capture signature`];
  } catch {
    return [`${label}: missing or unreadable ${kind}`];
  }
}

function libraryIssues(repo: string): string[] {
  const directory = join(repo, 'design/look');
  let issues: string[];
  let raw: unknown;
  try {
    if (lstatSync(join(repo, 'design')).isSymbolicLink() || lstatSync(directory).isSymbolicLink())
      return ['design/look/: symbolic link refused'];
    issues = treeIssues(directory);
    // Refuse a linked root/index before reading anything outside the intended tree.
    if (
      lstatSync(directory).isSymbolicLink() ||
      lstatSync(join(directory, 'entries.yaml')).isSymbolicLink()
    )
      return [...issues, 'design/look/entries.yaml: symbolic link refused'];
    if (lstatSync(join(directory, 'entries.yaml')).size > LIBRARY_BYTES)
      return [...issues, 'design/look/entries.yaml: index exceeds library cap'];
    raw = parse(readFileSync(join(directory, 'entries.yaml'), 'utf8')) as unknown;
  } catch {
    return ['design/look/entries.yaml: missing, unreadable or invalid YAML'];
  }
  const parsed = librarySchema.safeParse(raw);
  if (!parsed.success)
    return [
      ...issues,
      ...parsed.error.issues.map((issue) => {
        const index = issue.path[1];
        const rawEntries =
          typeof raw === 'object' && raw !== null && 'entries' in raw ? raw.entries : undefined;
        const item: unknown =
          Array.isArray(rawEntries) && typeof index === 'number' ? rawEntries[index] : undefined;
        const id =
          typeof item === 'object' && item !== null && 'id' in item ? String(item.id) : 'library';
        return `${id}: ${issue.path.join('.')} ${issue.message}`;
      }),
    ];
  const entries = parsed.data.entries;
  const byId = new Map(entries.map((item) => [item.id, item]));
  if (byId.size !== entries.length) return [...issues, 'library: duplicate entry id'];
  const successors = new Set(
    entries.flatMap((item) => (item.supersedes === null ? [] : [item.supersedes])),
  );
  const checkedChains = new Set<string>();
  const assetCache = new Map<string, string[]>();
  const checkAsset = (id: string, path: string, kind: 'capture' | 'patch'): string[] => {
    const key = `${id}/${kind}/${path}`;
    const cached = assetCache.get(key);
    if (cached !== undefined) return cached;
    const result = assetIssues(repo, id, path, kind);
    assetCache.set(key, result);
    return result;
  };
  for (const item of entries) {
    const ids = new Set(item.variants.map((v) => v.id));
    const letters = new Set(item.variants.map((v) => v.letter));
    if (ids.size !== item.variants.length || letters.size !== item.variants.length)
      issues.push(`${item.id}: duplicate variant id or letter`);
    if (!letters.has(item.owner_pick))
      issues.push(`${item.id}: owner_pick is not a variant letter`);
    if (
      item.shuffle.order.length !== item.variants.length ||
      new Set(item.shuffle.order).size !== ids.size ||
      item.shuffle.order.some(
        (id, index) =>
          !item.variants.some((v) => v.id === id && v.letter === String.fromCharCode(65 + index)),
      )
    )
      issues.push(`${item.id}: shuffle order does not map variant ids to letters`);
    if (
      item.round_kind === 'single_variable' &&
      (item.variants.some((v) => v.variables.length !== 1) ||
        new Set(item.variants.map((v) => v.variables[0])).size !== 1)
    )
      issues.push(`${item.id}: single-variable round must name one shared variable`);
    if (item.supersedes !== null) {
      const previous = byId.get(item.supersedes);
      if (!previous || previous.status !== 'superseded')
        issues.push(`${item.id}: supersedes must name an existing superseded entry`);
      const seen = new Set([item.id]);
      let next: string | null = item.supersedes;
      while (next !== null && !checkedChains.has(next)) {
        if (seen.has(next)) {
          issues.push(`${item.id}: supersession cycle`);
          break;
        }
        seen.add(next);
        next = byId.get(next)?.supersedes ?? null;
      }
      for (const id of seen) checkedChains.add(id);
    }
    if (item.status === 'superseded' && !successors.has(item.id))
      issues.push(
        `${item.id}: superseded status requires a successor recording the owner instruction`,
      );
    for (const v of item.variants) {
      issues.push(
        ...checkAsset(item.id, v.capture, 'capture'),
        ...checkAsset(item.id, v.patch, 'patch'),
      );
      for (const path of v.crops) issues.push(...checkAsset(item.id, path, 'capture'));
    }
  }
  return issues;
}

const temporary: string[] = [];
afterEach(() => {
  for (const path of temporary.splice(0)) rmSync(path, { recursive: true, force: true });
});
function fixture() {
  const repo = mkdtempSync(join(tmpdir(), 'uplift-look-'));
  temporary.push(repo);
  const capture = 'design/look/captures/look-001/A.png';
  const patch = 'design/look/variants/look-001/A.patch';
  mkdirSync(join(repo, 'design/look/captures/look-001'), { recursive: true });
  mkdirSync(join(repo, 'design/look/variants/look-001'), { recursive: true });
  // Synthetic 1×1 PNG, generated fixture pixels; no owner/reference image enters Git.
  writeFileSync(
    join(repo, capture),
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=',
      'base64',
    ),
  );
  writeFileSync(join(repo, patch), '');
  const record = {
    id: 'look-001',
    date: '2026-12-06',
    scope: 'lighting',
    status: 'current',
    supersedes: null,
    preference_kind: 'preference_among_options',
    round_kind: 'single_variable',
    scenario: {
      pack: 'synthetic-pack',
      stage: 'synthetic-stage',
      pose: {
        position: [0, 0, 0],
        yawRadians: 0,
        cameraPosition: [0, 6, 9],
        cameraTarget: [0, 0, 0],
        fovDegrees: 42,
      },
    },
    build_commit: 'a'.repeat(40),
    capture_params: {
      viewport: { width: 100, height: 100 },
      device_scale_factor: 2,
      renderer_pixel_ratio: 1,
      antialias: false,
      gpu: null,
    },
    shuffle: { seed: 7, order: ['first', 'second'] },
    variants: ['first', 'second'].map((id, index) => ({
      id,
      letter: index === 0 ? 'A' : 'B',
      description: `Option ${id}`,
      variables: ['key intensity'],
      params: { intensity: index + 1 },
      patch,
      capture,
      crops: [],
      readings: { descriptive: true, lightness: { median: 0.4, p10: 0.2, p90: 0.8 } },
    })),
    owner_pick: 'A',
    owner_words: '  Keep this light.\r\n',
  };
  const save = (data: unknown = { entries: [record] }) =>
    writeFileSync(join(repo, 'design/look/entries.yaml'), stringify(data));
  save();
  return { repo, record, capture, patch, save };
}

describe('owner look library', () => {
  it('validates the repository library and asset budgets', () =>
    expect(libraryIssues(root)).toEqual([]));
  it('accepts a complete fixture entry without changing owner wording', () => {
    const f = fixture();
    expect(libraryIssues(f.repo)).toEqual([]);
    const data = parse(readFileSync(join(f.repo, 'design/look/entries.yaml'), 'utf8')) as unknown;
    expect(librarySchema.parse(data).entries[0]?.owner_words).toBe('  Keep this light.\r\n');
  });
  it.each(['capture', 'patch'] as const)('names the entry and missing %s', (kind) => {
    const f = fixture();
    rmSync(join(f.repo, f[kind]));
    const issues = libraryIssues(f.repo).join('\n');
    expect(issues).toContain('look-001');
    expect(issues).toContain(`missing or unreadable ${kind}`);
  });
  it('rejects an oversized capture and an oversized total including orphan files', () => {
    const f = fixture();
    writeFileSync(join(f.repo, f.capture), Buffer.alloc(CAPTURE_BYTES + 1));
    expect(libraryIssues(f.repo).join()).toContain('600000 byte capture cap');
    writeFileSync(join(f.repo, 'design/look/orphan.bin'), Buffer.alloc(LIBRARY_BYTES));
    expect(libraryIssues(f.repo).join()).toContain('25000000 byte library cap');
  });
  it.each([
    ['owner_words', ''],
    ['owner_words', ' \n '],
    ['status', 'unknown'],
    ['owner_pick', 'none'],
    ['date', '2026-02-30'],
  ])('rejects invalid %s (%s)', (field, value) => {
    const f = fixture();
    f.save({ entries: [{ ...f.record, [field]: value }] });
    expect(libraryIssues(f.repo).join()).toContain(`look-001: entries.0.${field}`);
  });
  it('rejects missing required fields and malformed readings', () => {
    const f = fixture();
    f.save({ entries: [{ id: 'look-001' }] });
    expect(libraryIssues(f.repo).join()).toContain('owner_words');
    f.save({
      entries: [{ ...f.record, variants: f.record.variants.map((v) => ({ ...v, readings: {} })) }],
    });
    expect(libraryIssues(f.repo).join()).toContain('readings');
  });
  it('rejects bad picks, mappings, duplicate ids and unsupported single-variable rounds', () => {
    const f = fixture();
    f.save({ entries: [{ ...f.record, owner_pick: 'D' }] });
    expect(libraryIssues(f.repo).join()).toContain('owner_pick is not a variant');
    f.save({ entries: [{ ...f.record, shuffle: { seed: 7, order: ['second', 'first'] } }] });
    expect(libraryIssues(f.repo).join()).toContain('shuffle order');
    f.save({ entries: [f.record, f.record] });
    expect(libraryIssues(f.repo).join()).toContain('duplicate entry id');
    f.save({
      entries: [
        {
          ...f.record,
          variants: f.record.variants.map((v) => ({ ...v, variables: ['key', 'fog'] })),
        },
      ],
    });
    expect(libraryIssues(f.repo).join()).toContain('single-variable');
  });
  it('rejects missing crops, traversal and unsupported capture formats', () => {
    const f = fixture();
    f.save({
      entries: [
        {
          ...f.record,
          variants: f.record.variants.map((v) => ({
            ...v,
            crops: ['design/look/captures/look-001/missing.png'],
          })),
        },
      ],
    });
    expect(libraryIssues(f.repo).join()).toContain('missing.png');
    f.save({
      entries: [
        {
          ...f.record,
          variants: f.record.variants.map((v) => ({
            ...v,
            patch: 'design/look/../../outside.patch',
          })),
        },
      ],
    });
    expect(libraryIssues(f.repo).join()).toContain('must stay under');
    f.save();
    writeFileSync(join(f.repo, f.capture), 'not an image');
    expect(libraryIssues(f.repo).join()).toContain('capture signature');
  });
  it('accepts a retained supersession chain and rejects a cycle', () => {
    const f = fixture();
    const id = 'look-002';
    const capture = f.capture.replace('look-001', id);
    const patch = f.patch.replace('look-001', id);
    mkdirSync(join(f.repo, `design/look/captures/${id}`), { recursive: true });
    mkdirSync(join(f.repo, `design/look/variants/${id}`), { recursive: true });
    writeFileSync(join(f.repo, capture), readFileSync(join(f.repo, f.capture)));
    writeFileSync(join(f.repo, patch), '');
    const older = { ...f.record, status: 'superseded' };
    const newer = {
      ...f.record,
      id,
      supersedes: f.record.id,
      variants: f.record.variants.map((v) => ({ ...v, capture, patch })),
    };
    f.save({ entries: [older, newer] });
    expect(libraryIssues(f.repo)).toEqual([]);
    f.save({
      entries: [
        { ...older, supersedes: id },
        { ...newer, status: 'superseded' },
      ],
    });
    expect(libraryIssues(f.repo).join()).toContain('supersession cycle');
    f.save({ entries: [{ ...newer, supersedes: 'missing' }] });
    expect(libraryIssues(f.repo).join()).toContain('existing superseded entry');
  });
  it('refuses linked assets, index and library roots without reading the target', () => {
    const f = fixture();
    rmSync(join(f.repo, f.capture));
    symlinkSync(join(f.repo, f.patch), join(f.repo, f.capture));
    expect(libraryIssues(f.repo).join()).toContain('symbolic link');
    rmSync(join(f.repo, 'design/look/entries.yaml'));
    symlinkSync(join(f.repo, f.patch), join(f.repo, 'design/look/entries.yaml'));
    expect(libraryIssues(f.repo).join()).toContain('symbolic link refused');
    rmSync(join(f.repo, 'design/look'), { recursive: true });
    symlinkSync(tmpdir(), join(f.repo, 'design/look'));
    expect(libraryIssues(f.repo)).toEqual(['design/look/: symbolic link refused']);
  });
  it('rejects malformed YAML and an unrecorded supersession', () => {
    const f = fixture();
    writeFileSync(join(f.repo, 'design/look/entries.yaml'), 'entries: [');
    expect(libraryIssues(f.repo).join()).toContain('invalid YAML');
    f.save({ entries: [{ ...f.record, status: 'superseded' }] });
    expect(libraryIssues(f.repo).join()).toContain('requires a successor');
  });
});
