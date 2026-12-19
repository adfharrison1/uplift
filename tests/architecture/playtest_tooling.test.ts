import { execFileSync } from 'node:child_process';
import {
  existsSync,
  globSync,
  lstatSync,
  mkdirSync,
  statSync,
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
import { DEFAULT_ACTION_TABLE } from '../../src/interfaces/composition/inputState.js';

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

const SKILL_HOME = '.agents/skills/uplift-playtest';
const workflow = z.enum(['study', 'play', 'prototype', 'judge']);
const selectedWorkflow = z.enum(['study', 'play', 'prototype', 'judge', 'none']);
const governanceRoutes = {
  'clear-fix': 'edit-and-show',
  'study-only': 'inspect-and-explain',
  'bounded-prototype': 'compare-reversible-variant',
  'retain-and-continue': 'retain-and-iterate',
  'optional-proposal': 'draft-and-wait-for-approval',
  'authorized-commit': 'verify-and-commit-scope',
} as const;
const governanceAction = z.enum(governanceRoutes);
const routingSchema = z
  .object({
    schema_version: z.literal(1),
    cases: z
      .array(
        z
          .object({
            id: identifier,
            prompt: text,
            workflow: selectedWorkflow,
            reason: text,
            action: governanceAction.optional(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
const requiredSurfaces = [
  'presentation',
  'controls',
  'camera',
  'audio',
  'interaction',
  'browser-composition',
  'content-loading-and-identity',
  'saves-and-scenarios',
  'telemetry-and-replay',
  'media-tools',
  'external-skills',
] as const;
const localReference = text.refine(
  (path) =>
    !isAbsolute(path) &&
    !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(path) &&
    !path.includes('\\') &&
    !path.split('/').includes('..'),
  'expected a repository-relative reference',
);
const cliKey = z.string().regex(/^[a-z]$/);
const movementActions = ['forward', 'back', 'left', 'right'] as const;
const matrixSchema = z
  .object({
    schema_version: z.literal(1),
    contract_version: z.number().int().positive(),
    external_skills: z
      .array(
        z
          .object({
            name: identifier,
            source: z.url().refine((value) => value.startsWith('https://')),
            commit: z.string().regex(/^[0-9a-f]{40}$/),
            required: z.boolean(),
            harness_locations: z.array(text).min(1),
          })
          .strict(),
      )
      .min(1),
    surfaces: z
      .array(
        z
          .object({
            id: identifier,
            description: text,
            paths: z.array(localReference).min(1),
            triggers: z.array(text).min(1),
            skill_files: z.array(localReference).min(1),
            checks: z.array(text).min(1),
            canary: text,
            movement_key: cliKey.optional(),
            movement_keys: z
              .object({ forward: cliKey, back: cliKey, left: cliKey, right: cliKey })
              .strict()
              .optional(),
          })
          .strict(),
      )
      .min(1),
    canary: z.object({ command: text, routing_cases: localReference, description: text }).strict(),
  })
  .strict();

function routingIssues(raw: unknown): string[] {
  const result = routingSchema.safeParse(raw);
  if (!result.success)
    return result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  const data = result.data,
    issues: string[] = [];
  if (new Set(data.cases.map((row) => row.id)).size !== data.cases.length)
    issues.push('duplicate routing case id');
  for (const value of [...workflow.options, 'none'] as const)
    if (!data.cases.some((row) => row.workflow === value))
      issues.push(`missing routing evidence for ${value}`);
  for (const [id, action] of Object.entries(governanceRoutes))
    if (data.cases.find((row) => row.id === id)?.action !== action)
      issues.push(`missing or stale governance routing for ${id}`);
  return issues;
}

function matrixIssues(
  raw: unknown,
  contractVersion: number,
  actionTable: Readonly<Record<string, string>>,
): string[] {
  const result = matrixSchema.safeParse(raw);
  if (!result.success)
    return result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  const data = result.data,
    issues: string[] = [];
  if (data.contract_version !== contractVersion)
    issues.push('contract_version does not match observation contract');
  if (new Set(data.surfaces.map((row) => row.id)).size !== data.surfaces.length)
    issues.push('duplicate matrix surface');
  if (new Set(data.external_skills.map((row) => row.name)).size !== data.external_skills.length)
    issues.push('duplicate external skill');
  for (const id of requiredSurfaces)
    if (!data.surfaces.some((row) => row.id === id)) issues.push(`missing matrix surface ${id}`);
  for (const skill of data.external_skills) {
    const locations =
      skill.name === 'playwright-cli'
        ? ['.playtest/tools/playwright-cli', '~/.codex/skills/playwright']
        : ['~/.codex/skills', '~/.agents/skills', '~/.claude/skills'];
    if (JSON.stringify(skill.harness_locations) !== JSON.stringify(locations))
      issues.push(`${skill.name}: stale discovery locations`);
    if (new Set(skill.harness_locations).size !== skill.harness_locations.length)
      issues.push(`${skill.name}: duplicate harness location`);
  }
  const controls = data.surfaces.find((row) => row.id === 'controls');
  const actionOf = (key: string): string | undefined => actionTable[`Key${key.toUpperCase()}`];
  const key = controls?.movement_key;
  if (key === undefined || !movementActions.some((action) => action === actionOf(key)))
    issues.push('controls movement_key must map to real movement');
  const keys = controls?.movement_keys;
  if (keys === undefined) {
    issues.push('controls movement_keys must map every direction');
  } else {
    for (const action of movementActions)
      if (actionOf(keys[action]) !== action)
        issues.push(`controls movement_keys.${action} must press ${action}`);
    if (new Set(Object.values(keys)).size !== movementActions.length)
      issues.push('controls movement_keys must not repeat a key');
    if (key !== undefined && key !== keys.forward)
      issues.push('controls movement_key must equal movement_keys.forward');
  }
  return issues;
}

type Matrix = z.infer<typeof matrixSchema>;

/** A check or canary resolves as an npm script of the repository or a tracked test file. */
function resolvesCheck(repo: string, scripts: ReadonlySet<string>, check: string): boolean {
  if (check.startsWith('npm run ')) return scripts.has(check.split(/\s+/)[2] ?? '');
  const path = join(repo, check);
  return existsSync(path) && lstatSync(path).isFile();
}

/** Full resolution of every matrix file, glob, command and test target against a repository. */
function matrixReferenceIssues(repo: string, data: Matrix): string[] {
  const packageJson = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };
  const scripts = new Set(Object.keys(packageJson.scripts ?? {}));
  const issues: string[] = [];
  const isFile = (path: string) =>
    existsSync(join(repo, path)) && lstatSync(join(repo, path)).isFile();
  for (const surface of data.surfaces) {
    for (const pattern of surface.paths)
      if (globSync(pattern, { cwd: repo }).length === 0)
        issues.push(`${surface.id}: path glob ${pattern} matches no file`);
    for (const file of surface.skill_files)
      if (!isFile(file)) issues.push(`${surface.id}: missing skill file ${file}`);
    for (const check of [...surface.checks, surface.canary])
      if (!resolvesCheck(repo, scripts, check))
        issues.push(`${surface.id}: unresolved check ${check}`);
  }
  if (!resolvesCheck(repo, scripts, data.canary.command))
    issues.push(`canary: unresolved command ${data.canary.command}`);
  if (!isFile(data.canary.routing_cases))
    issues.push(`canary: missing routing cases ${data.canary.routing_cases}`);
  return issues;
}

/** Every dated snapshot under notes/explorations is linked from the parent index. */
function snapshotIndexIssues(repo: string): string[] {
  const home = join(repo, 'notes/explorations');
  const index = readFileSync(join(home, 'README.md'), 'utf8');
  // Snapshots are folders; a stray local file such as .DS_Store is not one.
  return readdirSync(home)
    .filter((name) => lstatSync(join(home, name)).isDirectory())
    .filter((name) => !index.includes(`](${name}/`) && !index.includes(`](${name})`))
    .map((name) => `notes/explorations/${name}: snapshot missing from the parent index`);
}

/** Every workflow document in a skill is reachable from its SKILL.md through relative links. */
function workflowLinkIssues(repo: string, skill: string): string[] {
  const home = join(repo, skill);
  const documents = globSync('**/*.md', { cwd: home }).map((path) => path.split('\\').join('/'));
  const reached = new Set<string>(['SKILL.md']);
  const queue = ['SKILL.md'];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const base = next.includes('/') ? next.slice(0, next.lastIndexOf('/')) : '';
    for (const match of readFileSync(join(home, next), 'utf8').matchAll(/\]\(([^)#\s]+\.md)/g)) {
      const target = relative(home, resolve(home, base, match[1] ?? ''))
        .split('\\')
        .join('/');
      if (documents.includes(target) && !reached.has(target)) {
        reached.add(target);
        queue.push(target);
      }
    }
  }
  return documents
    .filter((path) => !reached.has(path))
    .map((path) => `${skill}/${path}: no navigation link from SKILL.md`);
}

/** Local media stays ignored: no Git-tracked path may sit under a .playtest/ folder. */
function trackedPlaytestIssues(tracked: readonly string[]): string[] {
  return tracked
    .filter((path) => path.split('/').includes('.playtest'))
    .map((path) => `${path}: tracked under the ignored .playtest/ folder`);
}

/** Skill and tool errors point to the root README's agent-playtesting-tools anchor. */
function readmeIssues(readme: string): string[] {
  return /^## Agent playtesting tools\s*$/m.test(readme)
    ? []
    : ['README.md: missing #agent-playtesting-tools section'];
}

const IMPACT_CLASSES = ['not affected', 'compatible', 'modified', 'unverified'] as const;

/**
 * Every active change classifies its agent-workflow impact, with a reason for every class
 * but `unverified`, and an `unverified` change has no completed task.
 */
function proposalImpactIssues(changes: string): string[] {
  const issues: string[] = [];
  for (const id of readdirSync(changes).sort()) {
    const directory = join(changes, id);
    if (id === 'archive' || !statSync(directory).isDirectory()) continue;
    const proposal = join(directory, 'proposal.md');
    const body = existsSync(proposal) ? readFileSync(proposal, 'utf8').replace(/\r\n/g, '\n') : '';
    const line =
      /^## Agent workflow impact[ \t]*\n(?:[ \t]*\n)*([^\n]*)/m.exec(body)?.[1]?.trim() ?? '';
    // A whole class word: `modifiedish` is not `modified`.
    const impact = IMPACT_CLASSES.find((name) => new RegExp(`^${name}(?![\\w-])`, 'i').test(line));
    if (impact === undefined) {
      issues.push(`${id}: proposal has no Agent workflow impact class`);
      continue;
    }
    const reason = line
      .slice(impact.length)
      .replace(/^[:\s—-]+/, '')
      .trim();
    if (impact !== 'unverified' && reason.length === 0)
      issues.push(`${id}: ${impact} impact needs a reason or evidence`);
    const tasks = join(directory, 'tasks.md');
    if (
      impact === 'unverified' &&
      existsSync(tasks) &&
      // A checkbox quoted inside a code fence is not a task.
      /^\s*- \[[xX]\]/m.test(readFileSync(tasks, 'utf8').replace(/^```[\s\S]*?^```/gm, ''))
    )
      issues.push(`${id}: unverified impact with a completed task`);
  }
  return issues;
}

/** Every project skill is canonical in .agents and linked once for Claude; do not accept copied folders. */
function projectSkillLinkIssues(repo: string): string[] {
  const issues: string[] = [];
  for (const name of readdirSync(join(repo, '.agents/skills'))) {
    const canonical = join(repo, '.agents/skills', name);
    const stat = lstatSync(canonical);
    if (stat.isSymbolicLink()) {
      issues.push(`${name}: canonical project skill must be a real folder`);
      continue;
    }
    if (!stat.isDirectory()) continue;
    const link = join(repo, '.claude/skills', name);
    try {
      if (!lstatSync(link).isSymbolicLink() || realpathSync(link) !== realpathSync(canonical))
        issues.push(`${name}: .claude/skills/${name} must link to canonical project skill`);
    } catch {
      issues.push(`${name}: .claude/skills/${name} missing or dangling link`);
    }
  }
  return issues;
}

function readConfiguration<T extends z.ZodType>(name: string, schema: T): z.infer<T> {
  const raw: unknown = parse(readFileSync(join(root, SKILL_HOME, 'references', name), 'utf8'));
  return schema.parse(raw);
}

describe('playtest workflow configuration', () => {
  const routing = () => readConfiguration('routing-cases.yaml', routingSchema);
  const matrix = () => readConfiguration('maintenance-matrix.yaml', matrixSchema);
  const version = Number(
    readFileSync(join(root, 'src/interfaces/composition/agentPlaytestContract.ts'), 'utf8').match(
      /AGENT_PLAYTEST_CONTRACT_VERSION\s*=\s*(\d+)/,
    )?.[1],
  );
  it('validates real routing cases without claiming model routing behavior', () => {
    const data = routing();
    expect(routingIssues(data)).toEqual([]);
  });
  it('rejects missing and stale governance routing while keeping cold routing separate', () => {
    const data = routing();
    expect(
      routingIssues({ ...data, cases: data.cases.filter((row) => row.id !== 'clear-fix') }),
    ).toContain('missing or stale governance routing for clear-fix');
    expect(
      routingIssues({
        ...data,
        cases: data.cases.map((row) =>
          row.id === 'authorized-commit' ? { ...row, action: 'draft-and-wait-for-approval' } : row,
        ),
      }),
    ).toContain('missing or stale governance routing for authorized-commit');
  });
  it('rejects unknown workflows, empty prompts and duplicate routing identities', () => {
    const data = routing();
    expect(
      routingIssues({
        ...data,
        cases: [{ id: 'bad', prompt: 'hello', workflow: 'invented', reason: 'x' }],
      }).join(),
    ).toContain('workflow');
    expect(
      routingIssues({ ...data, cases: data.cases.map((row) => ({ ...row, prompt: ' ' })) }).join(),
    ).toContain('prompt');
    expect(routingIssues({ ...data, cases: [...data.cases, data.cases[0]] }).join()).toContain(
      'duplicate routing case',
    );
  });
  it('validates matrix data against the actual contract and input', () => {
    expect(version).toBeGreaterThan(0);
    expect(matrixIssues(matrix(), version, DEFAULT_ACTION_TABLE)).toEqual([]);
  });
  it('rejects absent surfaces, unsupported movement and a contract mismatch', () => {
    const data = matrix();
    expect(
      matrixIssues(
        { ...data, surfaces: data.surfaces.filter((row) => row.id !== 'audio') },
        version,
        DEFAULT_ACTION_TABLE,
      ),
    ).toContain('missing matrix surface audio');
    expect(
      matrixIssues(
        {
          ...data,
          surfaces: data.surfaces.map((row) =>
            row.id === 'controls' ? { ...row, movement_key: 'p' } : row,
          ),
        },
        version,
        DEFAULT_ACTION_TABLE,
      ),
    ).toContain('controls movement_key must map to real movement');
    expect(
      matrixIssues({ ...data, contract_version: version + 1 }, version, DEFAULT_ACTION_TABLE),
    ).toContain('contract_version does not match observation contract');
  });
  it('binds the four movement directions to the real input actions and the smoke key', () => {
    const data = matrix();
    const controls = data.surfaces.find((row) => row.id === 'controls');
    const keys = controls?.movement_keys;
    if (keys === undefined) throw new Error('expected movement_keys');
    for (const action of movementActions)
      expect(DEFAULT_ACTION_TABLE[`Key${keys[action].toUpperCase()}`]).toBe(action);
    expect(controls?.movement_key).toBe(keys.forward);
    const withKeys = (change: Record<string, unknown>) => ({
      ...data,
      surfaces: data.surfaces.map((row) => (row.id === 'controls' ? { ...row, ...change } : row)),
    });
    const issues = (change: Record<string, unknown>) =>
      matrixIssues(withKeys(change), version, DEFAULT_ACTION_TABLE);
    expect(issues({ movement_keys: undefined })).toContain(
      'controls movement_keys must map every direction',
    );
    expect(issues({ movement_keys: { forward: 'w', back: 's', left: 'a' } }).join()).toContain(
      'right',
    );
    expect(issues({ movement_keys: { ...keys, left: 'd', right: 'd' } })).toEqual(
      expect.arrayContaining([
        'controls movement_keys.left must press left',
        'controls movement_keys must not repeat a key',
      ]),
    );
    expect(issues({ movement_keys: { ...keys, left: 'd', right: 'a' } })).toEqual([
      'controls movement_keys.left must press left',
      'controls movement_keys.right must press right',
    ]);
    expect(issues({ movement_keys: { ...keys, back: 'p' } })).toContain(
      'controls movement_keys.back must press back',
    );
    expect(issues({ movement_key: 's' })).toEqual([
      'controls movement_key must equal movement_keys.forward',
    ]);
  });
  it('rejects absolute, protocol and escaping references', () => {
    const data = matrix();
    for (const path of ['/outside/file.ts', 'https://example.test/file.ts', '../outside.ts']) {
      expect(
        matrixIssues(
          { ...data, surfaces: data.surfaces.map((row) => ({ ...row, paths: [path] })) },
          version,
          DEFAULT_ACTION_TABLE,
        ).join(),
      ).toContain('repository-relative reference');
    }
  });
  it('requires real pins and the current harness discovery paths', () => {
    const data = matrix();
    expect(
      matrixIssues(
        {
          ...data,
          external_skills: data.external_skills.map((row) => ({ ...row, commit: 'HEAD' })),
        },
        version,
        DEFAULT_ACTION_TABLE,
      ).join(),
    ).toContain('commit');
    expect(
      matrixIssues(
        {
          ...data,
          external_skills: data.external_skills.map((row) => ({
            ...row,
            harness_locations: ['~/.claude/skills'],
          })),
        },
        version,
        DEFAULT_ACTION_TABLE,
      ).join(),
    ).toContain('stale discovery locations');
    expect(
      matrixIssues(
        { ...data, external_skills: [...data.external_skills, data.external_skills[0]] },
        version,
        DEFAULT_ACTION_TABLE,
      ),
    ).toContain('duplicate external skill');
  });
  it('resolves the Claude link for every real project skill', () =>
    expect(projectSkillLinkIssues(root)).toEqual([]));
  it.each(['missing', 'dangling', 'wrong', 'folder', 'valid'])(
    'checks a %s harness link through real files',
    (kind) => {
      const repo = mkdtempSync(join(tmpdir(), 'uplift-skill-link-'));
      temporary.push(repo);
      const canonical = join(repo, '.agents/skills/example'),
        link = join(repo, '.claude/skills/example');
      mkdirSync(canonical, { recursive: true });
      mkdirSync(join(repo, '.claude/skills'), { recursive: true });
      if (kind === 'dangling') symlinkSync(join(repo, 'absent'), link);
      if (kind === 'wrong') symlinkSync(join(repo, '.claude'), link);
      if (kind === 'folder') mkdirSync(link);
      if (kind === 'valid') symlinkSync(canonical, link);
      expect(projectSkillLinkIssues(repo).length).toBe(kind === 'valid' ? 0 : 1);
    },
  );
});

describe('playtest reference governance', () => {
  const matrix = () => readConfiguration('maintenance-matrix.yaml', matrixSchema);
  const SKILL = '.agents/skills/uplift-playtest';
  const fixture = (): string => {
    const repo = mkdtempSync(join(tmpdir(), 'uplift-governance-'));
    temporary.push(repo);
    return repo;
  };
  const write = (repo: string, path: string, body: string) => {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), body);
  };
  const withSurface = (data: Matrix, change: Partial<Matrix['surfaces'][number]>): Matrix => ({
    ...data,
    surfaces: data.surfaces.map((row) => (row.id === 'controls' ? { ...row, ...change } : row)),
  });

  it('resolves every shipped matrix file, glob, command and test target', () =>
    expect(matrixReferenceIssues(root, matrix())).toEqual([]));

  it('rejects a stale skill path, command, test target and empty glob', () => {
    const data = matrix();
    expect(
      matrixReferenceIssues(
        root,
        withSurface(data, { skill_files: [`${SKILL}/references/gone.md`] }),
      ),
    ).toEqual([`controls: missing skill file ${SKILL}/references/gone.md`]);
    expect(
      matrixReferenceIssues(root, withSurface(data, { checks: ['npm run playtest:gone'] })),
    ).toEqual(['controls: unresolved check npm run playtest:gone']);
    expect(
      matrixReferenceIssues(
        root,
        withSurface(data, { checks: ['tests/unit/tooling/Gone.test.ts'] }),
      ),
    ).toEqual(['controls: unresolved check tests/unit/tooling/Gone.test.ts']);
    expect(
      matrixReferenceIssues(root, withSurface(data, { paths: ['src/interfaces/gone/**/*.ts'] })),
    ).toEqual(['controls: path glob src/interfaces/gone/**/*.ts matches no file']);
    expect(matrixReferenceIssues(root, withSurface(data, { canary: 'npm run gone' }))).toEqual([
      'controls: unresolved check npm run gone',
    ]);
    expect(
      matrixReferenceIssues(root, {
        ...data,
        canary: { ...data.canary, command: 'npm run gone', routing_cases: `${SKILL}/gone.yaml` },
      }),
    ).toEqual([
      'canary: unresolved command npm run gone',
      `canary: missing routing cases ${SKILL}/gone.yaml`,
    ]);
  });

  it('indexes every exploration snapshot and fails an unindexed one', () => {
    expect(snapshotIndexIssues(root)).toEqual([]);
    const repo = fixture();
    write(repo, 'notes/explorations/README.md', '- [Indexed](2026-01-01-indexed/README.md)\n');
    write(repo, 'notes/explorations/2026-01-01-indexed/README.md', '# Indexed\n');
    write(repo, 'notes/explorations/2026-01-02-orphan/README.md', '# Orphan\n');
    write(repo, 'notes/explorations/.DS_Store', '');
    expect(snapshotIndexIssues(repo)).toEqual([
      'notes/explorations/2026-01-02-orphan: snapshot missing from the parent index',
    ]);
  });

  it('reaches every workflow document from SKILL.md and fails one without a link', () => {
    expect(workflowLinkIssues(root, SKILL)).toEqual([]);
    const repo = fixture();
    write(repo, 'skill/SKILL.md', '[play](references/play.md)\n');
    write(repo, 'skill/references/play.md', '[guide](guides/props.md)\n');
    write(repo, 'skill/references/guides/props.md', '# Props\n');
    write(repo, 'skill/references/orphan.md', '# Orphan\n');
    expect(workflowLinkIssues(repo, 'skill')).toEqual([
      'skill/references/orphan.md: no navigation link from SKILL.md',
    ]);
  });

  it('keeps .playtest/ untracked', () => {
    const tracked = execFileSync('git', ['ls-files'], {
      cwd: root,
      encoding: 'utf8',
    })
      .split('\n')
      .filter((line) => line.length > 0);
    expect(trackedPlaytestIssues(tracked)).toEqual([]);
    expect(
      trackedPlaytestIssues(['README.md', '.playtest/resources/clip.mov', 'notes/.playtest/a.png']),
    ).toEqual([
      '.playtest/resources/clip.mov: tracked under the ignored .playtest/ folder',
      'notes/.playtest/a.png: tracked under the ignored .playtest/ folder',
    ]);
  });

  it('requires the README agent-playtesting-tools section', () => {
    expect(readmeIssues(readFileSync(join(root, 'README.md'), 'utf8'))).toEqual([]);
    expect(readmeIssues('# Uplift\n\n## Tools\n')).toEqual([
      'README.md: missing #agent-playtesting-tools section',
    ]);
  });

  it('classifies every active proposal and blocks a completed task in an unverified change', () => {
    expect(proposalImpactIssues(join(root, 'openspec/changes'))).toEqual([]);
    const repo = fixture();
    const proposal = (id: string, impact: string | null, tasks = '- [ ] 1.1 Task\n') => {
      write(
        repo,
        `changes/${id}/proposal.md`,
        impact === null ? '# Proposal\n' : `# Proposal\n\n## Agent workflow impact\n\n${impact}\n`,
      );
      write(repo, `changes/${id}/tasks.md`, tasks);
    };
    proposal('missing', null);
    proposal('bare', 'not affected');
    proposal('blocked', 'unverified', '- [x] 1.1 Task\n');
    proposal('pending', 'unverified');
    proposal('fine', 'compatible: the contract fields are unchanged; smoke passes');
    proposal('unreasoned', 'modified');
    proposal('wordy', 'modifiedish: not a class');
    proposal('windows', 'modified: adds a surface');
    write(
      repo,
      'changes/windows/proposal.md',
      '# Proposal\r\n\r\n## Agent workflow impact\r\n  \r\nmodified: adds a surface\r\n',
    );
    proposal('quoted', 'unverified', '```md\n- [x] example\n```\n- [ ] 1.1 Task\n');
    write(repo, 'changes/stray.md', '# Not a change\n');
    write(repo, 'changes/archive/old/proposal.md', '# Archived without a section\n');
    expect(proposalImpactIssues(join(repo, 'changes'))).toEqual([
      'bare: not affected impact needs a reason or evidence',
      'blocked: unverified impact with a completed task',
      'missing: proposal has no Agent workflow impact class',
      'unreasoned: modified impact needs a reason or evidence',
      'wordy: proposal has no Agent workflow impact class',
    ]);
  });
});
