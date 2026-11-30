# Spec Delta

## MODIFIED Requirements

### Requirement: Single campaign page
The interfaces layer SHALL boot the campaign in one browser page with one canvas and one `WebGLRenderer`, using a pack-independent launch payload.

#### Scenario: Only campaign surface and entry
- **WHEN** the campaign or any later player-facing surface is loaded
- **THEN** The interfaces layer SHALL boot one browser page with one canvas and one `WebGLRenderer`. That page SHALL be the only surface on which the player sees or interacts with the game. Any later stage, body, cabin, still, lab panel, or player-facing control SHALL load into this page. The repository SHALL have one HTML entry.

#### Scenario: Pack-independent launch contract
- **WHEN** the page and session are defined
- **THEN** Domain and application SHALL NOT import the DOM, Three.js, or a content pack. The page SHALL be driven by a launch payload of a stage directory keyed by `spaceId`, a shape library keyed by `kitbashId`, character visuals, a visual theme, and a focus entity id. The session type SHALL NOT contain exemplar place, character, or shape ids.

#### Scenario: Initial proving content
- **WHEN** the first wired launch is selected
- **THEN** The first wired launch SHALL be the proving-slice pack, which is the only embodied content that exists today.

#### Scenario: A second pack can drive the same session
- **WHEN** a headless `PlaySession` is constructed with a launch payload whose only space id is `space_other`, whose focus entity starts in that space, and whose shape library covers every prop in that space's stage
- **THEN** the session's active stage SHALL be the stage registered for `space_other`

#### Scenario: A later surface uses this page
- **WHEN** a later change adds something the player must see or use, whether a stage, a body, a cabin, a still, a lab panel, or a player-facing control
- **THEN** it SHALL load into this page's viewport, diegetic layer, or dev HUD, and SHALL NOT add a document

#### Scenario: The proving slice is the first page load
- **WHEN** the browser entry starts
- **THEN** it SHALL launch the proving-slice pack and its shape library with focus entity `char_player_operative` on one canvas and one `WebGLRenderer`, and SHALL NOT create a second document, canvas, or renderer

#### Scenario: Domain and application stay pack-free
- **WHEN** the play session module is loaded
- **THEN** it SHALL NOT import the DOM, Three.js, or a content pack, and SHALL NOT contain an exemplar place, character, or shape id

### Requirement: One frame loop

Each animation frame SHALL feed wall-clock delta into a fixed-step simulation tick, then render the registered focus stage while unpaused and safely replace resident stages.

#### Scenario: Frame stepping order and count

- **WHEN** an animation frame runs while unpaused
- **THEN** the session SHALL call the coordinator fixed-step tick exactly once with the wall-clock delta for that frame
- **AND** the tick SHALL run portal truncation and kinematic substeps before a single cognitive pulse for that frame
- **AND** the tick SHALL NOT invoke raw single-pass `stepFrame` integration with the full wall-clock delta

#### Scenario: Registered stage rendering

- **WHEN** the simulation is unpaused and the focus space has a registered stage
- **THEN** While the simulation is unpaused and the focus entity's `spaceId` has a registered stage, the session SHALL build one render frame for that stage and the renderer SHALL apply it. The page SHALL draw that frame unless the resident stage is still inside its warm-up hold.

#### Scenario: Resident stage replacement and retention

- **WHEN** the focus entity changes space
- **THEN** When the focus entity's `spaceId` changes and the launch directory contains that space, the shell SHALL detach and release the resident stage graph before building the next stage graph. Geometry and materials that the next stage also uses SHALL NOT be disposed, and resources no live graph holds SHALL be disposed only after the next stage's warm-up settles. When the directory does not contain that space, the shell SHALL leave the resident stage mounted.

#### Scenario: Frame-loop exclusions and pixel ratio

- **WHEN** the frame loop and renderer run
- **THEN** The loop SHALL NOT advance `elapsedWatches`, open an `AudioContext`, or inject a storylet. The renderer pixel ratio SHALL be capped at `1`.

#### Scenario: An open door swaps the resident stage

- **WHEN** the focus entity is in the chambers and a move to the yard gate is requested through an open door and enough frames elapse to arrive
- **THEN** the active stage SHALL become the yard stage and the previous stage graph SHALL have been released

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

- **WHEN** the simulation is unpaused, the focus entity's `spaceId` has a registered stage, and that stage's warm-up has settled
- **THEN** the session SHALL build one render frame for that stage and the renderer SHALL apply and draw it

#### Scenario: A high device pixel ratio is capped

- **WHEN** `devicePixelRatio` is greater than `1` and the renderer is created
- **THEN** the renderer pixel ratio SHALL be `1`

### Requirement: Bodies require a matching visual
The renderer SHALL create an entity mesh only when a `CharacterVisualBlueprint.characterId` equals that entity id and a pose for that entity is present in the render frame. The proving-slice launch SHALL include a visual for every character in that pack. A pose with no matching visual SHALL NOT throw and SHALL NOT produce a mesh.

#### Scenario: A pose with no visual is skipped
- **WHEN** a render frame includes an entity with no `CharacterVisualBlueprint` of the same `characterId`
- **THEN** the renderer SHALL NOT throw and SHALL NOT create a mesh for that entity

#### Scenario: Both proving-slice characters have a visual
- **WHEN** the proving-slice pack is loaded
- **THEN** `char_player_operative` and `char_yard_walker` SHALL each resolve a `CharacterVisualBlueprint` with that same `characterId`

#### Scenario: A visual with no pose builds no body
- **WHEN** a stage graph is built with visuals for two characters and the first render frame carries a pose for only one of them
- **THEN** the stage graph SHALL contain a body group for the posed character only

### Requirement: Play input stays on authored targets

The shell SHALL route play input through authored waypoint and portal requests, display their statuses as text, and keep pause and free-cam controls separate from entity positions.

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

## ADDED Requirements

### Requirement: Dev frame readout

The dev HUD SHALL show, as text, the longest frame interval in the last `5` s, the peak since the last reset, the live and created program counts, and the last room change's frame work and next interval. Reset SHALL clear the peak. The interval after the page was hidden SHALL be ignored. The text SHALL change at most once per `250` ms and SHALL NOT be rewritten when unchanged.

#### Scenario: Old intervals leave the window

- **WHEN** a `40` ms interval is recorded and then `5` s of `16` ms intervals follow
- **THEN** the window's longest interval SHALL be `16` ms and the peak SHALL still be `40` ms

#### Scenario: Reset clears the peak

- **WHEN** the reset command runs after a `40` ms interval and a `16` ms interval follows
- **THEN** the peak SHALL be `16` ms

#### Scenario: The readout is text and throttled

- **WHEN** frames are recorded every `16` ms for one second with the program counts unchanged
- **THEN** the readout text SHALL name both intervals in milliseconds, the live and created program counts, and the last room change, and SHALL change at most four times

#### Scenario: Invalid intervals are ignored

- **WHEN** a non-finite or negative interval is recorded
- **THEN** neither the window's longest interval nor the peak SHALL change

#### Scenario: The gap after a hidden page is ignored

- **WHEN** the page becomes visible again after being hidden for `16` s and the next frame interval is `16616` ms
- **THEN** neither the window's longest interval nor the peak SHALL include that interval, and a room change awaiting its next interval SHALL show that interval as unknown

#### Scenario: A recompiled program is counted as created

- **WHEN** the only live program, id `0`, is released and a new program with id `1` replaces it
- **THEN** the readout SHALL show `1` live program and `2` created programs

#### Scenario: A room change is timed

- **WHEN** a frame swaps the resident stage and its swap and render work takes `12` ms, and the next recorded interval is `30` ms
- **THEN** the readout SHALL show the last room change as `12` ms of work with a `30` ms next frame, and SHALL keep it after a peak reset until the next room change

### Requirement: Render frames carry resident-space poses only

A render frame SHALL contain entity poses only for entities whose `spaceId` equals the drawn stage's `spaceId`, in ascending entity-id order. Entities in other spaces SHALL NOT appear in that frame's poses.

#### Scenario: An entity in another space is omitted

- **WHEN** a frame is built for the yard stage while one entity stands in the yard and another stands in the chambers
- **THEN** the frame's entity poses SHALL contain the yard entity and SHALL NOT contain the chambers entity

#### Scenario: An entity that enters the drawn space appears

- **WHEN** an entity hops through an open portal into the drawn space and the next frame is built
- **THEN** that frame's entity poses SHALL contain the entity at its stage-local position

### Requirement: Bodies follow present poses

The renderer SHALL attach a body when a pose with a matching visual first appears in the drawn stage and SHALL detach it when a later frame lacks that pose. A detached body's semantic ids SHALL NOT resolve through the stage's semantic index or raycasts, and detaching SHALL NOT dispose resources the graph holds. A reappearing body SHALL reuse its detached group.

#### Scenario: A departing body is detached

- **WHEN** a frame carries a pose for `char_yard_walker`, and the next frame does not
- **THEN** after the second frame the walker's body group SHALL NOT be in the drawn scene or the stage's attached bodies, its semantic ids SHALL NOT be in the stage's semantic index, and the stage's other meshes SHALL still render with undisposed geometry and materials

#### Scenario: A returning body reuses its group

- **WHEN** a body is detached and a later frame carries its pose again
- **THEN** the same body group object SHALL be reattached at the new pose, its semantic ids SHALL resolve again, and no new body group SHALL be built

#### Scenario: A body that first appears while desaturated matches the stage

- **WHEN** lab mode is active with an effective desaturation above the theme default and a body's pose first appears
- **THEN** that body's material colours SHALL equal those of a body built while that desaturation was already applied

### Requirement: Room change warms before drawing

After building a resident stage, at boot or on a room change, the page SHALL warm it before drawing it. While warming, the session SHALL tick once per frame and frames SHALL apply to the new graph, but the page SHALL NOT draw. Drawing SHALL resume when the warm-up settles or after `400` ms, whichever is first. A warm-up for a stage no longer resident SHALL be ignored.

#### Scenario: Drawing waits for warm-up

- **WHEN** the focus entity enters a new registered space and the warm-up has not settled
- **THEN** the session SHALL still tick once per animation frame, the render frame SHALL be applied to the new stage graph, and the page SHALL NOT draw that stage

#### Scenario: The boot stage is warmed too

- **WHEN** the page boots and builds its first resident stage
- **THEN** the page SHALL hold drawing until that stage's warm-up settles or the hold bound is reached

#### Scenario: Warm-up settles and drawing resumes

- **WHEN** the warm-up for the resident stage resolves
- **THEN** the next animation frame SHALL draw the resident stage, and resources no live stage graph holds SHALL be disposed

#### Scenario: A failed warm-up still draws

- **WHEN** the warm-up for the resident stage throws synchronously or rejects
- **THEN** the next animation frame SHALL draw the resident stage, the frame loop SHALL keep running, and `stage_warmup_failed` SHALL be shown once as text in the stage status region

#### Scenario: A slow warm-up is bounded

- **WHEN** the warm-up for the resident stage has not settled after `400` ms of animation frames
- **THEN** the page SHALL draw the resident stage on the next frame, SHALL sweep unheld resources once, and SHALL show `stage_warmup_timeout` once as text in the stage status region

#### Scenario: A late settlement after a timeout is ignored

- **WHEN** a warm-up times out and later resolves or rejects without another room change
- **THEN** the page SHALL NOT sweep again and SHALL NOT show another warm-up status

#### Scenario: A superseded warm-up is ignored

- **WHEN** a room change starts a warm-up, a second room change replaces that stage before the first warm-up settles, and the first warm-up then resolves
- **THEN** the page SHALL keep holding for the second stage's warm-up, and SHALL NOT sweep resources the second stage holds

#### Scenario: Pointer raycasts do nothing while holding

- **WHEN** the page is holding for a warm-up and the player presses the pointer on the canvas
- **THEN** no floor, portal, or pick raycast SHALL run, and no waypoint, portal, or lab selection request SHALL be issued

#### Scenario: A failing stage build is not retried every frame

- **WHEN** building the next resident stage throws
- **THEN** no stage graph SHALL be resident, `stage_build_failed` SHALL be shown once as text in the stage status region, the frame loop SHALL keep running, and the page SHALL NOT attempt that build again until the resident stage changes

#### Scenario: Stage status is a dedicated live region

- **WHEN** a warm-up or build status is shown and a later waypoint or portal request updates the play status
- **THEN** the stage status text SHALL remain in its own element with `role=status`, `aria-live=polite`, and `aria-atomic=true`, separate from `data-play-status`
