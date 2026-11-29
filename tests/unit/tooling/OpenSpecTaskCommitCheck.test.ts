import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface TaskCommitCheckModule {
  parseTaskEntries: (
    markdown: string,
  ) => Map<string, { checked: boolean; expectedCommit: string; line: string }>;
  findNewlyCompletedTaskIds: (before: string, after: string) => string[];
  commitSubjectLine: (message: string) => string;
  validateOpenSpecTaskCommit: (
    message: string,
    after: string,
    ids: readonly string[],
  ) => { ok: true } | { ok: false; errors: string[] };
  validateStagedOpenSpecTaskCommits: (
    message: string,
    inspections: Array<{ path: string; after: string; newlyCompleted: string[] }>,
  ) => { ok: true } | { ok: false; errors: string[] };
}

interface CheckpointModule {
  selectCheckpointTask: (
    markdown: string,
    taskId: string | undefined,
  ) =>
    | { ok: true; taskId: string; expectedCommit: string; checked: boolean }
    | { ok: false; error: string };
}

const checkPath = resolve('scripts/openspec-task-commit-check.mjs');
const checkpointPath = resolve('scripts/openspec-apply-checkpoint.mjs');

async function loadCheck(): Promise<TaskCommitCheckModule> {
  return (await import(pathToFileURL(checkPath).href)) as TaskCommitCheckModule;
}

async function loadCheckpoint(): Promise<CheckpointModule> {
  return (await import(pathToFileURL(checkpointPath).href)) as CheckpointModule;
}

const sampleTasks = `
## 7. ESLint determinism block

- [ ] 7.1 Do the thing. **Verify:** x. **Commit:** \`chore(lint): extend application determinism rules\`

## 8. Next

- [ ] 8.1 Other work. **Commit:** \`chore(quality): close determinism arch blind spots\`
`;

describe('openspec task commit guard', () => {
  it('parses task ids, checkbox state and commit subjects', async () => {
    const mod = await loadCheck();
    const map = mod.parseTaskEntries(sampleTasks);
    expect(map.get('7.1')).toEqual({
      checked: false,
      expectedCommit: 'chore(lint): extend application determinism rules',
      line: expect.stringContaining('7.1'),
    });
    expect(map.get('8.1')?.expectedCommit).toBe(
      'chore(quality): close determinism arch blind spots',
    );
  });

  it('detects a single newly completed task', async () => {
    const mod = await loadCheck();
    const before = sampleTasks;
    const after = sampleTasks.replace('- [ ] 7.1', '- [x] 7.1');
    expect(mod.findNewlyCompletedTaskIds(before, after)).toEqual(['7.1']);
    expect(mod.findNewlyCompletedTaskIds(after, after)).toEqual([]);
  });

  it('requires the tasks.md commit subject on the first message line', async () => {
    const mod = await loadCheck();
    const after = sampleTasks.replace('- [ ] 7.1', '- [x] 7.1');
    const ok = mod.validateOpenSpecTaskCommit(
      'chore(lint): extend application determinism rules\n\nbody',
      after,
      ['7.1'],
    );
    expect(ok).toEqual({ ok: true });
    const bad = mod.validateOpenSpecTaskCommit('wrong subject', after, ['7.1']);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.join('\n')).toContain('chore(lint)');
    }
  });

  it('accepts uppercase [X] as completed', async () => {
    const mod = await loadCheck();
    const after = sampleTasks.replace('- [ ] 7.1', '- [X] 7.1');
    expect(mod.parseTaskEntries(after).get('7.1')?.checked).toBe(true);
    expect(mod.findNewlyCompletedTaskIds(sampleTasks, after)).toEqual(['7.1']);
  });

  it('rejects multiple checkbox flips across staged tasks.md files', async () => {
    const mod = await loadCheck();
    const afterA = sampleTasks.replace('- [ ] 7.1', '- [x] 7.1');
    const afterB = sampleTasks.replace('- [ ] 8.1', '- [x] 8.1');
    const result = mod.validateStagedOpenSpecTaskCommits(
      'chore(lint): extend application determinism rules',
      [
        { path: 'openspec/changes/a/tasks.md', after: afterA, newlyCompleted: ['7.1'] },
        { path: 'openspec/changes/b/tasks.md', after: afterB, newlyCompleted: ['8.1'] },
      ],
    );
    expect(result.ok).toBe(false);
  });

  it('rejects multiple checkbox flips in one commit', async () => {
    const mod = await loadCheck();
    let after = sampleTasks.replace('- [ ] 7.1', '- [x] 7.1');
    after = after.replace('- [ ] 8.1', '- [x] 8.1');
    const result = mod.validateOpenSpecTaskCommit(
      'chore(lint): extend application determinism rules',
      after,
      ['7.1', '8.1'],
    );
    expect(result.ok).toBe(false);
  });

  it('selects the next pending checkpoint task', async () => {
    const cp = await loadCheckpoint();
    const next = cp.selectCheckpointTask(sampleTasks, undefined);
    expect(next.ok).toBe(true);
    if (next.ok) {
      expect(next.taskId).toBe('7.1');
      expect(next.expectedCommit).toBe('chore(lint): extend application determinism rules');
    }
  });
});
