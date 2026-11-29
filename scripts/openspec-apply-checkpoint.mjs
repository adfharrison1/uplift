import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseTaskEntries } from './openspec-task-commit-check.mjs';

const TASK_LINE_PREFIX = /^-\s*\[(x|X| )\]\s+(\d+\.\d+)\b/;

/**
 * @param {string} tasksMarkdown
 * @param {string | undefined} taskIdFilter
 */
export function selectCheckpointTask(tasksMarkdown, taskIdFilter) {
  const entries = parseTaskEntries(tasksMarkdown);
  if (taskIdFilter !== undefined) {
    const entry = entries.get(taskIdFilter);
    if (entry === undefined) {
      return {
        ok: false,
        error: `Task ${taskIdFilter} not found or missing **Commit:** line.`,
      };
    }
    if (entry.checked) {
      return { ok: false, error: `Task ${taskIdFilter} is already [x].` };
    }
    return {
      ok: true,
      taskId: taskIdFilter,
      expectedCommit: entry.expectedCommit,
      checked: false,
    };
  }
  for (const line of tasksMarkdown.split('\n')) {
    const m = TASK_LINE_PREFIX.exec(line);
    if (m === null) continue;
    if (m[1] === 'x' || m[1] === 'X') continue;
    const taskId = m[2];
    const entry = entries.get(taskId);
    if (entry === undefined) continue;
    return {
      ok: true,
      taskId,
      expectedCommit: entry.expectedCommit,
      checked: false,
    };
  }
  return { ok: false, error: 'No pending [ ] tasks with **Commit:** subjects.' };
}

/**
 * @param {string[]} argv
 * @param {string} cwd
 */
export function runCheckpoint(argv, cwd = process.cwd()) {
  const changeId = argv[2];
  const taskId = argv[3];
  const json = argv.includes('--json');
  if (typeof changeId !== 'string' || changeId.length === 0) {
    const usage = 'Usage: npm run apply:checkpoint -- <change-id> [task-id] [--json]';
    process.stderr.write(usage + '\n');
    return 1;
  }
  const tasksPath = resolve(cwd, 'openspec/changes', changeId, 'tasks.md');
  if (!existsSync(tasksPath)) {
    process.stderr.write(`Missing ${tasksPath}\n`);
    return 1;
  }
  const text = readFileSync(tasksPath, 'utf8');
  const selected = selectCheckpointTask(text, taskId);
  if (!selected.ok) {
    process.stderr.write(`${selected.error}\n`);
    return 1;
  }
  const payload = {
    changeId,
    taskId: selected.taskId,
    expectedCommitSubject: selected.expectedCommit,
    tasksPath: `openspec/changes/${changeId}/tasks.md`,
  };
  if (json) {
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
  } else {
    process.stdout.write(
      [
        `Change: ${changeId}`,
        `Next task: ${selected.taskId}`,
        `Required commit subject: ${selected.expectedCommit}`,
        `Tasks file: ${payload.tasksPath}`,
      ].join('\n') + '\n',
    );
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(runCheckpoint(process.argv));
}
