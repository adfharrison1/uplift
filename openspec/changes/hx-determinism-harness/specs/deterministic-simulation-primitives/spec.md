# Spec Delta

## ADDED Requirements

### Requirement: Canonical world state hash

The domain layer SHALL expose a pure `hashWorldState` function that digests simulation-authoritative fields of `WorldState` with stable key ordering and quantised floating-point components so two semantically equal worlds produce identical hashes regardless of object insertion order.

#### Scenario: Insertion order independence

- **WHEN** two plain `WorldState` values differ only in the insertion order of entity, prop or slice map entries but are otherwise equal
- **THEN** `hashWorldState` SHALL return identical digests for both values

#### Scenario: Render-only fields are excluded

- **WHEN** a coordinator records render interpolation snapshots or display-only pose data that are not part of persisted `WorldState`
- **THEN** those fields SHALL NOT alter `hashWorldState` output when the underlying `WorldState` is unchanged

#### Scenario: Float quantisation is stable

- **WHEN** two positions differ by less than the documented quantisation epsilon
- **THEN** `hashWorldState` SHALL treat them as equal unless a scenario explicitly asserts sub-epsilon discrimination

### Requirement: Headless golden scenario runner

The application layer SHALL provide a headless scenario runner that advances the simulation through the fixed-step tick API using a seeded coordinator, injected clock, and scripted inputs without a browser or WebGL surface.

#### Scenario: Scripted ticks reproduce committed hashes

- **WHEN** a golden test invokes the runner with a committed fixture id, numeric seed, pacing profile, and scripted tick or dispatch list
- **THEN** the runner SHALL return world-state hashes at documented checkpoints that match the committed golden digests stored in the repository

#### Scenario: Shuffled construction reproduces the same hashes

- **WHEN** the same golden script runs with entity and registered slice insertion order permuted before the first tick
- **THEN** checkpoint hashes SHALL match the unpermuted golden run

#### Scenario: Throwing ambient randomness fails closed

- **WHEN** the golden harness replaces global `Math.random` or `Date`/`performance.now` with functions that throw during the run
- **THEN** the simulation path used by the runner SHALL complete without invoking those globals and checkpoint hashes SHALL still match the committed golden digests

#### Scenario: Non-finite frame delta is rejected

- **WHEN** a scripted tick supplies non-finite frame delta seconds (`NaN`, `Infinity`, or `-Infinity`) to the coordinator fixed-step tick API
- **THEN** the runner SHALL surface a bounded error without mutating the world and the golden suite SHALL cover `NaN`, positive infinity, and negative infinity

#### Scenario: Multi-frame catch-up drains consistently

- **WHEN** a script supplies two consecutive ticks whose combined wall time exceeds one frame cap but whose scripted total matches a single tick with the same accumulated sim time under fixed-step rules
- **THEN** checkpoint hashes at the end SHALL match between the split and combined scripts

#### Scenario: Save load continues the hash trail

- **WHEN** a golden script saves at checkpoint N, loads the slot, and continues with the remaining scripted ticks
- **THEN** the digest at the final checkpoint SHALL equal the digest from an uninterrupted run with the same script, the digest SHALL include coordinator RNG persistence needed for the next scripted draw, and the coordinator SHALL NOT apply leftover fixed-step accumulator time from before the load

### Requirement: Documented simulation tick phase order

The application coordinator SHALL expose a documented, ordered list of simulation tick phases that matches the fixed-step tick implementation and SHALL be asserted in harness tests once per display frame.

#### Scenario: Phase list matches implementation order

- **WHEN** a harness or unit test reads the exported tick phase constant and inspects a normal unpaused `tick` call
- **THEN** the documented order SHALL match validate → accumulate → snapshot-before-kinematics → capped kinematic substeps → single cognitive pulse → snapshot-after-kinematics → alpha and each named phase SHALL run exactly once per `tick` invocation

#### Scenario: Cognitive pulse follows substeps

- **WHEN** a harness script advances at least one kinematic substep in a frame
- **THEN** the cognitive pulse phase SHALL run after the last substep and SHALL NOT run between substeps