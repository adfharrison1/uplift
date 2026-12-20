import { execFileSync } from 'node:child_process';
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const { readKnowledgeInventory } = (await import(
  join(root, 'scripts/check-retained-knowledge.mjs')
)) as { readKnowledgeInventory(root: string): unknown };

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
  it('checks the real candidate index for tracked docs paths', () => {
    expect(() => readKnowledgeInventory(root)).not.toThrow();
  });

  it.each(['docs/root.md', 'docs/migration/nested.md', null])(
    'checks the retained inventory against the docs index with tracked path %s',
    (trackedPath) => {
      const fixture = mkdtempSync(join(tmpdir(), 'uplift-cutover-docs-'));
      try {
        const env = Object.fromEntries(
          Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
        );
        const git = (...args: string[]) => execFileSync('git', args, { cwd: fixture, env });
        git('init', '-q');
        git('config', '--local', 'core.excludesFile', '/dev/null');
        mkdirSync(join(fixture, 'docs/migration'), { recursive: true });
        mkdirSync(join(fixture, 'docs/superpowers'), { recursive: true });
        mkdirSync(join(fixture, 'project'));
        writeFileSync(join(fixture, '.git/info/exclude'), 'docs/superpowers/\n');
        writeFileSync(join(fixture, 'docs/superpowers/plan.md'), 'Ignored plan\n');
        writeFileSync(join(fixture, 'docs/workflow-draft.md'), 'Untracked draft\n');
        const sample = '```yaml\nsources: []\n```\n';
        writeFileSync(join(fixture, 'project/retained-knowledge.md'), sample);
        git('add', '--', 'project/retained-knowledge.md');
        if (trackedPath === null) {
          expect(readKnowledgeInventory(fixture)).toEqual({ sources: [] });
        } else {
          writeFileSync(join(fixture, trackedPath), 'Tracked fixture\n');
          git('add', '-f', '--', trackedPath);
          expect(() => readKnowledgeInventory(fixture)).toThrow(
            'tracked paths under docs/: ' + trackedPath,
          );
        }
      } finally {
        rmSync(fixture, { recursive: true, force: true });
      }
    },
  );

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
    const oldInstruction =
      /\bopenspec\b|\bopsx[-:]|\bsdd\b|change:archive|apply:checkpoint|\bspec(?:ification)?[ _-]+deltas?\b|\barchived[ _-]+shall\b/i;
    const issues = instructions.filter(
      (path) => oldPath.test(path) && lstatSync(join(root, path), { throwIfNoEntry: false }),
    );
    for (const path of [
      'AGENTS.md',
      'README.md',
      'DESIGN_NOTES.md',
      'notes/explorations/README.md',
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

  it('routes readers of the three dated explorations to current workflow policy', () => {
    const index = readFileSync(join(root, 'notes/explorations/README.md'), 'utf8');
    const supersession = index.split('\n').find((line) => /\bsuperseded\b/i.test(line));
    const guide = readFileSync(join(root, 'README.md'), 'utf8');
    const working = guide.split('## Working and delivering\n')[1]?.split('\n## ')[0];
    expect(working).toContain('(AGENTS.md#worktree-and-documentation-policy)');
    expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toMatch(
      /^## Worktree and documentation policy$/m,
    );
    expect(supersession).toMatch(/workflow directions/i);
    expect(supersession).toContain('../../AGENTS.md#worktree-and-documentation-policy');
    for (const [title, path] of [
      ['reference-driven playtesting', '2026-11-30-reference-driven-agent-playtesting'],
      ['reference library', '2026-12-07-reference-library-findings'],
      ['proving-stage physicality', '2026-12-07-proving-stage-physicality-and-art-pipeline'],
    ] as const) {
      expect(supersession).toContain(title);
      expect(index).toContain(`(${path}/README.md)`);
      expect(readFileSync(join(root, 'notes/explorations', path, 'README.md'), 'utf8')).toContain(
        '../../../README.md#working-and-delivering',
      );
    }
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
