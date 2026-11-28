# Subagent reviewer model fallback (canonical)

**Read this file before launching any review subagent** (proposal audit, task review, delivery review, document-integrity pass, root-and-branch scout, or design-notes perspective). Other project guides state review **counts** and **lenses** only; **model slugs, fallback order, concurrency, and automatic retry** live here alone. Do not restate them elsewhere.

## Brief capability

Every dispatch uses a **high reasoning, medium-to-high model** brief: owned scope, evidence paths, and a distinct lens. Independent reviewers must not see each other's conclusions before submitting.

## Fallback order (mandatory per slot)

1. `claude-4.5-haiku-thinking`
2. `composer-2.5-fast`
3. `cursor-grok-4.6-high-fast`

On quota, usage-limit, unavailable-model, launch error, or empty/failed run: **automatically** retry the **identical** brief with the **next** model. Do not ask the owner between attempts. Do not substitute primary-agent self-review for that slot until all three models fail; then record the failure chain in checkpoint evidence.

Do **not** run multiple models in parallel for one slot. Fallback is **sequential only**.

## Required counts and concurrency

| Checkpoint                                              | Independent reviews required                                                                                    | In flight at once                                                                  |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Proposal ([delivery procedure](delivery.md) § proposal) | **3** auditors (distinct lenses)                                                                                | **3**, or smaller **waves** whose sizes sum to 3 when the harness caps parallelism |
| Each implementation task                                | **2** reviewers (correctness/edges/performance; architecture/spec/types/coverage)                               | **2** (exactly one subagent per lens)                                              |
| Delivery before archive                                 | **6** reviewers (adversarial; architecture/adherence; performance; testing; logic/simulation; design coherence) | **Up to 6**, or **waves** whose sizes sum to 6                                     |
| Document integrity (paired fidelity/coherence)          | **2**                                                                                                           | **2**                                                                              |
| Root-and-branch slice scouts                            | **2 or 3** per slice ([root-and-branch-review](../../root-and-branch-review/SKILL.md))                          | Match the slice brief count per wave                                               |
| uplift-design-notes research                            | **3** perspectives, then **2** integrity reviewers                                                              | Match each phase’s count                                                           |

Rules:

- **One slot = one lens = one brief.** Never launch a second subagent for the same lens until the fallback chain for that lens finishes (success or all three models failed).
- **In-flight cap = required count for that wave** when the harness allows it (e.g. task checkpoint: **two** reviewers, not four).
- **Waves:** when parallelism is limited, run the next group only after the prior wave’s slots are filled. Waves reduce concurrency; they do not reduce the total review count.

Record which model slug completed each review in task or delivery evidence.

## Scope

Applies to uplift-review-gates, OpenSpec apply/propose/archive, root-and-branch-review, and uplift-design-notes whenever subagents carry review briefs. Primary-agent adjudication of findings is normal; primary-agent **replacement** of a failed subagent slot is not, until the fallback chain fails for that slot.
