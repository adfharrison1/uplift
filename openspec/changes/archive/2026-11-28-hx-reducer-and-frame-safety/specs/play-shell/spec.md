# Spec Delta

## ADDED Requirements

### Requirement: Lab mode is a session flag separate from player pause

`PlaySession` SHALL expose a `labMode` flag for inspector and stage-lab ergonomics. Entering lab mode SHALL hold the single domain freeze bit. Player pause SHALL set the same freeze bit without requiring lab mode.

#### Scenario: Lab mode freezes time and enables inspector ergonomics

- **WHEN** lab mode is enabled on a running session
- **THEN** the domain freeze bit SHALL be true, continuous stepping SHALL not advance entity motion, and inspector picking and DOM mirror fields SHALL remain available

#### Scenario: Player pause without lab mode

- **WHEN** the player toggles pause without entering lab mode
- **THEN** the domain freeze bit SHALL be true and lab-only affordances (free-cam movement keys and paused picking) SHALL remain off

### Requirement: Browser frame loop survives recoverable errors

The campaign page's animation frame driver SHALL catch recoverable errors from session stepping or rendering, record them for diagnostics, and schedule the next frame.

#### Scenario: Uncaught reducer formatting error does not kill the loop

- **WHEN** a frame callback throws before the next frame is scheduled
- **THEN** the shell SHALL record a recoverable error, SHALL schedule another animation frame, and SHALL leave the prior world snapshot intact unless an applied effect already committed earlier in the same frame

## MODIFIED Requirements

### Requirement: Play input stays on authored targets

The shell SHALL route play input through authored waypoint and portal requests, display their statuses as text, and keep pause and free-cam controls separate from entity positions.

#### Scenario: Authored movement and portal requests

- **WHEN** input is unpaused
- **THEN** Unpaused input SHALL be able to issue `requestWaypointMove` for the focus entity to an authored waypoint in the active space, and `requestSetPortalState` for a portal prop. A floor click SHALL select the nearest waypoint in the active space only when the hit is within `1.5` meters of that waypoint on XZ. A farther floor click SHALL NOT move the entity.

#### Scenario: Waypoint commands and status vocabulary

- **WHEN** the dev HUD presents movement and portal controls
- **THEN** The dev HUD SHALL list every waypoint in the active space as a command that issues the same move. The waypoint status (`path`, `already_there`, `blocked`, `unknown_waypoint`, `unknown_entity`, `paused`) or the portal status (`updated`, `unknown_prop`, `paused`) SHALL be shown as text.

#### Scenario: Paused commands and raycast gating

- **WHEN** waypoint commands or raycasts are handled
- **THEN** A waypoint command SHALL call `requestWaypointMove` while paused and while unpaused. While paused, that call returns `paused` and SHALL NOT dispatch. Floor and portal raycasts SHALL run only while unpaused.

#### Scenario: Pause and free-cam controls

- **WHEN** pause or free-cam input is handled
- **THEN** `F3` SHALL toggle player pause on the domain freeze bit without entering lab mode. Backtick SHALL toggle lab mode, which SHALL also hold the freeze bit while active and SHALL gate free-cam movement keys. Free-cam SHALL change `freeCamOffset` and SHALL NOT write an entity position.

#### Scenario: A barred door does not change space

- **WHEN** the chambers door is barred and the focus entity requests the yard gate
- **THEN** the status SHALL be `blocked` and the active stage SHALL remain the chambers stage

#### Scenario: A paused click does not move

- **WHEN** the simulation is paused and the player activates a waypoint command
- **THEN** the entity position SHALL be unchanged and the status SHALL be `paused`

#### Scenario: A distant floor click is not a move

- **WHEN** the simulation is unpaused and a floor click is more than `1.5` meters from every waypoint in the active space
- **THEN** the focus entity's path SHALL be unchanged

#### Scenario: A nearby floor click selects the waypoint

- **WHEN** the simulation is unpaused and a floor click is within `1.5` meters on XZ of one waypoint in the active space
- **THEN** the dev HUD SHALL show a text command for every waypoint in that space, and the click SHALL call `requestWaypointMove` for the nearest one

#### Scenario: A portal click requests a state

- **WHEN** the simulation is unpaused and the player activates a portal prop
- **THEN** the session SHALL call `requestSetPortalState` and the dev HUD SHALL show the returned status as text

#### Scenario: An unknown prop is not a portal change

- **WHEN** the player requests a portal state for a prop id that is not in the world
- **THEN** the status SHALL be `unknown_prop` and no prop state SHALL change

#### Scenario: Pause de-anchors without moving the body

- **WHEN** the player enters lab mode and then changes the free-cam offset
- **THEN** the domain freeze bit SHALL be true, the camera SHALL be de-anchored while lab mode is active, `freeCamOffset` SHALL change, and the focus entity position SHALL be unchanged

#### Scenario: Status is text

- **WHEN** a waypoint or portal request returns a status
- **THEN** the dev HUD SHALL show that status as text and SHALL NOT use color as the only signal

#### Scenario: Request status is recomputed per call

- **WHEN** a waypoint request returns `blocked`, then a later portal request on a known prop succeeds while the world is otherwise unchanged
- **THEN** the visible play status text SHALL show the portal result without retaining `blocked`