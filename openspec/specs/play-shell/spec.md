# play-shell Specification

## Purpose
The campaign has one browser page. It loads whichever pack is registered, steps and draws that pack, and gives every later lab and player-facing surface a layer to mount into.

## Requirements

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

### Requirement: Three lasting layers
The page SHALL stack three layers in this order: the viewport, a diegetic layer, and a dev HUD. The diegetic layer SHALL be the only mount for later parchment, lace, desk, overview, and dialogue chrome. The dev HUD SHALL be a panel registry keyed by panel id. This change SHALL ship the stage panel. Registering a panel id that is already present SHALL fail without replacing the existing panel. A later lab SHALL add a panel to this registry rather than adding a document.

#### Scenario: The diegetic layer starts empty
- **WHEN** the page finishes its first frame
- **THEN** the document SHALL stack `viewport`, then `diegetic`, then `dev-hud`; the diegetic layer SHALL contain no child elements; and the dev HUD SHALL contain the stage panel

#### Scenario: A duplicate dev-HUD panel is rejected
- **WHEN** a panel with id `stage` is registered and a second panel with id `stage` is registered
- **THEN** the registry SHALL reject the second registration and the first panel SHALL remain mounted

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

### Requirement: Play input stays on authored targets

The shell SHALL route play input through authored waypoint and portal requests, display their statuses as text, and keep pause and free-cam controls separate from entity positions. Keyboard controls SHALL be read from the input frame, not from individual key events. Waypoint commands and floor clicks SHALL NOT move a direct-mode focus body.

#### Scenario: Authored movement and portal requests

- **WHEN** input is unpaused
- **THEN** Unpaused input SHALL be able to issue `requestWaypointMove` for a waypoint-mode focus entity to an authored waypoint in the active space or in a space connected to it, and `requestSetPortalState` for a portal prop. A floor click SHALL select the nearest waypoint in the active space only when the hit is within `1.5` meters of that waypoint on XZ. A farther floor click SHALL NOT move the entity.

#### Scenario: Waypoint commands and status vocabulary

- **WHEN** the dev HUD presents movement and portal controls
- **THEN** The dev HUD SHALL list every waypoint in the active space, followed by every waypoint in each space connected to it in authored order and without duplicates, as a command that issues the same move. The waypoint status (`path`, `already_there`, `blocked`, `unknown_waypoint`, `unknown_entity`, `paused`, `direct_body`) or the portal status (`updated`, `unknown_prop`, `paused`) SHALL be shown as text.

#### Scenario: A connected-room command changes the stage

- **WHEN** a waypoint-mode focus entity is in the chambers with the door open and the player activates the yard gate command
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

- **WHEN** the chambers door is barred and a waypoint-mode focus entity requests the yard gate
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

#### Scenario: A direct focus body ignores waypoint commands and floor clicks

- **WHEN** the simulation is unpaused, the focus body is direct, and the player activates a waypoint command or clicks the floor anywhere
- **THEN** the status SHALL be `direct_body`, and the body's position, path and steer SHALL be unchanged

### Requirement: Missing stage does not kill the loop
When the focus entity's `spaceId` has no stage in the launch directory, the session SHALL keep the previous resident stage, SHALL set a visible `missing_stage` status, and SHALL NOT throw.

#### Scenario: An unregistered space keeps the last picture
- **WHEN** the focus entity's `spaceId` becomes `space_unregistered` after a frame had a resident stage
- **THEN** the resident stage SHALL be unchanged and the visible status SHALL be `missing_stage`

### Requirement: Dev HUD stage lab
The dev HUD stage lab SHALL mirror paused selections, save selected blueprints through the disk bridge, and allow focus changes across registered spaces.

#### Scenario: Paused selection mirror fields
- **WHEN** a `semanticId` is picked while paused
- **THEN** While paused, picking a `semanticId` SHALL update `data-active-space-id`, `data-hovered-semantic-id`, `data-selected-semantic-id`, `data-debug-paused`, `data-camera-mode`, and `globalThis.__UPLIFT_STAGE_INSPECTOR__`.

#### Scenario: Stage lab persistence and focus
- **WHEN** the stage panel saves or the dev HUD changes focus
- **THEN** The stage panel SHALL be able to save the selected stage blueprint or character visual through the existing disk-bridge routes. The dev HUD SHALL also be able to set the focus entity to any entity in the current world. Changing focus to an entity in another registered space SHALL swap the resident stage.

#### Scenario: A paused pick mirrors the inspector
- **WHEN** the simulation is paused and a `semanticId` is picked
- **THEN** the shell SHALL set `data-active-space-id`, `data-hovered-semantic-id`, `data-selected-semantic-id`, `data-debug-paused`, `data-camera-mode`, and `globalThis.__UPLIFT_STAGE_INSPECTOR__`

#### Scenario: The stage panel saves through the disk bridge
- **WHEN** the stage panel saves the selected stage blueprint or character visual
- **THEN** the save SHALL use the existing scene-blueprint or character-visual disk route

#### Scenario: Focus can move to the other body
- **WHEN** the dev HUD sets the focus entity to the other entity in the proving-slice pack and that entity is in a different registered space
- **THEN** the resident stage SHALL become the stage for that entity's space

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

### Requirement: A stage is drawn in its space frame
The shell SHALL draw each stage in its space-local frame, preserving world coordinates for movement, validating waypoint containment, and handling focus outside the drawn space.

#### Scenario: Space origin and local placement
- **WHEN** a stage is placed in its space frame
- **THEN** The floor footprint SHALL be the walkable rectangle in the space's local frame. The space origin SHALL be the center of that space's waypoint positions on X and Z, with Y at 0. Entity positions and stage prop positions SHALL subtract that origin before they are placed on the stage. The floor, the walls, the lights, and the camera volume SHALL stay centered on the stage. Waypoint Y SHALL be kept.

#### Scenario: Floor hit and camera coordinate handling
- **WHEN** a floor click or camera follow is processed
- **THEN** A floor click SHALL add the origin before it is compared with waypoints, and SHALL NOT move the focus entity when that entity is not in the drawn space. The camera SHALL follow the focus entity only while that entity is in the drawn space, and SHALL look at the stage center otherwise.

#### Scenario: Waypoint footprint validation
- **WHEN** a launch is validated
- **THEN** A waypoint whose local XZ lies outside the footprint SHALL reject the launch and SHALL NOT change `WorldState`.

#### Scenario: Floor placement independence
- **WHEN** the renderer places the floor
- **THEN** The renderer SHALL NOT be given a room width or an entity id in order to place the floor.

#### Scenario: Focus list and cross-space selection
- **WHEN** the dev HUD lists or selects focus entities
- **THEN** The dev HUD focus list SHALL list entities in the focus entity's space. `setFocusEntity` SHALL still accept an entity in another registered space.

#### Scenario: The chambers hearth sits on the authored floor
- **WHEN** the proving-slice chambers stage is launched
- **THEN** its footprint SHALL be 12 m by 10 m and the hearth waypoint's local position SHALL lie on that floor

#### Scenario: A waypoint outside the floor rejects the launch
- **WHEN** a launch stage's space has a waypoint whose local XZ is outside the footprint
- **THEN** constructing the session SHALL throw and `WorldState` SHALL be unchanged

#### Scenario: A floor hit on a kept stage does not move a departed focus
- **WHEN** the focus entity's space has no stage and a floor hit lands on the kept stage
- **THEN** the focus entity's path SHALL be unchanged and the camera SHALL look at the stage center

#### Scenario: A stage-local floor hit selects the world waypoint
- **WHEN** the simulation is unpaused and a floor hit is the stage-local position of a waypoint in the drawn space
- **THEN** the session SHALL call `requestWaypointMove` for that waypoint

### Requirement: Reduced motion is honored
The shell SHALL set `reduceMotionAndFlashing` from the browser `prefers-reduced-motion` setting on every render frame. Waypoint commands and the request status SHALL be text, not color alone.

#### Scenario: Reduced motion is forwarded
- **WHEN** `prefers-reduced-motion` is reduce and a frame is built
- **THEN** the render-frame input SHALL set `reduceMotionAndFlashing` to true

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

### Requirement: Steer is shown only when the player can act on it

The page SHALL step the control-frame latch from the input frame on every animation frame. It SHALL report a steer only while the resident stage can draw and the simulation is neither paused nor in lab mode; otherwise it SHALL be empty, while the latch keeps following the held keys.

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
- **THEN** the steer SHALL be empty

### Requirement: Dev input readout

The dev HUD stage panel SHALL show the current input state as text: the steer, the latched control yaw, whether the zoom-out is on, and the number of `Space` presses since load. The text SHALL change only when its content changes and SHALL NOT be a live region.

#### Scenario: Holding forward shows the steer

- **WHEN** forward is held at control yaw `0` and the stage can draw
- **THEN** the readout SHALL show a steer of `0.00, -1.00` and a latched yaw of `0`

#### Scenario: Holding right alone shows a sideways steer

- **WHEN** only right is held at control yaw `0` and the stage can draw
- **THEN** the readout SHALL show a steer of `1.00, 0.00`

#### Scenario: Releasing every key shows no steer

- **WHEN** every move key is released
- **THEN** the readout SHALL show no steer and no latched yaw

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

### Requirement: Lab collision-footprint overlay
While lab mode is active, the dev stage panel SHALL let the owner toggle an outline of the resident stage's non-portal collision footprints. The outline SHALL use the same derived blocker dimensions, offsets and stage origin as direct locomotion. It SHALL be off by default and hidden outside lab mode.

#### Scenario: Show and hide collision outlines
- **WHEN** the owner enters lab mode and toggles collision outlines
- **THEN** the resident stage SHALL show depth-tested floor outlines for each non-portal blocker, and the next toggle SHALL hide them

#### Scenario: Collision outlines are absent during play
- **WHEN** the owner leaves lab mode or the outline toggle is off
- **THEN** no collision-footprint outlines SHALL be visible

### Requirement: Development builds expose a read-only agent playtest contract

In development builds only, the page SHALL publish `globalThis.__UPLIFT_AGENT_PLAYTEST__` with a contract major version, capability discovery, a summary, frame timing and paginated queries. Production builds SHALL NOT contain it. A failure to load it SHALL be recorded and SHALL NOT stop the frame loop. The contract SHALL expose no setters, and SHALL return plain data that holds no live references to game objects.

#### Scenario: Production build omits the contract

- **WHEN** the production bundle is built
- **THEN** it SHALL contain neither the contract's global name nor its module

#### Scenario: Reading the contract does not change the game

- **WHEN** two sessions built from the same fixture are stepped with identical frame deltas and every contract method is called on one of them between frames
- **THEN** both sessions SHALL have equal world state hashes and equal render frames, and the drawn camera's matrices SHALL be unchanged by the calls

#### Scenario: Unshipped capabilities are reported unavailable

- **WHEN** an agent reads capability discovery in this build
- **THEN**:
  - fixture selection, deterministic stepping, input replay, recent events, trace correlation, debug views and GPU timers SHALL each report unavailable, with a reason;
  - the summary, entity, prop, light, collision-footprint and door queries and frame timing SHALL report available

#### Scenario: Load failure is contained

- **WHEN** the contract module fails to load
- **THEN** the page SHALL keep drawing frames and SHALL record the failure for diagnostics

### Requirement: The contract summary describes the player's current view

The summary SHALL report the resident view: identity and stage state, camera, pause and lab state, tick, coordinate frames, canvas and pixel-ratio sizes, GPU string and theme palette roles. While the stage is warming, camera fields SHALL be null.

#### Scenario: Summary fields

- **WHEN** an agent reads the summary while the stage is drawing
- **THEN** it SHALL report:
  - the pack id, the focus entity id, the resident stage and space ids, and the resident generation;
  - the warming or drawing state;
  - the camera mode, position, target and field of view, and the zoom-out flag;
  - nullable `controlYawDegrees` from the current drawn render frame consumed by the next input frame, separate from smoothed view yaw;
  - the paused and lab-mode states, the discrete world tick and the elapsed simulation time;
  - each position's coordinate frame;
  - the canvas CSS size, the renderer pixel ratio and the drawing-buffer size;
  - the unmasked GPU renderer string, or null;
  - the theme palette roles as hex colours

#### Scenario: Focus moves under real input

- **WHEN** a held movement key walks the focus body for one second
- **THEN** a later summary SHALL report a different focus position in the stated frame and an advanced simulation time

#### Scenario: Room change while warming

- **WHEN** the summary is read on a frame where the new resident stage is warming
- **THEN** it SHALL report the new stage and space ids with the warming state and null camera fields, and SHALL NOT throw

### Requirement: Contract queries are bounded and deterministically ordered

Entity, prop, light, footprint and door queries SHALL cover only the resident stage. They SHALL be ordered by code-unit comparison (semantic id, or placement id and part index for footprints), with at most `64` records per page and an opaque cursor.

#### Scenario: Record identity and position

- **WHEN** an entity or prop record is returned
- **THEN** it SHALL carry its semantic id, shared-definition id, placement id, content pack, position in the stated frame, and a screen rectangle in canvas CSS pixels, or null when off-screen or not drawing

#### Scenario: Paging covers every resident record once

- **WHEN** an agent pages through the entities with a limit of `2`
- **THEN** the concatenated pages SHALL equal one unpaged ordered listing with no duplicates or gaps

#### Scenario: A limit above the cap

- **WHEN** a query asks for `500` records
- **THEN** it SHALL return at most `64` with a cursor for the rest

#### Scenario: A cursor from an earlier residency

- **WHEN** a query receives a cursor issued before the resident stage was swapped, including a swap away and back to the same stage
- **THEN** it SHALL return a stale-cursor error naming the cursor, and SHALL NOT return records

#### Scenario: A malformed cursor

- **WHEN** a query receives an unparseable cursor
- **THEN** it SHALL return a malformed-cursor error naming the cursor

#### Scenario: Screen rectangles while warming

- **WHEN** a query runs while the resident stage is warming
- **THEN** every screen rectangle SHALL be null

### Requirement: The contract reports collision geometry and door states

The contract SHALL report, for the resident space, every collision footprint part the movement step uses (door leaves at their current hinge state), the walkable floor already inset by the body radius, and each door's portal state and the space on its far side from the resident space. Footprint extents SHALL include the movement slop. Records SHALL join prop records by placement id and part index.

#### Scenario: Footprints match the movement geometry

- **WHEN** an agent pages through the footprints of the resident space
- **THEN** each record SHALL equal the placed shape the movement step uses for that prop part: kind, centre, extents including slop, yaw and hinge rotation

#### Scenario: A door read from either side

- **WHEN** an agent reads the door query in the room where the door's blueprint is authored, and again in its target room
- **THEN** the first read SHALL name the blueprint's target space and waypoint, and the second SHALL name the authored space and waypoint

#### Scenario: A door changes state

- **WHEN** a door's portal state changes from `closed` to `open` between two reads
- **THEN** the door query SHALL report the new state, and the door leaf's footprint SHALL be reported at its open hinge angle

### Requirement: The contract reports drawn mesh extents per part

Each prop part record SHALL carry its drawn ground extent and height range, taken from the drawn part's vertices in world space, and the tick its matrices were last drawn for. These fields SHALL be null while the stage is warming, or while the drawn frame is behind the simulation state (its tick, simulation time or a door's state). Entity records SHALL carry the drawn height range of the body.

#### Scenario: Mesh extents while warming

- **WHEN** props are queried while the stage is warming
- **THEN** their drawn extents and height ranges SHALL be null, and their footprints SHALL still be reported

#### Scenario: Mesh extents behind a state change

- **WHEN** a door's state has changed and no frame has been drawn since
- **THEN** the leaf's drawn extent SHALL be null until the next drawn frame, so the footprint and the drawing are never compared across ticks

#### Scenario: A yawed box

- **WHEN** a box part is drawn with a yaw of `30°`
- **THEN** its drawn extent SHALL come from its transformed vertices, not from a transformed bounding box

### Requirement: The contract reports exact drawn measurements for footprint comparison

Each prop part SHALL retain its world drawn extent and add nullable `drawnFootprintBounds`: the placed footprint's world XZ centre/effective yaw, signed local X/Z extrema of actual transformed mesh vertices, and maximum XZ vertex distance from that centre. Readings SHALL use actual vertices, not world-AABB corners, with constant-sized output computed on query rather than per frame.

#### Scenario: A rotated rectangle preserves exact local bounds

- **WHEN** a box with local half-extents `1` m and `0.5` m is drawn at `45°` around its footprint centre
- **THEN** its footprint-relative X/Z extrema SHALL remain `[-1, 1]` and `[-0.5, 0.5]`, rather than the larger bounds obtained by inverse-transforming world-AABB corners

#### Scenario: A radial mesh reports actual radius

- **WHEN** a unit-radius radial mesh has cardinal XZ extrema
- **THEN** its maximum XZ vertex distance SHALL be `1` m rather than the world-AABB corner distance of `sqrt(2)` m

#### Scenario: Comparison readings are unavailable

- **WHEN** a part has no corresponding footprint, or any required drawn-state freshness condition fails
- **THEN** its `drawnFootprintBounds` SHALL be null and SHALL NOT contain invented zero-size readings

#### Scenario: Fresh and read-only comparison data

- **WHEN** exact comparison readings are queried
- **THEN** they SHALL be finite, copied/frozen plain data and SHALL preserve all existing drawn tick, simulation-time, residency, door and view freshness gates
- **AND** reading them SHALL NOT mutate simulation, mesh matrices or geometry

### Requirement: The summary reports the input control yaw

The summary SHALL report nullable `controlYawDegrees` from the valid recorded drawn render frame used by subsequent input. It SHALL NOT infer that value from smoothed view placement. When no current matching drawn frame is available, it SHALL report null rather than an assumed zero.

#### Scenario: Control yaw differs from the rendered camera yaw

- **WHEN** the camera blends between volume yaws while input uses the active volume's unsmoothed control yaw
- **THEN** summary `controlYawDegrees` SHALL report the valid drawn frame's actual control yaw used for subsequent input, not a yaw inferred from smoothed camera placement
- **AND** it SHALL be null when no current matching drawn frame is available

### Requirement: Frame timing reports distribution, cost and hardware

The dev frame readout SHALL report, over its rolling window:

- the sample count;
- the median (lower middle when the count is even);
- the nearest-rank 95th percentile;
- the maximum frame interval;
- the renderer's draw calls and triangles for the last frame.

The contract SHALL return the same readings with the GPU string read at call time, and SHALL flag a software renderer as unrepresentative. Skipped intervals SHALL be excluded.

#### Scenario: Percentiles over a known window

- **WHEN** a window holds intervals of `16`, `16`, `17`, `17` and `50` ms
- **THEN** the readout SHALL report `5` samples, a median of `17` ms, a 95th percentile of `50` ms and a maximum of `50` ms

#### Scenario: Even count and a refilled window

- **WHEN** the window holds `16`, `17`, `18` and `40` ms after earlier, larger windows were read
- **THEN** the median SHALL be `17` ms, and no earlier sample SHALL affect the result

#### Scenario: Empty window

- **WHEN** no interval has been recorded in the window
- **THEN** the readout SHALL report `0` samples and null statistics, not zero

#### Scenario: Software renderer

- **WHEN** the GPU string names a software rasteriser
- **THEN** the frame timing SHALL be flagged unrepresentative of the target hardware
