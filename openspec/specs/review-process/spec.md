# review-process Specification

## Purpose
Keep delivery and periodic reviews reproducible, evidence-backed and faithful to the owner's decisions without weakening existing review gates.

## Requirements

### Requirement: Delivery review gates preserve independent scrutiny

The workflow SHALL require three proposal auditors, two independent reviewers per implementation task and six delivery reviewers before archive. Briefs SHALL specify high reasoning, medium-to-high model. Subagent dispatches for those reviewers SHALL follow the canonical policy in `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md`, including automatic model fallback on launch failure. Verified findings SHALL be addressed before the corresponding approval checkpoint.

#### Scenario: Proposal and task reviews

- **WHEN** a proposal or implementation task is ready for approval
- **THEN** the workflow SHALL obtain its required independent reviews, verify findings against evidence, record their dispositions and run the applicable validation before requesting approval

#### Scenario: Subagent reviewer quota or launch failure

- **WHEN** a subagent reviewer dispatch fails because of quota, usage limits, or an unavailable model
- **THEN** the workflow SHALL retry the same brief with the next model in the canonical fallback order in `subagent-reviewer-models.md`
- **AND** the workflow SHALL record which model completed each successful review in the checkpoint evidence

#### Scenario: Final delivery review

- **WHEN** all tasks are delivered
- **THEN** adversarial, architecture, performance, testing, simulation-logic and design-coherence reviewers SHALL review the delivered change before archive, with bounded concurrency if the harness has fewer than six slots

### Requirement: Review axes include consumers and maintained defects

Reviews SHALL cover end-to-end consumer traces, trust boundaries, hot-path cost, failure containment, defect reconciliation and scenario-to-test evidence in addition to existing axes. Persistence, logging and pipeline requirements SHALL end at an observable consumer; findings contradicting archived SHALL requirements SHALL require a MODIFIED delta.

#### Scenario: A pipeline stops before its consumer

- **WHEN** tests cover a producer but no evidence establishes the intended consumer outcome
- **THEN** the reviewer SHALL report the gap and the delivery record SHALL not represent that scenario as verified

#### Scenario: A verified defect remains owned by the delivered change

- **WHEN** a task or closing review changes a defect's disposition
- **THEN** the workflow SHALL update it through the checked ledger command and run reconciliation before approval

### Requirement: Atomic delivery uses the project checkout

The workflow SHALL use the default worktree unless the owner requests isolation. Each task SHALL produce one green reviewable commit touching at most three source or tooling files plus tests, with related documentation included. Changes over eight tasks or three runtime layers SHALL justify their scope or split; one closing review task SHALL record unplanned fixes.

#### Scenario: Existing unrelated edits

- **WHEN** implementation starts with unrelated working-tree changes
- **THEN** it SHALL preserve them, scope staging to the task and retain the per-task approval checkpoint without creating an isolated worktree

### Requirement: Periodic reviews retain the adjudication process

The periodic review skill SHALL preserve baseline inspection, slices 0–7, independent scouts, blind challenges of findings and recommendations, quote verification, owner checkpoints, written rulings and rejected decisions. It SHALL retain content batches followed by a separate no-loss restructure, and SHALL propose only the next roadmap change.

#### Scenario: Prior review and repeated challenges

- **WHEN** a periodic review begins
- **THEN** it SHALL reconcile prior accepted findings and owner pillars, use two or three independent scouts per slice, and obtain at least two blind reviews of each finding and recommendation plus a third for critical or roadmap-changing items

#### Scenario: Synthesis approval

- **WHEN** the review reaches synthesis
- **THEN** it SHALL follow revise, four-auditor re-audit, written rulings, revise, two-auditor final gate and binding punch list before applying approved batches

### Requirement: Quote verification is portable and fails closed

The quote checker SHALL validate complete source quotations against explicit repository-relative paths and line ranges, return nonzero for malformed or mismatched evidence and reject paths outside the selected repository. Command evidence SHALL be reported as requiring human verification and SHALL never be executed.

#### Scenario: Matching prefix with false remaining lines

- **WHEN** only the first line of a multiline quotation matches
- **THEN** validation SHALL fail and identify the mismatched evidence

#### Scenario: Relocated checkout and unsafe evidence

- **WHEN** the checker runs in a relocated checkout with missing files, invalid ranges or escaping paths
- **THEN** it SHALL use the selected root without hardcoded home paths and reject invalid evidence without executing embedded commands

### Requirement: Proposals classify their agent-workflow impact

Every active proposal SHALL contain an "Agent workflow impact" section that uses one of four classes:

- not affected, with a concrete reason;
- compatible, with named evidence;
- modified, with skill, contract, matrix and test updates in the same change;
- unverified.

The trigger SHALL be whether the change can alter what an agent can perceive, identify, control, reproduce, compare or modify.

#### Scenario: A change with no agent-facing surface

- **WHEN** a proposal changes only a domain reducer that no rendered state, control or contract field reads
- **THEN** it SHALL record not affected with that reason, and its proposal audit SHALL check the reason

#### Scenario: An unverified impact blocks progress

- **WHEN** an active change's proposal classifies its impact unverified and one of its tasks is marked complete
- **THEN** architecture verification SHALL fail and name the change

#### Scenario: A proposal omits the classification

- **WHEN** an active change's proposal has no agent-workflow impact section with one of the four classes
- **THEN** architecture verification SHALL fail and name the change

#### Scenario: A new system fits no matrix surface

- **WHEN** a proposal introduces a system that no maintenance-matrix surface covers
- **THEN** it SHALL classify the impact modified and add the surface, its path globs, its checks and its canary in the same change

### Requirement: Visual work cites owner picks or asks for one

A proposal or task that changes presentation for look or feel SHALL cite the current look-library entries it works toward, or SHALL plan an owner-judged round before its approval checkpoint. An agent's own aesthetic judgement SHALL NOT be recorded as owner direction. A pick recorded as a preference among options SHALL NOT be cited as a requirement until a single-variable round confirms it.

#### Scenario: A look change with no library entry

- **WHEN** a task changes material shading and no current look-library entry covers it
- **THEN** the task SHALL include a judge round, and its checkpoint SHALL present the owner's pick
