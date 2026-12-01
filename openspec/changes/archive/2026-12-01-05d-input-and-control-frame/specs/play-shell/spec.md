## MODIFIED Requirements

### Requirement: Play input stays on authored targets

The shell SHALL route play input through authored waypoint and portal requests, display their statuses as text, and keep pause and free-cam controls separate from entity positions. Keyboard controls SHALL be read from the input frame, not from individual key events.

#### Scenario: Authored movement and portal requests

- **WHEN** input is unpaused
- **THEN** Unpaused input SHALL be able to issue `requestWaypointMove` for the focus entity to an authored waypoint in the active space or in a space connected to it, and `requestSetPortalState` for a portal prop. A floor click SHALL select the nearest waypoint in the active space only when the hit is within `1.5` meters of that waypoint on XZ. A farther floor click SHALL NOT move the entity.

#### Scenario: Waypoint commands and status vocabulary

- **WHEN** the dev HUD presents movement and portal controls
- **THEN** The dev HUD SHALL list every waypoint in the active space, followed by every waypoint in each space connected to it in authored order and without duplicates, as a command that issues the same move. The waypoint status (`path`, `already_there`, `blocked`, `unknown_waypoint`, `unknown_entity`, `paused`) or the portal status (`updated`, `unknown_prop`, `paused`) SHALL be shown as text.

#### Scenario: A connected-room command changes the stage

- **WHEN** the focus entity is in the chambers with the door open and the player activates the yard gate command
- **THEN** the status SHALL be `path`, and after the entity crosses the portal the resident stage SHALL be the yard stage

#### Scenario: Paused commands and raycast gating

- **WHEN** waypoint commands or raycasts are handled
- **THEN** A waypoint command SHALL call `requestWaypointMove` while paused and while unpaused. While paused, that call returns `paused` and SHALL NOT dispatch. Floor and portal raycasts SHALL run only while unpaused.

#### Scenario: Pause and free-cam controls

- **WHEN** pause or free-cam input is handled
- **THEN** A press of `P` SHALL toggle player pause on the domain freeze bit without entering lab mode. A press of backtick SHALL toggle lab mode, which SHALL also hold the freeze bit while active and SHALL gate the free-cam keys. While lab mode is active and an arrow key is held, free-cam SHALL move `freeCamOffset` at a fixed speed, in the camera's ground-plane directions, in proportion to the frame's elapsed time capped at `0.25` s, and SHALL NOT write an entity position. The play status SHALL read `lab` while lab mode is active, and `paused` while only the freeze bit is held. Leaving lab mode SHALL clear the lab pick and its highlight.

#### Scenario: Leaving lab mode is visible

- **WHEN** lab mode is active with a picked surface, and backtick is pressed
- **THEN** lab mode SHALL end, the play status SHALL read `paused`, the pick and its highlight SHALL be cleared, and a press of `P` SHALL then unpause with the status `ready`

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
- **THEN** the dev HUD SHALL show a text command for every waypoint in that space and its connected spaces, and the click SHALL call `requestWaypointMove` for the nearest waypoint in the active space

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

#### Scenario: A held pause key toggles once

- **WHEN** `P` is held across several animation frames, producing repeated key events
- **THEN** player pause SHALL toggle exactly once

#### Scenario: F3 no longer pauses

- **WHEN** `F3` is pressed
- **THEN** player pause SHALL NOT change

#### Scenario: Free-cam moves while an arrow key is held

- **WHEN** lab mode is active, the control yaw is `0`, and the left arrow is held for frames totalling one second, none longer than `0.25` s
- **THEN** `freeCamOffset` SHALL move toward `-X` by the free-cam speed in metres and every entity position SHALL be unchanged

#### Scenario: Free-cam follows the camera's yaw

- **WHEN** lab mode is active, the control yaw is `90`, and the up arrow is held
- **THEN** `freeCamOffset` SHALL move along the forward direction of the yaw-`90` control frame

#### Scenario: A stalled frame does not throw the free-cam

- **WHEN** lab mode is active, an arrow key is held, and one frame's elapsed time is `2` s
- **THEN** `freeCamOffset` SHALL move by at most the free-cam speed times `0.25` s on that frame

#### Scenario: Space and the move keys do not click the dev HUD

- **WHEN** a dev-HUD button has keyboard focus and the player presses `Space` or a move key
- **THEN** the button SHALL NOT be activated by that key, and the key SHALL reach the input frame; `Enter` and `Tab` SHALL keep their browser behaviour, so the dev HUD stays keyboard operable

## ADDED Requirements

### Requirement: Steer is shown only when the player can act on it

The page SHALL step the control-frame latch from the input frame on every animation frame. It SHALL report a steer and turn only while the resident stage can draw and the simulation is neither paused nor in lab mode; otherwise both SHALL be empty, while the latch keeps following the held keys.

#### Scenario: Steer is empty while a new room warms

- **WHEN** forward is held and the resident stage is still inside its warm-up hold
- **THEN** the steer SHALL be empty

#### Scenario: Steer resumes when the stage draws

- **WHEN** forward stays held and the warm-up settles
- **THEN** the next frame's steer SHALL be the forward vector of the latched control frame

#### Scenario: Release and re-press during a warm-up re-latches

- **WHEN** forward is released and pressed again while the new room is still warming
- **THEN** the latch SHALL take the new room's control yaw, and the steer after the warm-up SHALL use it

#### Scenario: No steer while paused or in lab mode

- **WHEN** forward is held while the simulation is paused or lab mode is active
- **THEN** the steer and turn SHALL be empty

### Requirement: Dev input readout

The dev HUD stage panel SHALL show the current input state as text: the steer, the latched control yaw, the turn sign, whether the zoom-out is on, and the number of `Space` presses since load. The text SHALL change only when its content changes and SHALL NOT be a live region.

#### Scenario: Holding forward shows the steer

- **WHEN** forward is held at control yaw `0` and the stage can draw
- **THEN** the readout SHALL show a steer of `0.00, -1.00` and a latched yaw of `0`

#### Scenario: Releasing every key shows no steer

- **WHEN** every move key is released
- **THEN** the readout SHALL show no steer, no latched yaw and no turn

#### Scenario: Space presses are counted once each

- **WHEN** `Space` is pressed twice, each held across several frames
- **THEN** the readout SHALL show a count of `2`

### Requirement: Single zoom-out toggle

`PlaySession` SHALL hold one zoom-out flag. A press of `Z` SHALL toggle it, including while paused, and every render frame SHALL be built with its current value. The flag SHALL survive room changes, pause and lab mode.

#### Scenario: Z toggles the zoom-out

- **WHEN** `Z` is pressed once and then again
- **THEN** the zoom-out flag SHALL be on after the first press and off after the second

#### Scenario: The zoom survives pause and lab mode

- **WHEN** the zoom-out is on and the player toggles pause and then lab mode
- **THEN** the zoom-out SHALL still be on, and the frames built while paused SHALL use the zoomed-out distance

#### Scenario: The zoom survives a room change

- **WHEN** the zoom-out is on and the focus entity crosses into another registered space
- **THEN** the zoom-out SHALL still be on for the new stage's frames

### Requirement: The camera can be handed back to the player

`PlaySession` SHALL accept a stage-local camera focus override and SHALL accept clearing it. While an override is set, render frames SHALL frame the override; once it is cleared, or the resident stage changes, they SHALL frame the focus entity again. Player input SHALL NOT set or clear the override.

#### Scenario: An override frames a point

- **WHEN** a stage-local override is set and a frame is built
- **THEN** the camera SHALL look at the override point

#### Scenario: Clearing the override returns to the player

- **WHEN** the override is cleared and a frame is built
- **THEN** the camera SHALL look at the focus entity's stage-local position

#### Scenario: A room change clears the override

- **WHEN** an override is set and the resident stage changes
- **THEN** the new stage's frames SHALL frame the focus entity

#### Scenario: Player input never moves the override

- **WHEN** every mapped action is pressed and held across several frames
- **THEN** no camera focus override SHALL be set or cleared
