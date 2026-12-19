import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import { TextDecoder } from 'node:util';
import { z } from 'zod';
import { parseDocument } from 'yaml';
import { check, fail, gitEnvironment, isSafeRepoPath } from '../project-record-io.mjs';
import { gitObjectId, readGitBlob, readGitEntries } from '../retained-evidence.mjs';

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const path = z.string().refine((value) => isSafeRepoPath(value) && !value.includes('\0'));
const paths = z
  .array(path)
  .min(1)
  .refine((items) => new Set(items).size === items.length);
const policySchema = z
  .object({
    version: z.literal(1),
    reviewers: z
      .object({ ordinary: z.literal(1), elevated: z.literal(2), proposal: z.literal(1) })
      .strict(),
    checks: z.tuple([z.literal('verify')]),
    layers: paths,
    rules: z.object({ architecture: paths, persistence: paths, governance: paths }).strict(),
    coverage: paths,
    private: paths,
  })
  .strict();
const begin = '<!-- uplift-delivery-policy\n';
const end = '\nuplift-delivery-policy-end -->';
const mode = z.enum(['000000', '100644', '100755', '120000', '160000']);
const changeSchema = z
  .object({
    kind: z.enum(['A', 'D', 'M', 'R', 'T']),
    oldPath: path.optional(),
    newPath: path.optional(),
    oldMode: mode,
    newMode: mode,
  })
  .strict()
  .refine(
    (entry) =>
      (entry.kind === 'A'
        ? !entry.oldPath && entry.oldMode === '000000'
        : Boolean(entry.oldPath) && entry.oldMode !== '000000') &&
      (entry.kind === 'D'
        ? !entry.newPath && entry.newMode === '000000'
        : Boolean(entry.newPath) && entry.newMode !== '000000'),
    'inconsistent change sides',
  );

export function deliveryGit(root, args, { index, input } = {}) {
  try {
    return execFileSync(
      'git',
      ['--no-replace-objects', '-C', root, '-c', 'core.fsmonitor=false', ...args],
      {
        env: { ...gitEnvironment(), ...(index ? { GIT_INDEX_FILE: index } : {}) },
        input,
        stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
        maxBuffer: 32 * 1024 * 1024,
      },
    );
  } catch (error) {
    fail('GIT', `${args[0]}: ${error.stderr?.toString().trim() || error.message}`);
  }
}

export function deliveryGitText(root, args, options) {
  return decoder.decode(deliveryGit(root, args, options)).trim();
}

export function readBasePolicy(root, base) {
  check(gitObjectId, base, 'policy base');
  if (deliveryGitText(root, ['cat-file', '-t', base]) !== 'commit')
    fail('POLICY', 'base must be a commit');
  const [entry] = readGitEntries(root, base, ['AGENTS.md']);
  if (entry?.path !== 'AGENTS.md') fail('POLICY', 'base is missing AGENTS.md');
  const guide = decoder.decode(readGitBlob(root, base, 'AGENTS.md', entry));
  if (guide.split(begin).length !== 2 || guide.split(end).length !== 2)
    fail('POLICY', 'expected one tagged base policy block');
  const start = guide.indexOf(begin) + begin.length;
  const stop = guide.indexOf(end);
  if (stop <= start) fail('POLICY', 'malformed base policy block');
  let parsed;
  try {
    const source = guide.slice(start, stop);
    parsed = JSON.parse(source);
    if (parseDocument(source, { uniqueKeys: true }).errors.length)
      fail('POLICY', 'duplicate or invalid JSON policy keys');
  } catch {
    fail('POLICY', 'expected a JSON policy object');
  }
  return { ...check(policySchema, parsed, 'base policy'), base, blob: entry.object };
}

export function deliveryChanges(root, from, to) {
  for (const object of [from, to]) check(gitObjectId, object, 'tree diff endpoint');
  const entries = decoder
    .decode(
      deliveryGit(root, [
        'diff-tree',
        '--no-commit-id',
        '--no-ext-diff',
        '--raw',
        '--no-abbrev',
        '-r',
        '-z',
        '-M',
        from,
        to,
        '--',
      ]),
    )
    .split('\0');
  entries.pop();
  const changes = [];
  for (let offset = 0; offset < entries.length;) {
    const header = /^:(\d{6}) (\d{6}) [a-f0-9]+ [a-f0-9]+ ([ADMRT])\d*$/.exec(entries[offset++]);
    if (!header) fail('POLICY', 'invalid Git diff record');
    const [, oldMode, newMode, kind] = header;
    const first = entries[offset++];
    const next = kind === 'R' ? entries[offset++] : first;
    changes.push(
      check(
        changeSchema,
        {
          kind,
          oldMode,
          newMode,
          oldPath: kind === 'A' ? undefined : first,
          newPath: kind === 'D' ? undefined : next,
        },
        'Git tree change',
      ),
    );
  }
  return changes;
}

export function changePaths(changes) {
  return [
    ...new Set(changes.flatMap(({ oldPath, newPath }) => [oldPath, newPath]).filter(Boolean)),
  ].sort();
}

export function isTestPath(path) {
  return (
    (path.startsWith('tests/') && !path.endsWith('.md')) || /\.(?:test|spec)\.[^/]+$/.test(path)
  );
}

export function hasCoverageRisk(policy, changes) {
  return changes.some(
    (change) =>
      (change.oldPath && isTestPath(change.oldPath)) ||
      changePaths([change]).some((path) =>
        policy.coverage.some((pattern) => posix.matchesGlob(path, pattern)),
      ),
  );
}

export function classifyDelivery(policy, changes) {
  const validated = check(z.array(changeSchema), changes, 'delivery changes');
  const names = changePaths(validated);
  const categories = Object.entries(policy.rules)
    .filter(([, patterns]) =>
      names.some((name) => patterns.some((pattern) => posix.matchesGlob(name, pattern))),
    )
    .map(([category]) => category);
  const layers = names
    .map(
      (name) =>
        policy.layers
          .filter((layer) => name.startsWith(layer + '/'))
          .sort((left, right) => right.length - left.length)[0],
    )
    .filter(Boolean);
  if (new Set(layers).size > 1) categories.push('cross-layer');
  if (hasCoverageRisk(policy, validated) && !categories.includes('governance'))
    categories.push('governance');
  return {
    reviewers: categories.length ? policy.reviewers.elevated : policy.reviewers.ordinary,
    categories: categories.sort(),
  };
}

export function isPrivateDeliveryPath(policy, path) {
  return (
    path
      .toLowerCase()
      .split('/')
      .some((part) => part === 'superpowers' || part === '.superpowers') ||
    policy.private.some((pattern) => posix.matchesGlob(path, pattern))
  );
}
