# Proposal

## Why

The player still cannot walk. The archived `05d-input-and-control-frame` reads WASD into a latched steer and turn every frame and shows them in a dev readout, but nothing moves the body: the operative moves only by dev waypoint buttons and floor clicks, which the owner rejected for the player ("the player should move their character with WSAD, freely moving around any non-occupied point of the floor. this should NOT be click-to-move."). `DESIGN_NOTES.md` (Direct floor locomotion → Input and walk, Floor and footprints, Portal hop, Contracts) assigns the body movement, collision and doorway crossing to this change, and the roadmap orders it directly after the archived input change. The roadmap note requires it to dispatch the steer that `applyInputFrame` already returns, not to read keys again, and to build footprints from `resolvePropShape` and the shape tessellation constants, never a second copy of the mesh numbers.

## What Changes

- **Direct locomotion mode (new, domain contract).** A character blueprint gains an optional `locomotionMode: 'waypoint' | 'direct'`; absent means waypoint. Spawned entities carry the mode, and a loaded world takes it from the registry. NPCs stay on waypoint paths.
- **Direct steer effect (new).** `set_direct_steer` stores a ground direction of length up to `1` (keyboard steers are unit length; a shorter one walks slower, ready for analog input), or none, on a direct body, and clears its waypoint path without moving it. Waypoint path effects and waypoint move requests refuse a direct body, so the dev HUD waypoint command and a floor click no longer move it (new status `direct_body`).
- **Direct integration (new, in `stepKinematics`).** Each fixed simulation step, in sub-steps of at most `1/60` s, moves a direct body along its steer at its `walkSpeedMetersPerSec` (shipped field) and turns its facing toward the steer at its `yawSpeedRadiansPerSec` (shipped field). Releasing the keys stops it that step, and facing holds. Each step reports how far each direct body walked, for footsteps and noticing later. Waypoint bodies, separation and arrivals are unchanged.
- **Compass steering (modified input, owner revision O-07).** `W`, `S`, `A` and `D` move the body up, down, left and right on the screen, and each adjacent pair moves it diagonally at the same speed; opposite keys cancel. `A` or `D` alone now walks sideways instead of turning in place, and the body turns to face its travel. This replaces the tank-style turn in place the archived input change shipped and this change first planned, which the owner found hard to steer. The camera latch still holds the direction across a room change until the keys are released. The turn-in-place sign leaves the input, the steer effect and entity state.
- **Floor and bodies block (new).** The walkable floor is the stage footprint inset by a body radius of `0.22` m. Every other embodied body in the same space is a disc of that radius. Each step tries the X part of the move, then the Z part, and drops either part that would leave the floor or enter a disc or prop footprint; when both are dropped it moves along the blocking face, so the body slides instead of sticking. A body already overlapping something can walk out but never deeper.
- **Prop footprints from the shape descriptor (new, application).** Each stage prop blocks the footprint of the mesh the renderer draws for it: per part from `resolvePropShape`, an oriented rectangle for a box and a circle containing every vertex for a radial or icosahedron part, placed by the prop's scale, offset and yaw exactly as the renderer places it, plus `0.03` m. A portal leaf's footprint turns with its hinge state by the renderer's own hinge rule.
- **The door in both rooms (modified content).** The proving door's pivot moves to its leaf edge by an offset edit, and both stages draw it: in front of the yard threshold, crossed with `W` into the picture, and in front of the chambers threshold, crossed with `S` toward the camera. Each leaf swings away from its threshold, so `open` and `ajar` clear the doorway while `closed` and `barred` stay across it. Waypoints do not move.
- **Portal crossing (new).** Within `0.5` m of a portal's waypoint, steering within `60°` of that room's crossing direction (taken from the door prop in that room), an `open` or `ajar` portal moves the body into the other room: onto its waypoint, or a clear point just inside if the waypoint is occupied (owner decision O-02). The stage swaps and the camera cuts. A `0.4` s lockout stops doorway ping-pong. `closed` and `barred` do not cross. A fully blocked landing leaves the body where it is and shows `landing_blocked` as text. Each crossing is logged.
- **The page drives the focus body (modified).** `PlaySession` passes the frame's steer to the focus body as `set_direct_steer` whenever it changes, and clears it on release, a focus change or a rejected steer. `browserMain` feeds it the result `applyInputFrame` already computes.
- **Proving operative goes direct (modified content).** The player operative is authored `'direct'`, and its yaw speed rises to `12` rad/s so it faces a reversal in about a quarter second; the yard walker stays a waypoint NPC.
- **A third room for testing (new content, owner request O-04).** The proving pack gains a record hall joined to the chambers by an `ajar` door. A `closed` postern links the far end of the yard to the far end of the hall, so opening it from the dev HUD closes a loop. Every room gets at least two collision props (box, barrel, multi-part stack, boulder), and an idle waypoint NPC, the clerk, stands in the hall (O-05).
- **Lost key on a context menu (fix, IN05D-CTXMENU-01).** The input state also releases every key on `contextmenu`, so a key-up swallowed by a macOS context menu cannot leave the body walking.

## Capabilities

### New Capabilities

- `direct-locomotion`: the direct locomotion mode, the steer effect, direct integration with facing, floor, disc and footprint blocking with edge sliding, the footprint and floor builder, portal hops with their lockout, and the session dispatching the page's steer to the focus body.

### Modified Capabilities

- `play-shell`: waypoint commands and floor clicks do not move a direct focus body and report `direct_body`; the connected-room command scenario uses a waypoint-mode body; the shown steer and the dev input readout drop the turn.
- `player-input`: the lost-key release list adds `contextmenu`; left or right alone steers sideways on the screen instead of turning in place (compass steering).
- `starter-hold-embodied-slice`: the operative is direct; a third room, a loop door, collision props and an idle clerk join the pack; every door is drawn in both rooms and pivots at its leaf edge; headless key walks cross the open and ajar doors both ways and are held by closed ones.

## Impact

- **Layers:** domain (locomotion mode, steer effect, direct integration and hop in kinematics, save codec), application (footprint and floor builder, coordinator geometry and refusal, `PlaySession` steer dispatch, shared hinge rule in `RenderFrameBuilder`), content (operative mode, door pivot and threshold placement), interfaces (page wiring, `contextmenu` release). **Four runtime layers and twelve tasks (eleven implementation tasks plus closing), beyond the three-layer and eight-task guideline; the owner approved this size (O-01, O-04, O-07).** Justification: the first player-visible consumer, a body that walks under WASD and through a door, needs every one of these layers. Splitting the domain and application half from the content and page half would leave the first change ending at tests with no observable consumer, which the review gates forbid. Each task still stays within three source files and ends green.
- **Code:** `src/domain/registries/EpochBlueprints.ts`, `src/domain/simulation/WorldState.ts`, `WorldEffectReducer.ts`, `KinematicsEngine.ts`, a new `src/domain/simulation/DirectLocomotion.ts`, `src/domain/persistence/WorldStateCodec.ts`; `src/application/simulation/SimulationCoordinator.ts`, a new `src/application/locomotion/` builder, `RenderFrameBuilder.ts`, `src/application/shell/PlaySession.ts`, `src/application/input/ControlFrame.ts`; `src/content/worlds/starterHoldPack.ts`, `src/content/scene/starterHoldStages.ts`, `starterHoldCharacterVisuals.ts`; `src/interfaces/composition/browserMain.ts`, `inputState.ts`, `playInput.ts`; their tests.
- **Ledger defects owned:** IN05D-CTXMENU-01 (fixed by the `contextmenu` release).
- **Dependencies:** depends on archived `05d-input-and-control-frame` (steer, latch, `applyInputFrame`) and `pre-05d-renderer-shape` (`resolvePropShape`, tessellation constants, `canDraw()`). No new package; read versions from `package.json` and the Node pin from `.nvmrc`.
- **Saves:** entity snapshots gain optional, validated fields (mode, steer, crossing lockout). Existing saves load unchanged, with each body's mode taken from the registry; hashes of states with no direct body are unchanged.
- **Downstream:** `05d-reference-driven-agent-playtesting` plays this build through real controls. `05d-arrival-hold-readability` uses the player's disc to hold NPC arrivals. `05e-modal-stack-use-and-menu` measures proximity use from the facing this change maintains and reuses the prop footprints. `audio-minimal` reads footsteps from direct movement.
- **Offline:** runtime and tests use no external API keys or cloud inference. All movement, collision and hop logic is pure and tested headless; only the final key-to-body check is manual on the reference Mac.
- **Docs:** README and AGENTS for domain, application, content and interfaces; `DESIGN_NOTES.md` status for Direct floor locomotion (Floor and footprints, Portal hop, Contracts) and the WASD disposition row; roadmap notes for the downstream changes.

## Non-goals

- NPC free roam, NPCs avoiding the player, and the arrival hold (`05d-arrival-hold-readability`).
- A `blocksMovement` flag or walk-over props: every stage prop blocks, and overhead parts are a recorded gap.
- A door-opening animation for the player (owner: may be asked for later, O-03); `ajar` crosses by the portal rule.
- Space-to-use, proximity targets, menus and the pause menu (`05e-modal-stack-use-and-menu`).
- Walls and solid decoration that are not props; stage edges are the only room boundary.
- Facing the mouse cursor, or aiming independently of travel; the body always faces where it walks.
- Running, crouching, jumping, stairs or height changes; direct bodies stay at authored floor height.
- Camera capture (`07-camera-directive-stack`) and settings such as hold-or-toggle movement (`05e-settings-model`).
- Footsteps and audio (`audio-minimal`).
- Moving NPCs onto direct mode or changing waypoint paths, separation or arrivals.
