# Task 5.1 — root guide trim and config wording

The owner approved committing this task separately after the reviewer-policy change. Implementation is prepared for that approved commit. The approved, still-uncommitted sequence revision is preserved alongside this task and included in its review scope; no completed task or intended commit subject is changed.

## Scope and measurements

- Root `AGENTS.md`: 1,049 → 1,024 whitespace-delimited words, exactly 25 removed. Only five prose paragraphs change. This satisfies the task's at-most-1,025 ceiling and leaves 26 words below the root 1,050 ceiling for the future skill link.
- `openspec/config.yaml`: only `Root AGENTS links all ten workflows.` → `Root AGENTS links every project workflow.` Its context remains 718 words, below 1,500. The proposal rule is not added here; it stays in task 4.4.
- No runtime capability, source code, dependency, test, scoped guide or root README behavior claim changes. Related README updates are not needed for a wording-only trim. No new tests mirror the prose; the existing documentation truth checks are the actual consumer.

## Paragraph-level no-loss map

| Original anchor | Revised anchor / retained meaning | Words before → after |
| --- | --- | --- |
| `Uplift is a local, offline-capable covert civilization simulation` | Same genre, offline/local scope, Banks/Saberhagen inspiration, 2019 Intel Core i7 MacBook Pro / 16 GB / 60 FPS target, zero runtime/test cloud inference or API keys, linked design intent/future systems and shipped-guide scope. Target joins the first sentence; “cover” replaces “describe.” | 56 → 51 |
| `Use the default checkout for OpenSpec apply.` | Default checkout retained; worktree creation/switching still requires the owner's request. Pre-edit tree inspection and preservation of unrelated changes remain explicit. | 28 → 25 |
| `Read the target section's AGENTS before editing.` | Read scoped AGENTS before edits; update README and AGENTS for changed capabilities; canonical homes for shipped guidance/planned design/ordered work/review dispositions; read notes and inbox before proposals; preserve owner wording/unresolved inbox; execute the same document-integrity procedure for moves/cuts. | 55 → 51 |
| `Run npm run verify after every task.` | Same mandatory command/cadence; concurrent format/lint/types and one architecture/unit Vitest process; four PASS/FAIL summaries, wait for all checks, grouped failures; 1 MiB per-check captured-output cap, process-tree termination on overflow/interruption, forced escalation after 500 ms; measured rather than wall-clock-asserted timing; loopback permission. | 72 → 65 |
| `Project skills live in .agents/skills/, never .cursor/skills/.` | Same allowed/forbidden directories; read relevant skill before use; three proposal / two task / six delivery reviewers; read the same canonical model/harness policy before reviewer launch. Both policy links remain. | 37 → 31 |

Every other paragraph, all tables and the complete skill list remain verbatim. Automated comparisons verify identical link-target sequences and inline-code commands/identifiers. The dependency table, strict TypeScript/zero-any/determinism rules, pack ownership, epoch equivalence, shipped consumers, logging/save limitations, verification/archive/defect contracts, owner approval and push restrictions are untouched. No meaning is relocated to a new home.

The config edit removes a brittle count while keeping the obligation to link every project workflow. All other context and rules bytes are retained. No config context is cut or restructured.

## Authority and navigation

The canonical home stays the root agent guide, with future skill details in the existing workflow skills. DESIGN_NOTES status/fact-home/dispositions, design navigation, roadmap and inbox are checked unchanged because no game feature, owner design decision or ordered change is introduced by the trim. The previously approved sequence edits remain under the active change's proposal/design/spec/tasks and append-only finding supplement. Root and config budgets are measured above, not inferred from source formatting.

## Verification and G1–G6

- `npx vitest run tests/architecture/docs_truth.test.ts`: 17 passed, 7.08 s observed on the initial trim; final full verification includes the retained document-integrity wording. Measurements are not assertions.
- `npm run verify`: PASS for format (2,315 ms), lint (3,573 ms), typecheck (3,341 ms) and tests (53,079 ms).
- Strict OpenSpec validation: passed without warnings, including the approved sequence revision.
- `npm run defects -- reconcile --check`: ok, 25 active / 59 resolved.
- `git diff --check`: clean.
- `npm run apply:checkpoint -- 05d-reference-driven-agent-playtesting 5.1`: next task 5.1; required subject `docs: condense the root agent guide`.

| Gate | Record |
| --- | --- |
| G1 consumer | Root guide/config → existing documentation truth checks (actual paths, commands, budgets, current documentation contracts) → passing targeted verification. CLI apply checkpoint selects 5.1 with the unchanged required subject. Human agent compliance cannot be proved by a string comparison. |
| G2 trust | Named axis: loss or weakening of an authorization boundary. Default-checkout/owner-worktree-request, task/archive approval, immutable evidence, checked ledger commands and no-push rules remain. No new input parser or authority is introduced. |
| G3 cost | Documentation-only. No frame-loop or runtime cost; existing targeted test duration above is measured. |
| G4 containment | Named axis: accidentally removed operational recovery/failure limits. Process-tree/output/timeout escalation, interrupted archive recovery, proof/receipt semantics and storage caveats are retained; no runtime failure behavior changes. |
| G5 reconciliation | No new code defect; fidelity/coherence dispositions and failed reviewer launches are retained in the paired review record. Reconciliation is run at the checkpoint. |
| G6 traceability | Task reduction/ceiling → measured 1,049→1,024; retained instructions → five-paragraph map and untouched-paragraph/link/code comparisons; config count wording and <1,500 budget → exact replacement and parsed context count 718; navigation/command references → existing docs-truth suite. |

## Reviews and commit boundary

[Paired review record](task-5.1-reviews.md) retains the initial failed launches and primary adjudication, followed by two successful independent, context-isolated parent-inherited reviews under the policy committed as `2143b16`. Both passed with no findings after inspecting the actual guide/config and approved planning diffs, without consulting earlier conclusions. The original independence gap is closed for this commit scope. The owner approved the task and previously approved sequence revision; final verification precedes their separate task commit. Implementation of 5.2 has not started, and nothing is pushed.


## Supplementary independent-review checkpoint

Two fresh slots each failed on the unavailable pinned first choice, then successfully inherited the parent model/reasoning with `fork_turns: "none"`. `/root/task51_real_fidelity` and `/root/task51_real_coherence` independently passed the task and sequence diffs with no findings. The harness does not expose their exact model/reasoning identities. These are actual independent judgments, not primary substitution; their briefs/results/limits and retained earlier failures are in the paired record. The completed-block/id/state/subject comparisons were checked before the approved 5.1 completion mark; that single mark belongs in its matching commit.
