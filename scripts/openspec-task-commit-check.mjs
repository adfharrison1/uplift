import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const TASK_LINE = /^-\s*\[(x|X| )\]\s+(\d+\.\d+)\b[\s\S]*?\*\*Commit:\*\*\s*`([^`]+)`/;

/**
 * @param {string} tasksMarkdown
 * @returns {Map<string, { checked: boolean, expectedCommit: string, line: string }>}
 */
export function parseTaskEntries(tasksMarkdown) {
  /** @type {Map<string, { checked: boolean, expectedCommit: string, line: string }>} */
  const map = new Map();
  for (const line of tasksMarkdown.split('\n')) {
    const match = TASK_LINE.exec(line);
    if (match === null) continue;
    const checked = match[1] === 'x' || match[1] === 'X';
    const taskId = match[2];
    const expectedCommit = match[3]?.trim() ?? '';
    if (!expectedCommit) continue;
    map.set(taskId, { checked, expectedCommit, line });
  }
  return map;
}

/**
 * @param {string} before
 * @param {string} after
 * @returns {string[]}
 */
export function findNewlyCompletedTaskIds(before, after) {
  const prev = parseTaskEntries(before);
  const next = parseTaskEntries(after);
  const completed = [];
  for (const [taskId, entry] of next) {
    if (!entry.checked) continue;
    const prior = prev.get(taskId);
    if (prior?.checked === true) continue;
    completed.push(taskId);
  }
  return completed;
}

/**
 * @param {string} commitMessage
 * @returns {string}
 */
export function commitSubjectLine(commitMessage) {
  for (const line of commitMessage.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    if (trimmed.startsWith('#')) continue;
    return trimmed;
  }
  return '';
}

/**
 * @param {string} commitMessage
 * @param {string} afterTasksMarkdown
 * @param {readonly string[]} newlyCompletedTaskIds
 * @returns {{ ok: true } | { ok: false, errors: string[] }}
 */
export function validateOpenSpecTaskCommit(
  commitMessage,
  afterTasksMarkdown,
  newlyCompletedTaskIds,
) {
  if (newlyCompletedTaskIds.length === 0) {
    return { ok: true };
  }
  const errors = [];
  if (newlyCompletedTaskIds.length > 1) {
    errors.push(
      `Only one OpenSpec tasks.md checkbox may flip to [x] per commit; found ${newlyCompletedTaskIds.join(', ')}.`,
    );
  }
  const entries = parseTaskEntries(afterTasksMarkdown);
  const subject = commitSubjectLine(commitMessage);
  if (subject.length === 0) {
    errors.push('Commit message is empty.');
    return { ok: false, errors };
  }
  for (const taskId of newlyCompletedTaskIds) {
    const entry = entries.get(taskId);
    if (entry === undefined) {
      errors.push(`Task ${taskId} is missing **Commit:** subject in tasks.md.`);
      continue;
    }
    if (subject !== entry.expectedCommit) {
      errors.push(
        `Task ${taskId} requires commit subject \`${entry.expectedCommit}\`; got \`${subject}\`. Run npm run apply:checkpoint -- <change-id> ${taskId}.`,
      );
    }
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

/**
 * @param {string} repoRoot
 * @param {readonly string[]} stagedPaths
 * @returns {Array<{ path: string, before: string, after: string, newlyCompleted: string[] }>}
 */
export function inspectStagedTasksFiles(repoRoot, stagedPaths) {
  const tasksPaths = stagedPaths.filter((p) => /openspec\/changes\/[^/]+\/tasks\.md$/.test(p));
  const results = [];
  for (const relPath of tasksPaths) {
    const after = execFileSync('git', ['show', `:${relPath}`], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let before;
    try {
      before = execFileSync('git', ['show', `HEAD:${relPath}`], {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      before = '';
    }
    const newlyCompleted = findNewlyCompletedTaskIds(before, after);
    results.push({ path: relPath, before, after, newlyCompleted });
  }
  return results;
}

/**
 * @param {Array<{ path: string, after: string, newlyCompleted: string[] }>} inspections
 * @param {string} commitMessage
 * @returns {{ ok: true } | { ok: false, errors: string[] }}
 */
export function validateStagedOpenSpecTaskCommits(commitMessage, inspections) {
  const completed = inspections.flatMap((file) =>
    file.newlyCompleted.map((taskId) => ({
      taskId,
      path: file.path,
      after: file.after,
    })),
  );
  if (completed.length === 0) {
    return { ok: true };
  }
  if (completed.length > 1) {
    const ids = completed.map((entry) => `${entry.path}:${entry.taskId}`).join(', ');
    return {
      ok: false,
      errors: [
        `Only one OpenSpec tasks.md checkbox may flip to [x] per commit across all changes; found ${ids}.`,
      ],
    };
  }
  const only = completed[0];
  if (only === undefined) {
    return { ok: true };
  }
  return validateOpenSpecTaskCommit(commitMessage, only.after, [only.taskId]);
}

function listStagedPaths(repoRoot) {
  const output = execFileSync('git', ['diff', '--cached', '--name-only'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * CLI entry for Husky commit-msg. argv[2] is path to COMMIT_EDITMSG (argv[0]=node, argv[1]=script).
 * @param {string[]} argv
 * @param {string} cwd
 */
export function runCommitMsgCheck(argv, cwd = process.cwd()) {
  if (process.env.UPLIFT_SKIP_OPENSPEC_TASK_COMMIT === '1') {
    return 0;
  }
  const msgPath = argv[2];
  if (typeof msgPath !== 'string' || msgPath.length === 0) {
    process.stderr.write('openspec-task-commit-check: missing commit message path\n');
    return 1;
  }
  const commitMessage = readFileSync(msgPath, 'utf8');
  const staged = listStagedPaths(cwd);
  const inspections = inspectStagedTasksFiles(cwd, staged);
  const result = validateStagedOpenSpecTaskCommits(commitMessage, inspections);
  if (!result.ok) {
    const allErrors = result.errors;
    process.stderr.write(
      [
        'OpenSpec task commit guard failed:',
        ...allErrors,
        '',
        'Mark [x] only after owner-approved commit; subject must match tasks.md **Commit:** line.',
      ].join('\n'),
    );
    return 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(runCommitMsgCheck(process.argv));
}
