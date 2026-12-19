# Subagent reviewer model fallback (canonical)

**Read this file before launching any review subagent** (proposal audit, task review, delivery review, document-integrity pass, root-and-branch scout, or design-notes perspective). Other guides state review **counts** and **lenses** only; **model slugs, fallback order, concurrency, and dispatch** live here alone. Do not duplicate slug lists elsewhere.

## Briefs

Use a **high reasoning, medium-to-high model** brief: owned scope, evidence paths, and a distinct lens. The Codex parent-session fallback below inherits the parent's model and reasoning setting instead; keep the same scope, evidence and lens. Independent reviewers must not see each other's conclusions before submitting.

## Fallback order (per lens slot)

Use the list for the framework you are running in. Each slot advances through that list **top to bottom** until one run succeeds. Do not mix lists or borrow a slug from another framework.

### For Cursor framework and agents

1. `claude-4.5-haiku-thinking`
2. `composer-2.5-fast`
3. `cursor-grok-4.6-high-fast`

### For Claude framework and agents

Claude Code and other Claude Agent harnesses use the Agent tool's `model` values:

1. `sonnet`

There is no fallback step for Claude.

### For Codex framework and agents

1. `GPT-5.6-Sol`
2. **Whichever model the parent session is using**, with the parent's reasoning setting.

The parent session is the final Codex fallback, not a pinned model name. In Codex `spawn_agent`, omit both `model` and `reasoning_effort` to inherit them, and set `fork_turns: "none"` to isolate the review context. Supply a self-contained brief and evidence paths without other reviewers' conclusions. Do not substitute a guessed slug or pin the parent's current model in this file. This launches a separate reviewer; it does not authorize the parent to replace an independent review.

### Per-slot dispatch

For one lens (one brief):

1. Launch one **new** subagent using the slot's current step (start at step 1): set `model` to its listed slug, or inherit the parent for the final Codex fallback as described above.
2. On success, record the model choice and reasoning setting (including inheritance when used) and stop the chain for that slot.
3. On failure—quota or usage limit (e.g. harness “Other Models usage limit”), unavailable model, launch error, empty output, or failed run—launch a **new** subagent with the **same** brief and the **next fallback step**. **Do not** retry the same step for that slot.
4. **Do not** use `resume` (or any follow-up on the failed subagent id) to change models.
5. Only after **every fallback step**, including Codex's parent-session fallback, fails for that slot, the primary agent records the full failure chain and can adjudicate available evidence. If policy requires independent judgment, leave the slot unverified until an independent reviewer supplies it.

Within one slot, fallback is **sequential** (one model at a time). **Parallelism is across slots**, not across fallback steps.

**Task checkpoint:** two lenses → two slots → at most **two** subagents in flight (not four, not two passes on the same lens). If both slots fail at step 1, each slot independently launches step 2 (e.g. two new `composer-2.5-fast` agents in Cursor, or two new parent-inheriting agents in Codex—not another step-1 wave, not `resume`). In Claude, a step-1 failure ends that slot's chain; in Codex, the chain ends only after the parent-session fallback also fails.

## Required counts and concurrency

| Checkpoint                                                            | Independent reviews required                                                                                    | In flight at once                                                                  |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Live OpenSpec proposal ([delivery procedure](delivery.md) § proposal) | **3** auditors (distinct lenses)                                                                                | **3**, or smaller **waves** whose sizes sum to 3 when the harness caps parallelism |
| Each live OpenSpec implementation task                                | **2** reviewers (correctness/edges/performance; architecture/spec/types/coverage)                               | **2** (exactly one subagent per lens)                                              |
| Live OpenSpec delivery before archive                                 | **6** reviewers (adversarial; architecture/adherence; performance; testing; logic/simulation; design coherence) | **Up to 6**, or **waves** whose sizes sum to 6                                     |
| Document integrity (paired fidelity/coherence)                        | **2**                                                                                                           | **2**                                                                              |
| Root-and-branch slice scouts                                          | **2 or 3** per slice ([root-and-branch-review](../../root-and-branch-review/SKILL.md))                          | Match the slice brief count per wave                                               |
| uplift-design-notes research                                          | **3** perspectives, then **2** integrity reviewers                                                              | Match each phase’s count                                                           |

After cutover, use the replacement counts in [root AGENTS](../../../../AGENTS.md#worktree-and-documentation-policy). Keep the six substantive dimensions, G1–G6, and independent first reports. Preserve distinct specialist procedures in this table.

Rules:

- **One slot = one lens = one brief.** Do not launch a second subagent for the same lens until that lens’s fallback chain finishes (success or every fallback step exhausted).
- **In-flight cap = required count for that wave** (e.g. task checkpoint: **two** reviewers, not four).
- **Waves:** when parallelism is limited, start the next wave only after the prior wave’s slots complete. Waves reduce concurrency; they do not reduce the total review count.

Record which model slug and reasoning setting completed each review in task or delivery evidence. For inherited Codex reviewers, record that inheritance was used and the parent model/reasoning when known; do not invent a model identity the harness has not exposed.

## Anti-patterns

| Mistake                                                          | Do instead                                  |
| ---------------------------------------------------------------- | ------------------------------------------- |
| Same slug twice for one lens after quota/limit failure           | New subagent; same brief; **next** slug     |
| `resume` with a different `model`                                | New subagent; next slug                     |
| Extra task reviewers or duplicate lenses “for backup”            | Exactly two lenses; each runs its own chain |
| Primary self-review before steps 1–3 are exhausted for that slot | Run the full chain; then record failures    |

## Scope

Applies to uplift-review-gates, OpenSpec apply/propose/archive, root-and-branch-review, and uplift-design-notes whenever subagents carry review briefs. The primary agent adjudicates findings. After exhausting a fallback chain, record any required independent slot as unverified until an independent reviewer completes it.
