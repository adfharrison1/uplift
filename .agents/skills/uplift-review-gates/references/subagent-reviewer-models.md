# Subagent reviewer model fallback

Independent proposal auditors, task reviewers, delivery reviewers, document-integrity passes, and root-and-branch scouts are **high reasoning, medium-to-high model** briefs. When the harness launches them through the Task subagent (or an equivalent subagent), use this **fixed fallback order** until a dispatch succeeds and returns a completed report.

## Fallback order

1. `claude-4.5-haiku-thinking`
2. `composer-2.5-fast`
3. `cursor-grok-4.6-high-fast`

## Retry rules

- On quota, usage-limit, unavailable-model, or launch errors, **immediately** retry the **same** brief with the **next** model in the list. Do not skip models or collapse to primary-agent self-review until all three fail for that review slot.
- Record which model slug completed each review in task or delivery evidence (logical reviewer ids in manifests may stay descriptive; the evidence record must name the model that ran).
- Limited concurrent slots still require the full review **count**; use waves, not fewer reviewers.

## Scope

Applies to uplift-review-gates, OpenSpec apply/propose/archive delivery steps, root-and-branch-review dispatches, and uplift-design-notes integrity reviews whenever a subagent is used. Primary-agent review is allowed only after documented exhaustion of this list for that slot, with failures summarized in the checkpoint package.
