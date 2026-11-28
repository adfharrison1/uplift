# Spec Delta

## MODIFIED Requirements

### Requirement: One frame loop

Each animation frame SHALL feed wall-clock delta into a fixed-step simulation tick, then render the registered focus stage while unpaused and safely replace resident stages.

#### Scenario: Frame stepping order and count

- **WHEN** an animation frame runs while unpaused
- **THEN** the session SHALL call the coordinator fixed-step tick exactly once with the wall-clock delta for that frame
- **AND** the tick SHALL run portal truncation and kinematic substeps before a single cognitive pulse for that frame
- **AND** the tick SHALL NOT invoke raw single-pass `stepFrame` integration with the full wall-clock delta

#### Scenario: Registered stage rendering

- **WHEN** the simulation is unpaused and the focus space has a registered stage
- **THEN** While the simulation is unpaused and the focus entity's `spaceId` has a registered stage, the session SHALL build one render frame for that stage and the renderer SHALL apply it.

#### Scenario: Resident stage replacement and retention

- **WHEN** the focus entity changes space
- **THEN** When the focus entity's `spaceId` changes and the launch directory contains that space, the shell SHALL finish `disposeSceneGraph` on the resident stage before building the next stage. When the directory does not contain that space, the shell SHALL leave the resident stage mounted.

#### Scenario: Frame-loop exclusions and pixel ratio

- **WHEN** the frame loop and renderer run
- **THEN** The loop SHALL NOT advance `elapsedWatches`, open an `AudioContext`, or inject a storylet. The renderer pixel ratio SHALL be capped at `1`.

#### Scenario: An open door swaps the resident stage

- **WHEN** the focus entity is in the chambers and a move to the yard gate is requested through an open door and enough frames elapse to arrive
- **THEN** the active stage SHALL become the yard stage and the previous stage graph SHALL have been disposed

#### Scenario: A large frame delta still steps once

- **WHEN** one animation frame reports a delta of `2` seconds
- **THEN** the session SHALL call the coordinator fixed-step tick exactly once for that wall-clock delta
- **AND** the tick SHALL advance simulation using at most fifteen fixed `1/60` s substeps
- **AND** the tick SHALL run one cognitive pulse after those substeps
- **AND** the session SHALL NOT advance `elapsedWatches`, open an `AudioContext`, or inject a storylet

#### Scenario: A paused frame still steps once

- **WHEN** the simulation is paused and one animation frame runs
- **THEN** the session SHALL call the coordinator fixed-step tick exactly once for that wall-clock delta
- **AND** the tick SHALL consume zero fixed substeps
- **AND** the session SHALL NOT dispatch a waypoint or portal request

#### Scenario: An unpaused registered space is drawn

- **WHEN** the simulation is unpaused and the focus entity's `spaceId` has a registered stage
- **THEN** the session SHALL build one render frame for that stage and the renderer SHALL apply it

#### Scenario: A high device pixel ratio is capped

- **WHEN** `devicePixelRatio` is greater than `1` and the renderer is created
- **THEN** the renderer pixel ratio SHALL be `1`

## ADDED Requirements

### Requirement: Fixed-step simulation time

The application coordinator SHALL integrate continuous simulation using a fixed `1/60` second step with a per-frame catch-up cap.

#### Scenario: Equivalent dt splits converge

- **WHEN** a headless coordinator advances the same total unpaused time as one `0.05` s step or five `0.01` s steps through the fixed-step tick API
- **THEN** the resulting `WorldState` entity positions and elapsed simulation seconds SHALL match within the kinematic integrator's existing tolerances

#### Scenario: Catch-up cap rejects unbounded work

- **WHEN** a tick receives wall-clock delta greater than fifteen fixed steps while default gameplay pacing is active
- **THEN** the coordinator SHALL execute at most fifteen kinematic substeps for that tick
- **AND** leftover time SHALL remain in the accumulator without throwing

### Requirement: Render interpolation between simulation states

The render frame builder SHALL accept interpolation state between the previous and current simulation poses for each display frame.

#### Scenario: Partial interval lerps entity pose

- **WHEN** a tick completes with interpolation `alpha` strictly between `0` and `1` and an entity did not teleport that frame
- **THEN** the built render frame SHALL place that entity at the linear blend of the previous and current stage-local positions using `alpha`

#### Scenario: Teleport snaps without cross-fade

- **WHEN** an entity is marked as teleported during the tick
- **THEN** the built render frame SHALL use only the current simulation position for that entity regardless of `alpha`