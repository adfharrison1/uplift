# Spec Delta

## ADDED Requirements

### Requirement: Discrete effect batches return per-command outcomes

The domain layer SHALL apply a batch of discrete world-effect commands immutably and SHALL report, for each input command, whether it was applied or rejected with a stable reason code, without aborting the remainder of the batch when one command is invalid.

#### Scenario: Unknown entity rejects without aborting the batch

- **WHEN** a headless coordinator or unit test calls batch application with a valid command followed by a command that references an unknown entity id
- **THEN** the first command SHALL appear in the applied set, the second SHALL appear in the rejected set with a stable `unknown_entity` reason, the returned world snapshot SHALL reflect only the first command, and the input world snapshot SHALL remain unmodified

#### Scenario: Unknown prop rejects with a stable code

- **WHEN** batch application processes a command that references an unknown prop id
- **THEN** the command SHALL be rejected with a stable `unknown_prop` reason, the world snapshot SHALL be unchanged from the batch input, and no throw SHALL escape the batch API

#### Scenario: Invalid effect shape rejects before mutation

- **WHEN** batch application receives a command that fails schema validation
- **THEN** the command SHALL be rejected with a stable `invalid_effect` reason before any world field changes, and later commands in the same batch SHALL still be evaluated

#### Scenario: Orbital spend rejects without aborting the batch

- **WHEN** batch application processes a valid command and then an orbital spend command with insufficient delta or an invalid burn phase
- **THEN** the first command SHALL remain applied, the spend command SHALL be rejected with a stable orbital reason code, and the returned world snapshot SHALL not reflect the spend

### Requirement: Freeze bit stops time but not reducer evaluation

While the world freeze bit is true, continuous simulation time SHALL NOT advance, and explicit discrete effect dispatch SHALL still run the pure reducer and return per-command outcomes.

#### Scenario: Paused dispatch still reduces explicit effects

- **WHEN** the coordinator holds a frozen world, continuous stepping leaves entity positions unchanged, and an explicit effect batch containing a valid `set_state_slice` command is dispatched
- **THEN** the reducer SHALL run, the command SHALL be applied with a recorded outcome, and kinematics/cognitive time fields SHALL remain frozen

#### Scenario: Paused explicit dispatch does not advance world tick by default

- **WHEN** a frozen world receives an explicit effect batch without an advance-tick option
- **THEN** applied commands SHALL mutate only their targeted fields, `worldTick` SHALL remain unchanged, and continuous stepping SHALL still be a no-op until unfrozen