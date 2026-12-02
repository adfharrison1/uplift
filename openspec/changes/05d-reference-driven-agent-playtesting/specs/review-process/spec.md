# Spec Delta

## ADDED Requirements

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
