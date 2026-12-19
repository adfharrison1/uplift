---
name: uplift-review-gates
description: Use when proposing, implementing, reviewing or preparing to archive Uplift work, or when delivery findings and document edits need adjudication before owner approval.
---

# Uplift delivery review gates

Read the [delivery procedure](references/delivery.md) for scoped commits, optional proposals and compact evidence. Read [subagent reviewer model fallback](references/subagent-reviewer-models.md) before launching reviewers. Apply [document integrity](references/document-integrity.md) when editing guidance. Use [root-and-branch-review](../root-and-branch-review/SKILL.md) for periodic whole-project review.

Inspect the tree before editing and preserve unrelated work. Apply the [base delivery policy](../../../AGENTS.md#worktree-and-documentation-policy) to the exact candidate. Give each independent reviewer an owned scope, evidence paths and a distinct lens. Keep initial reports independent and use waves when slots are limited.

## G1–G6 evidence record

Record each gate as verified, not applicable with reason, or unverified with the missing evidence. These axes augment the review counts; they are not six replacement reviewers.

| Gate                     | Required record                                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1 Consumer trace        | Actual entry point → producer → call sites → consumer → observable result. Persistence, logging and pipeline scenarios end at that consumer. Producer-only tests leave the scenario unverified. |
| G2 Trust boundary        | Untrusted inputs, authority, validation, confinement and rejected-input outcomes. Named adversarial axis.                                                                                       |
| G3 Hot-path cost         | Frequency, scale, allocations, algorithmic cost and measured limits on the target hardware. Named performance axis.                                                                             |
| G4 Failure containment   | Failure injection, preserved state, recovery, continued operation and visible errors. Named adversarial axis.                                                                                   |
| G5 Defect reconciliation | Every finding's disposition, fixing owner and retained fix/test/independent-review evidence; reconciliation result.                                                                             |
| G6 Scenario traceability | Every spec scenario → named test or explicit manual evidence → actual result. Unsupported or unrun evidence stays unverified.                                                                   |

Check findings against source. For changed behavior, check retained contracts and update the relevant canonical guidance with the code. Fix verified in-scope issues and rerun affected checks. Retain disagreements, rejection reasons and deferred ownership.
