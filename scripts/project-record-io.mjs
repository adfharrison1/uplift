import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve, sep } from 'node:path';
import process from 'node:process';
import { z } from 'zod';

export function isSafeRepoPath(path) {
  return (
    !isAbsolute(path) &&
    !path.includes('\\') &&
    path.split('/').every((part) => part && part !== '.' && part !== '..')
  );
}

export const pathSchema = z.string().trim().min(1).refine(isSafeRepoPath, 'unsafe path');

export function fail(code, message) {
  throw new Error(`${code}: ${message}`);
}

export function check(schema, value, label) {
  const result = schema.safeParse(value);
  if (!result.success)
    fail(
      'INVALID',
      `${label}: ${result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.code === 'unrecognized_keys' ? 'unknown fields ' + issue.keys.join(', ') : issue.message}`).join('; ')}`,
    );
  return result.data;
}

export function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

// All repository paths, including reads, reject symlink components. No shell is used.
export function safePath(root, path) {
  check(pathSchema, path, 'path');
  const base = realpathSync(root);
  const target = resolve(base, path);
  if (!target.startsWith(base + sep)) fail('PATH', `outside repository: ${path}`);
  let current = base;
  for (const part of path.split('/')) {
    current = join(current, part);
    if (
      existsSync(current) ||
      (() => {
        try {
          lstatSync(current);
          return true;
        } catch {
          return false;
        }
      })()
    ) {
      if (lstatSync(current).isSymbolicLink()) fail('PATH', `symlink: ${path}`);
    }
  }
  return target;
}

export function gitEnvironment() {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
}

export function gitBytes(root, args) {
  try {
    return execFileSync('git', ['-C', root, '--literal-pathspecs', ...args], {
      env: { ...gitEnvironment(), GIT_NO_REPLACE_OBJECTS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch {
    fail('EVIDENCE', `Git object or path check failed: ${args.join(' ')}`);
  }
}
