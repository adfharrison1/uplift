---
name: openspec-apply-change
description: Implement tasks from an OpenSpec change. Use when the user wants to start implementing, continue implementation, or work through tasks. Also use when the user says "openspec apply", "opsx apply", or "openspec implement".
allowed-tools: Bash(openspec:*)
license: MIT
compatibility: Requires openspec CLI.
metadata:
  author: openspec
  version: '1.0'
  generatedBy: '2.2.0'
---

Implement tasks from an OpenSpec change.

**Uplift delivery gates:** Read [uplift-review-gates](../uplift-review-gates/SKILL.md) before implementation. Its current size rule, model-agnostic briefs and 3/2/6 review checkpoints govern delivery. Read [subagent reviewer model fallback](../uplift-review-gates/references/subagent-reviewer-models.md) before dispatching task reviewers. For each task, verify, obtain two independent reviews, adjudicate findings and complete G1–G6, then pause for owner approval before its commit. Only after approval and the verified commit mark its checkbox complete and refresh progress. The generic loop below does not bypass this checkpoint. Use the checked `npm run defects -- add`, `transition`, `update` and `reopen` commands with expected revisions to retain findings and evidence; run `npm run defects -- reconcile --check` at each task checkpoint. The bootstrap inventory applies only when those commands are unavailable. Consolidate the compact evidence package before recording verification digests; keep referenced files immutable under the review-gates retention policy. All tasks done still requires six independent delivery reviews before archive. Preserve this signpost and the default-worktree policy when regenerating the skill.

**Uplift worktree policy:** Implement in the project's default worktree (the primary checkout). Do not create or switch to an isolated worktree unless the user explicitly requests it. This project policy takes precedence over generic worktree-isolation guidance. Check the working tree before editing and preserve unrelated local changes.

**Store selection:** If the user names a store (a store is a standalone OpenSpec repo registered on this machine) or the work lives in one, run `openspec store list --json` to discover registered store ids, then pass `--store <id>` on the commands that read or write specs and changes (`new change`, `status`, `instructions`, `list`, `show`, `validate`, `archive`, `doctor`, `context`, `schemas`, `view`). Once selected, treat `--store <id>` as sticky for the rest of the workflow. Every unscoped example of those commands below is shorthand: before running it, append the flag. For example, run `openspec status --change "<name>" --json --store "<id>"`, not the unscoped form shown below. Other commands do not take the flag. Hints printed by commands already carry the flag; keep it on follow-ups. Without a store, commands act on the nearest local `openspec/` root.

**Project check:** These steps expect a project that already uses OpenSpec. Before the first step that writes anything (`new change`, `archive`, `sync specs`, or authoring an artifact file), confirm the project has a root: run `openspec list --json` (with `--store <id>` when a store is selected, since the store is then the root) and read `root`. A root object means the project is set up. `"root": null` means it is not - there is no `openspec/` directory here, and a write such as `openspec new change` would create one as a side effect. The command also exits non-zero, which is that answer rather than a broken CLI, so read the JSON instead of retrying or working around it.

One `"root": null` is not about setup: when a `status` error message starts with `Declared in` or `Invalid store declaration in` and names this project's `openspec/config.yaml` (or `config.yml`), the project does use OpenSpec through a store it declares, which this machine cannot resolve (the store is not registered, or the `store:` line is malformed). Do not treat it as uninitialized and skip the branches below: stop before writing and show the user that error's `message` and `fix`.

Otherwise, with no root, what happens next depends on how this workflow was reached:

- **Auto-selected**: you chose this workflow yourself, without the user naming OpenSpec, naming this skill, or running its slash command. Stop using OpenSpec and answer the request normally, as you would with no OpenSpec installed. Do not ask them to set anything up and do not mention OpenSpec setup.
- **Explicit OpenSpec request**: the user named OpenSpec, named this skill, or ran its slash command. Stop before writing and ask how to proceed: set this project up (`openspec init`), target a store they already have (`--store <id>`), or continue without OpenSpec for this request. Wait for their answer.

In both branches, never create the root as a side effect: do not run `openspec init` until the user asks for it, do not hand-create `openspec/` files, and do not let a command create it.

**Input**: Optionally specify a change name (e.g., `$openspec-apply-change (Codex) or /openspec-apply-change (other agents) add-auth`). If omitted, check if it can be inferred from conversation context. If vague or ambiguous you MUST prompt for available changes.

**Steps**

1. **Select the change**

   If a name is provided, use it. Otherwise:
   - Infer from conversation context if the user mentioned a change
   - Auto-select if only one active change exists
   - If ambiguous, run `openspec list --json` to get available changes and ask the user to select one

   Always announce: "Using change: <name>" and how to override (e.g., `$openspec-apply-change (Codex) or /openspec-apply-change (other agents) <other>`).

2. **Check status to understand the schema**

   ```bash
   openspec status --change "<name>" --json
   ```

   Parse the JSON to understand:
   - `schemaName`: The workflow being used (e.g., "spec-driven")
   - `planningHome`, `changeRoot`, and `actionContext`: planning scope and edit constraints
   - Which artifact contains the tasks (typically "tasks" for spec-driven, check status for others)

3. **Get apply instructions**

   ```bash
   openspec instructions apply --change "<name>" --json
   ```

   This returns:
   - `contextFiles`: artifact ID -> array of concrete file paths (varies by schema - could be proposal/specs/design/tasks or spec/tests/implementation/docs)
   - Progress (total, complete, remaining)
   - Task list with status, source path, and source line
   - Dynamic instruction based on current state
   - Optional `context`: current required project instruction input from the selected root
   - Optional `operationGuidance`: current advisory guidance for apply
   - `missingArtifacts` (when present): required artifact ids with no output

   **Handle states:**
   - If `state: "blocked"`: show the message and pause implementation.
     - If `missingArtifacts` is non-empty: suggest completing the missing artifacts. Run `openspec status --change "<name>" --json`, select the next `ready` artifact (not `skipped` or `blocked`), and use `openspec instructions "<artifact-id>" --change "<name>" --json` for its rules and template. Keep the selected `--store <id>` on both commands.
     - Otherwise, follow the CLI instruction to create or repair the schema-configured tracking file from existing planning artifacts. Do not assume another artifact is ready or start implementation while blocked.
   - If `state: "all_done"`: report that all tracked tasks are complete and suggest review or verification as appropriate before archiving
   - Otherwise: proceed to implementation

   Treat `context` as a required prompt-level input. Read and consider it, and
   apply relevant project facts, conventions, and constraints while implementing.
   Treat `operationGuidance` as optional additive advice. Read and consider every
   entry, and follow entries that are applicable and compatible with the built-in
   workflow.

   Keep both fields separate from CLI-returned state, missing artifacts, tasks,
   progress, `contextFiles`, and the built-in `instruction`. They are not
   evidence of task completion, do not replace the built-in instruction, and do
   not permit bypassing a blocked state. If context conflicts with the built-in
   instruction, an explicit user choice, or a CLI-controlled value, report the
   conflict and preserve the controlling value. If guidance is inapplicable or
   conflicts with those controlling inputs, do not follow it and explain why.
   These are prompt-level behavior contracts, not enforceable checks.

4. **Read context files**

   Read every file path listed under `contextFiles` from the apply instructions output.
   The files depend on the schema being used:
   - **spec-driven**: proposal, specs, design, tasks
   - Other schemas: follow the contextFiles from CLI output

   Do not copy `context` or `operationGuidance` verbatim into implementation
   files or planning artifacts unless the user separately asks for that content.

5. **Show current progress**

   Display:
   - Schema being used
   - Progress: "N/M tasks complete"
   - Remaining tasks overview
   - Dynamic instruction from CLI

6. **Implement one pending task per cycle (Uplift — continue across sessions until blocked or delivered)**

   **One checkbox task per cycle.** Do not chain commits or checkboxes.

   For the **single active** pending task:
   - Announce task id and summary from `tasks.md`
   - Before editing, confirm the checkbox at `sourcePath` and `line` still matches; if not, rerun apply instructions
   - Implement only that task’s scope; keep changes minimal
   - Run task **Verify** steps, `npm run verify`, and `npm run defects -- reconcile --check` when listed
   - Obtain **two** independent task reviews; read [subagent-reviewer-models.md](../uplift-review-gates/references/subagent-reviewer-models.md) before dispatch
   - Adjudicate findings; run `npm run apply:checkpoint -- <change-id> [task-id]` and paste output
   - Emit **`## Task approval package`** (see [.cursor/rules/openspec-apply-task-gates.mdc](../../../.cursor/rules/openspec-apply-task-gates.mdc)) and **stop**
   - **After owner approval only:** one `git commit` whose **first line** matches the task **Commit:** subject; include `tasks.md` `- [ ]` → `- [x]` for that task only; Husky commit-msg enforces subject match
   - Rerun apply instructions; report progress; **do not** start the next task until the owner agrees in a **new** message

   **Pause (do not commit) if:**
   - Task is unclear → ask for clarification
   - Implementation reveals a design issue → suggest updating artifacts
   - Scope exceeds the task → surface and ask
   - Verify, defects reconcile, or either review slot fails → fix or report
   - Error, blocker, or user interrupt

7. **On completion or pause, show status**

   Display:
   - Tasks completed **committed** this session (not merely implemented)
   - Overall progress: "N/M tasks complete"
   - If all tasks are `[x]` and committed: suggest archive prep (six delivery reviews still required)
   - If paused: explain why and wait

**Output During Implementation (one task — then stop)**

```
## Implementing: <change-name> (schema: <schema-name>)

Working on task 3/7: <task description>
[...implementation only for task 3...]
✓ Verify green; reviews complete

## Task approval package
(...template from openspec-apply-task-gates.mdc...)

(waiting for owner — no commit in this turn)
```

**Output On Completion**

```
## Implementation Complete

**Change:** <change-name>
**Schema:** <schema-name>
**Progress:** 7/7 tasks complete ✓

### Completed This Session
- [x] Task 1
- [x] Task 2
...

All tracked tasks are complete. Review or verify the change as appropriate
before archiving. You can archive this change with `$openspec-archive-change (Codex) or /openspec-archive-change (other agents)`.
```

**Output On Pause (Issue Encountered)**

```
## Implementation Paused

**Change:** <change-name>
**Schema:** <schema-name>
**Progress:** 4/7 tasks complete

### Issue Encountered
<description of the issue>

**Options:**
1. <option 1>
2. <option 2>
3. Other approach

What would you like to do?
```

**Uplift task boundary:** Steps 6–7 above are authoritative. Never use generic “keep going” wording to chain commits, skip **Task approval package**, or mark `[x]` before the approved commit.

**Guardrails**

- Repeat step 6 for the next task only after the owner approves the prior commit in a **later** message
- Always read context files before starting (from the apply instructions output)
- If task is ambiguous, pause and ask before implementing
- If implementation reveals issues, pause and suggest artifact updates
- Keep code changes minimal and scoped to each task
- **Do not** `git commit` in the same assistant turn as the last edit for that task unless the owner quoted the exact **Commit:** subject from your approval package
- Pause on errors, blockers, or unclear requirements - don't guess
- When a task needs work beyond what the spec describes, surface the added scope and pause - never silently narrow, defer, or simplify away specified behavior
- Only mark `- [x]` in the **same commit** as the approved task work, after behavior is fully implemented
- Use contextFiles from CLI output, don't assume specific file names
- Use each task's sourcePath and line to update its exact checkbox
- Do not use context or operation guidance as proof that a task is complete
- Apply relevant project context; report conflicts with controlling workflow inputs
- Consider every guidance entry; explain any inapplicable or conflicting advice
- Do not copy runtime context or operation guidance into implementation files or planning artifacts
- Preserve CLI-controlled blocked/ready/all-done behavior and completion criteria

**Fluid Workflow Integration**

This skill supports the "actions on a change" model:

- **Can be invoked anytime**: Before all artifacts are done (if tasks exist), after partial implementation, interleaved with other actions
- **Allows artifact updates**: If implementation reveals design issues, suggest updating artifacts - not phase-locked, work fluidly
