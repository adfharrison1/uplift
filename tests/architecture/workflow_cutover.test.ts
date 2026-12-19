import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');

function trackedInstructions(): string[] {
  return execFileSync(
    'git',
    [
      'ls-files',
      '-z',
      '--',
      '.agents',
      '.claude',
      '.cursor',
      '.husky',
      '.codex',
      '.github',
      'agent',
    ],
    { cwd: root, encoding: 'utf8' },
  )
    .split('\0')
    .filter(Boolean);
}

describe('workflow cutover', () => {
  it('removes the old commands, dependency, scripts and live state', () => {
    const manifest = readFileSync(join(root, 'package.json'), 'utf8');
    const lock = readFileSync(join(root, 'package-lock.json'), 'utf8');
    expect(manifest.match(/@fission-ai\/openspec|change:archive|apply:checkpoint/g)).toBeNull();
    expect(lock).not.toContain('@fission-ai/openspec');
    for (const path of [
      'openspec/config.yaml',
      'openspec/roadmap.yaml',
      'openspec/defect-ledger.yaml',
      'scripts/archive-change.mjs',
      'scripts/archive-spec-proof.mjs',
      'scripts/openspec-apply-checkpoint.mjs',
      'scripts/openspec-task-commit-check.mjs',
    ]) {
      expect(lstatSync(join(root, path), { throwIfNoEntry: false }), path).toBeUndefined();
    }
  });

  it('has no retired skill, launcher, rule or active instruction', () => {
    const instructions = trackedInstructions();
    const legacyPaths = execFileSync('git', ['ls-files', '-z', '--', 'openspec'], {
      cwd: root,
      encoding: 'utf8',
    })
      .split('\0')
      .filter(Boolean);
    expect(
      legacyPaths.filter((path) => lstatSync(join(root, path), { throwIfNoEntry: false })),
    ).toEqual([]);
    const oldPath = /openspec|(?:^|[/-])sdd(?:[./-]|$)|opsx/i;
    const oldInstruction = /\bopenspec\b|\bopsx[-:]|\bsdd\b|change:archive|apply:checkpoint/i;
    const issues = instructions.filter(
      (path) => oldPath.test(path) && lstatSync(join(root, path), { throwIfNoEntry: false }),
    );
    for (const path of [
      'AGENTS.md',
      'README.md',
      'DESIGN_NOTES.md',
      'tests/AGENTS.md',
      'tests/README.md',
      ...instructions.filter((path) =>
        /\.(?:md|mdc|ya?ml|json|toml|txt|prompt)$|^\.(?:husky|claude)\//.test(path),
      ),
    ]) {
      const file = join(root, path);
      const item = lstatSync(file, { throwIfNoEntry: false });
      if (item?.isSymbolicLink() && oldPath.test(readlinkSync(file))) issues.push(path);
      if (item?.isFile() && oldInstruction.test(readFileSync(file, 'utf8'))) issues.push(path);
    }
    expect(issues).toEqual([]);
  });

  it('keeps the independent quality commands and loads the selected portable records', async () => {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    for (const name of [
      'verify',
      'verify:serial',
      'test:arch',
      'test:unit',
      'roadmap:next',
      'defects',
    ]) {
      expect(manifest.scripts[name], name).toBeTruthy();
    }
    const records = (await import(join(root, 'scripts/project-records.mjs'))) as {
      activeRecordSource(root: string): string;
    };
    const status = (await import(join(root, 'scripts/project-status.mjs'))) as {
      execute(root: string, args: string[]): unknown;
    };
    expect(records.activeRecordSource(root)).toBe('candidate');
    expect(status.execute(root, ['defects', 'reconcile', '--check'])).toMatchObject({ ok: true });
  }, 30_000);
});
