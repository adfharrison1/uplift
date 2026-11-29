# Spec Delta

## ADDED Requirements

### Requirement: Kinematics step mode context

The domain locomotion engine SHALL advance each entity through explicit per-frame modes—**commit** (waypoint arrival and path dequeue), **steer** (segment integration and yaw), and **presence** (same-space separation)—behind a shared step context object passed into `stepKinematics`, preserving existing pause, zero-`dt`, and invalid-`dt` behavior.

#### Scenario: Mode order within one entity step

- **WHEN** an entity in `cognitivePhase === 'moving'` has a non-empty `activePath` and receives a positive finite `dtSeconds` while unpaused
- **THEN** `stepKinematics` SHALL run commit, steer, and presence hooks in a documented fixed order for that entity before writing the updated `EntitySimulationState`, and SHALL produce the same arrival ordering as the pre-refactor engine for golden proving-slice fixtures

#### Scenario: Pause and invalid dt unchanged

- **WHEN** `stepKinematics` is called with `state.paused === true`, `dtSeconds === 0`, or non-finite or negative `dtSeconds`
- **THEN** the mode context SHALL NOT mutate entity positions, paths, or phases beyond the existing freeze and `RangeError` contract

### Requirement: Locomotion transition outcomes

The domain layer SHALL emit `LocomotionTransitionEvent` records alongside `WaypointArrivalEvent` when a hop completes, is blocked, or is interrupted, each carrying `outcome` (`Arrived`, `Blocked`, or `Interrupted`), `residualDtSeconds`, and an optional `behaviourId` when the active behavior module supplies one.

#### Scenario: Arrived outcome on terminal snap

- **WHEN** an entity consumes the final hop of `activePath` and enters dwell handling
- **THEN** the step result SHALL include a `LocomotionTransitionEvent` with `outcome: Arrived` and `residualDtSeconds` reflecting unused frame time after the snap

#### Scenario: Blocked outcome when path cannot advance

- **WHEN** truncation or planner blockage leaves the entity unable to reach the next target while still nominally `moving`
- **THEN** the engine SHALL emit `outcome: Blocked` and SHALL transition the entity to a documented non-silent phase (`idle`, `performing_dwell`, or `awaiting_trigger`) according to the blocked-hop scenario in the waypoint spec

#### Scenario: Blocked outcome after portal truncation

- **WHEN** path truncation removes the remaining hops because a portal closed or barred while the entity still faces the threshold
- **THEN** the next kinematics step for that entity SHALL emit exactly one `LocomotionTransitionEvent` with `outcome: Blocked`

#### Scenario: Interrupted outcome on replan cut

- **WHEN** a successful `move_entity_to_waypoint` replaces `activePath` before the entity reaches the next target
- **THEN** the next kinematics step SHALL emit exactly one `outcome: Interrupted` for the replaced hop and SHALL NOT emit another interrupted event while the new path remains unchanged

### Requirement: Shared cognitive phase transition helper

Cognitive phase changes inside `stepKinematics` SHALL pass through a single pure helper that records `CognitivePhaseTransitionEvent`s, carries leftover seconds across transitions, and replaces ad hoc phase writes scattered through `advanceEntityPath` and dwell entry.

#### Scenario: Deliberating to moving uses the helper

- **WHEN** deliberation time expires and `activePath` is non-empty under gameplay pacing
- **THEN** the helper SHALL emit the existing `deliberating → moving` transition and SHALL return the updated entity with the same `phaseRemainingSeconds` semantics as today

#### Scenario: Fast-eval zero-duration waterfall

- **WHEN** `FAST_EVAL_PACING_CONFIG` zeroes dwell and deliberation durations
- **THEN** the helper SHALL still waterfall multiple transitions in one `stepKinematics` call without exceeding the existing guard bound

## MODIFIED Requirements

### Requirement: Continuous 60Hz kinematics step and arrival events

The simulation domain SHALL advance entity positions and yaw continuously along assigned waypoint paths in `stepKinematics(state, dtSeconds, spaceKinds?)`, with exact ordered arrivals, bounded same-space separation hosted in the presence mode, locomotion transition outcomes, and unchanged freeze and invalid-delta behavior.

#### Scenario: Continuous integration and delta handling

- **WHEN** `stepKinematics` receives a simulation state and `dtSeconds`
- **THEN** The simulation domain SHALL advance entity positions and yaw rotations continuously along their assigned waypoint paths in `stepKinematics(state, dtSeconds, spaceKinds?)` at realistic walking speeds (`m/s` and `rad/s`), snapping to exact waypoint coordinates and emitting `WaypointArrivalEvent`s in path order when reached, rejecting negative or non-finite `dtSeconds` with `RangeError`, and leaving spatial state unchanged when `dtSeconds === 0` or `state.paused === true`.

#### Scenario: Bounded separation during movement

- **WHEN** an entity advances in `cognitivePhase === 'moving'`
- **THEN** While advancing an entity in `cognitivePhase === 'moving'`, `stepKinematics` SHALL additionally apply same-space XZ separation against other embodied entities within `0.75` meters, computed from start-of-step positions, capped at `separationWeight * min(0.15 * dtSeconds, 0.25 * xzDistanceRemainingToCurrentTarget)` meters using the mover's own weight (`0..1`, omitted means `1`), without increasing XZ distance to the current target, and with separation forced to zero when that XZ distance is `<= 0.05` meters or the mover's weight is `0`, so a packed group keeps its authored spacing and the arrival snap stays exact.

#### Scenario: Optional space-kind directory

- **WHEN** `stepKinematics` receives or omits the space-kind directory
- **THEN** `stepKinematics` SHALL accept an optional space-kind directory; entities whose space kind is `off_stage_region` SHALL still follow assigned paths and SHALL be excluded from separation, and when the directory is omitted every entity SHALL be treated as embodied.

#### Scenario: Continuous movement, exact snap, and multi-waypoint arrival events

- **WHEN** an entity at `[0, 0, 0]` is assigned a path to `[1.4, 0, 0]` at `walkSpeedMetersPerSec: 1.4` and `stepKinematics` is called across 60 frames of `1/60s` (or a single multi-waypoint step)
- **THEN** the entity's position SHALL advance smoothly without zero-vector division errors, snap to `[1.4, 0, 0]` on arrival, and emit one `WaypointArrivalEvent` per reached waypoint in path order

#### Scenario: Kinematics freeze during paused Debug Mode and rejection of invalid dtSeconds

- **WHEN** `stepKinematics(state, dtSeconds)` is called with `state.paused === true` and valid `dtSeconds`, or with negative or non-finite `dtSeconds` (`-0.016`, `NaN`, `Infinity`)
- **THEN** negative or non-finite `dtSeconds` SHALL throw `RangeError`, and when `state.paused === true` with valid `dtSeconds`, all entity positions, rotations, and active paths SHALL remain identical with zero arrival events emitted

#### Scenario: Overlapping movers separate and a lone mover does not drift

- **WHEN** two moving entities share a space and start within `0.75` meters, and separately one moving entity walks a path alone
- **THEN** the pair's XZ distance SHALL increase under a deterministic offset cap, and the lone entity's stepped positions SHALL match path integration with no lateral offset

#### Scenario: Zero-speed locomotion is rejected

- **WHEN** an entity in `cognitivePhase === 'moving'` has `walkSpeedMetersPerSec === 0` and a non-empty `activePath`, or a move request would assign zero speed to a new path
- **THEN** the engine or coordinator SHALL reject the hop with a stable status or effect outcome, emit `outcome: Blocked` when the entity is already moving, and SHALL NOT leave the entity stalled mid-path indefinitely (**S3-15**)

#### Scenario: Stale extension fields removed

- **WHEN** `EntitySimulationState` is serialized through the save codec after this change
- **THEN** obsolete cognitive extension fields that prevented hosting commit, steer, and presence modes (including stale `phaseRemainingSeconds` on incompatible phases and uncleared `pendingDwellSeconds` / `pendingCooldownSeconds` on `idle`) SHALL be absent from the schema and migrations SHALL treat missing values as defaults without breaking golden hashes on the proving slice

#### Scenario: Locomotion transitions reach coordinator telemetry

- **WHEN** `SimulationCoordinator` steps an unpaused frame after `stepKinematics` returns `LocomotionTransitionEvent`s
- **THEN** the coordinator SHALL record `category: 'kinematics'`, `action: 'locomotion_transition'`, and the outcome fields on the session telemetry port for each event so headless tests can assert the consumer without a browser