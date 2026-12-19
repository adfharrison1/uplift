import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { check, digest, fail, gitBytes, pathSchema, safePath } from './project-record-io.mjs';

export const gitObjectId = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
export const retainedLocatorSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('repo'), path: pathSchema, sha256 }).strict(),
  z.object({ kind: z.literal('git'), commit: gitObjectId, path: pathSchema, sha256 }).strict(),
]);

export function readGitEntries(root, commit, paths, { recursive = false } = {}) {
  check(gitObjectId, commit, 'commit');
  const flags = recursive ? ['-r', '-t'] : [];
  const output = gitBytes(root, ['ls-tree', '-z', ...flags, commit, '--', ...paths]);
  return output
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((entry) => {
      const tab = entry.indexOf('\t');
      const [mode, type, object] = entry.slice(0, tab).split(' ');
      return { mode, type, object, path: entry.slice(tab + 1) };
    });
}

export function assertRetainedCommit(root, commit, description = commit) {
  check(gitObjectId, commit, 'commit');
  try {
    if (gitBytes(root, ['cat-file', '-t', commit]).toString('utf8').trim() !== 'commit')
      fail('EVIDENCE', 'object must be a commit');
    gitBytes(root, ['merge-base', '--is-ancestor', commit, 'HEAD']);
  } catch {
    fail('EVIDENCE', `missing or unreachable commit: ${description}`);
  }
}

export function readGitBlob(root, commit, path, entry) {
  const description = `${commit}:${path}`;
  if (!entry || entry.type !== 'blob' || !['100644', '100755'].includes(entry.mode))
    fail('EVIDENCE', `missing regular Git file: ${description}`);
  let bytes;
  try {
    bytes = gitBytes(root, ['cat-file', 'blob', entry.object]);
  } catch {
    fail('EVIDENCE', `unreadable Git blob: ${description}`);
  }
  const object = createHash(entry.object.length === 40 ? 'sha1' : 'sha256')
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest('hex');
  if (object !== entry.object) fail('EVIDENCE', `corrupt Git blob: ${description}`);
  return bytes;
}

export function resolveRetainedLocator(root, value) {
  const locator = check(retainedLocatorSchema, value, 'retained locator');
  const { path } = locator;
  let bytes;
  let description = path;
  if (locator.kind === 'git') {
    description = `${locator.commit}:${path}`;
    assertRetainedCommit(root, locator.commit, description);
    const entry = readGitEntries(root, locator.commit, [path]).find((item) => item.path === path);
    bytes = readGitBlob(root, locator.commit, path, entry);
  } else {
    const tracked = gitBytes(root, ['ls-files', '--stage', '-z', '--', path])
      .toString('utf8')
      .split('\0');
    if (!tracked.some((line) => /^100(?:644|755) [a-f0-9]+ 0\t/.test(line)))
      fail('EVIDENCE', `retained file must be tracked: ${path}`);
    bytes = readFileSync(safePath(root, path));
  }
  if (digest(bytes) !== locator.sha256) fail('EVIDENCE', `digest mismatch: ${description}`);
  return bytes;
}
