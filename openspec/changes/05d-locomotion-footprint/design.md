# Design

## Proposal baseline

This section records the implementation state when the change was proposed, before tasks 4.5 and later owner refinements. Delivered task results are recorded in `task-evidence.md`.

What ships today, from the code:

- **Input.** `playInput.applyInputFrame` returns a frozen `LatchedSteer` (`{ steer: [x, z] | null, turn: 'left' | 'right' | null, latchedYawDegrees }`) every animation frame (D11 removes `turn`). It is empty unless the stage can draw and the game is neither paused nor in lab mode. Only the dev readout consumes it.
- **Kinematics.** `stepKinematics(state, dt, spaceKinds?, options?)` moves entities only along `activePath` waypoint hops, with arrivals, separation and cognitive timers. `SimulationCoordinator.tick` runs it at a fixed `1/60` s and reports `teleportEntityIds` for arrivals that change space. `stepFrame` returns the bare `KinematicsStepResult`. `stepYawTowards` and `normalizeAngleRadians` are private to `KinematicsEngine.ts`.
- **Entities.** `EntitySimulationState` already carries `walkSpeedMetersPerSec` and `yawSpeedRadiansPerSec`; yaw is `atan2(dx, dz)`.
  - `CharacterBlueprintSchema` has no locomotion mode. `EpochModulePackInput.characters` uses the parsed output type, so a `.default()` field would be required on every character literal. `separationWeight` is `.optional()` for that reason, and the registry spreads a default.
  - The save codec's entity schema is a strict object. `WORLD_EFFECT_REJECTION_REASON_CODES` in `WorldEffectReducer.ts` is a closed list.
- **Portals.** A portal is a prop whose `waypointId` is the near waypoint and whose `portalTargetWaypointId` is the far one; the coordinator builds `PortalEdge`s from the registry.
  - `RenderFrameBuilder.portalStateToHingeYaw` (module-private) gives `π/2` for `open`, `0.38` rad for `ajar`, and `0` for `closed` or `barred`. `ChiaroscuroStageRenderer` sets a prop group's `rotation.y` to `yawRadians + hinge`.
  - The two rooms overlap in world coordinates, so positions in different rooms cannot be compared.
- **Prop meshes.** `buildStagePropGroup` places a prop group at the stage prop's world `position`, with `rotation.y = yawRadians` and `scale = prop.scale`, and puts each part mesh at its `offset` inside the group. A part's ground position is therefore `position + R(yaw) · (scale ⊙ offset)`.
- **Proving slice.**
- **Yard:** waypoints `wp_glass_yard_gate [0, 0, 0]`, `wp_glass_yard_threshold [4, 0, −5.8]` and `wp_glass_yard_postern [2, 0, 3]`; its origin is `[2, 0, −1.4]`. The north wall opening is centered at local X `2` with width `1.6` m. The chambers door is at `[3.4, 0, −6.4]`, yaw `0`, with its hinge at the leaf edge and the leaf inside that opening.
  - **Chambers:** waypoints `wp_player_chambers_threshold [6, 0, 1]` and `wp_player_chambers_hearth [8, 0, 1]`, origin `[7, 0, 1]`. The chambers stage has no props.
  - Both stages are `12 × 10` m about their origin. Both rooms use camera yaw `0`, so `W` is `−Z` and `S` is `+Z`; `A` and `D` alone only turn (D11 makes them walk sideways).

## Goals / Non-Goals

**Goals:**

- A direct body walks along the page's compass steer, in eight screen directions, and turns to face its travel (D11).
- The floor edge, other bodies and prop footprints block it, with sliding along any face.
- An `open` or `ajar` door, drawn in both rooms, moves it into the next room with a visible stage change. The landing has fallbacks and a lockout, and a refusal is reported as text.
- The proving operative is walked from the browser; NPCs are untouched.
- Everything except the final key-to-body check is pure, deterministic and tested headless, including the input-frame-to-body seam.

**Non-Goals:** see the proposal. In particular there are no walls other than the floor edge, no mouse facing, no NPC avoidance of the player, no arrival hold, and no `blocksMovement` flag (D5).

## Decisions

### D1. The mode is an optional blueprint field; direct fields are optional and validated

- **Blueprint.** `CharacterBlueprintSchema.locomotionMode: z.enum(['waypoint', 'direct']).optional()`; absent means waypoint, following the `separationWeight` precedent (A2-01, A1-08). No fixture or existing literal changes, and parsed blueprints stay identical.
- **Entity fields.** `EntitySimulationState` gains three optional fields (tasks 1.1–3.2 shipped a fourth, `directTurn`, which task 4.4 removes, D11), each omitted at its default, so every existing state, golden digest and save hash is byte-identical:
  - `locomotionMode?: 'direct'`;
  - `directSteer?: readonly [number, number]`;
  - `portalHopCooldownSeconds?: number`.
- **Codec.** `WorldStateCodec` lists the three fields and validates them across fields. The steer must be finite with length in `(0, 1 + 1e-6]`. The lockout must be finite in `(0, 0.4]`; no lockout is stored only by omission, so it cannot hash two ways. Neither may appear without `locomotionMode: 'direct'`. A failure is the codec's existing validation error, so no world loads.
- **Shared constants.** `PORTAL_CROSSING_LOCKOUT_SECONDS` and `isValidDirectSteer` live in `WorldState.ts` because the codec (D1) and the reducer (D2) share them. `DirectLocomotion.ts` (D3) imports them rather than redefining them.
- **Load reconciliation.** `SimulationCoordinator.loadFromSlot` re-applies each entity's mode from the registered blueprint. A body that loads as waypoint drops any steer and lockout. The mode is authored, not dynamic, so an old save of the proving pack still lets the operative walk (A1-08). Geometry is derived from the launch and never saved.

### D2. `set_direct_steer` is a discrete effect with explicit rejection codes

- **Effect.** `WorldEffect` gains `{ type: 'set_direct_steer', entityId, steer: [x, z] | null }`.
- **Reducer.** `WORLD_EFFECT_REJECTION_REASON_CODES` gains `not_direct_body`, `invalid_steer` and `direct_body`. The reducer rejects:
  - an unknown entity (`unknown_entity`) or a waypoint body (`not_direct_body`);
  - a steer with a non-finite component, or a length of `0` or more than `1 + 1e-6` (`invalid_steer`).

  Otherwise it stores the steer (omitting null) and sets `activePath: []`. A `moving` phase becomes `idle`, so the existing pass never emits a stale `Blocked` for it (A1-15). Position and yaw are untouched.
- **Analog-ready.** A steer length below `1` walks proportionally slower, so analog input needs no contract change later (A3-05). Keyboard steers are unit length.
- **Waypoint refusal.** `move_entity_to_waypoint` on a direct body is rejected with `direct_body`. `requestWaypointMove` checks `paused`, then `unknown_entity`, then the direct mode (returning `direct_body` with no dispatch), and only then `zero_speed`.

The steer is a stored effect, not a per-step input, so saves and telemetry hold what the body is doing. Effects are recorded with the telemetry sequence number, which orders them against kinematics records. Advancing `worldTick` on every steer change was rejected, because other systems read the tick (A1-10).

### D3. Direct motion runs inside `stepKinematics`, after the waypoint pass, in fixed sub-steps

A new pure module, `src/domain/simulation/DirectLocomotion.ts`, owns:

- the constants `DIRECT_BODY_RADIUS_METERS = 0.22`, `PORTAL_CROSSING_RADIUS_METERS = 0.5`, `PORTAL_CROSSING_MIN_COS = 0.5` (60°), `PORTAL_CROSSING_LOCKOUT_SECONDS = 0.4`, `PORTAL_LANDING_FALLBACK_METERS = [0.25, 0.5]` and `DIRECT_MAX_SUBSTEP_SECONDS = 1/60`;
- the geometry types;
- the angle helpers `normalizeAngleRadians` and `stepYawTowards`, moved here and imported back by `KinematicsEngine.ts` (A2-12);
- the per-step function.

`StepKinematicsOptions` gains `directGeometry?` and `portalLinks?`. `KinematicsStepResult` gains the optional arrays `directSteps?`, `portalCrossings?` and `portalCrossingRefusals?`. Each is omitted when empty, so existing early-return literals and fixtures are unchanged (A1-15).

After the existing per-entity pass, the step splits `dt` into sub-steps of at most `1/60` s (A2-05, A3-09). In each sub-step, every direct body in sorted id order:

1. **Walks.** With a steer, yaw steps toward `atan2(sx, sz)` by at most `yawSpeed × h`. At an exact reversal `stepYawTowards` turns by increasing yaw, which is pinned by a test. Movement does not wait for facing (owner design: instant start and stop). The move `(sx, sz) × walkSpeed × h` goes through D4.
2. **Crosses portals.** See D6.

Each moving body is reported once per step as `directSteps: { entityId, spaceId, distanceMeters }`, for footsteps and noticing later (A3-04). Its cognitive phase is not `moving`. That is recorded here, so future readers of "who is walking" use `directSteps`.

A direct body takes no separation slide, but waypoint NPCs still treat it as a neighbour, because the spatial hash includes every embodied body (A3-14). Every direct body proposes against disc positions at the start of the sub-step. The conflict pass measures the complete swept relative-motion segment between every pair of direct proposals. If that sweep would come closer than `0.44` m, or deepen an overlap they started with, both keep their starting position for that sub-step while retaining any facing change; the symmetric rollback avoids both mid-step pass-through and entity-id priority. A waypoint NPC that moved earlier in the step can come up to one sub-step closer than `0.44` m, which the escape rule absorbs (A1-11).

### D4. Legality uses signed clearance, with sliding and an escape rule

Each limit gives a signed clearance, which is negative when broken:

- **Floor:** the minimum over the four sides of the distance inside the inset floor rectangle.
- **Disc** (another embodied body in the same space, not off stage): `distance − 0.44`.
- **Rectangle** (oriented, prop-local with slop): `signedDistance(point, rect) − 0.22`. Outside the rectangle this is the exact point-to-rectangle distance. Inside it is the negative of the depth to the nearest face (A1-03, A3-08).
- **Circle:** `distance − (radius + 0.22)`.

A candidate from a legal start is legal only when the complete swept segment keeps every clearance at least `−1e-9`; endpoint-only checks cannot tunnel through a thin blocker at a high authored speed. A body starting inside a limit may keep or improve its clearance within `1e-9` only while moving outward or tangent to that limit at the start. It may never break a new limit or initially move deeper into one it already breaks.

Each sub-step applies the X part, then the Z part. When a whole component would cross a limit, a fixed-iteration binary time-of-impact search keeps its longest legal prefix and drops the violating remainder, so a schema-valid high speed still reaches the blocker instead of freezing one stride away. If neither component advances, it finds the limit with the lowest clearance at the attempted full position, projects the full move onto the tangent at the body's current/contact normal, and keeps the longest legal prefix of that tangent (A1-01). A space with no geometry has no floor, so no candidate is legal and the body stands.

### D5. The application builds the geometry from the stages and the shape library

The new module `src/application/locomotion/DirectGeometry.ts` exports `buildDirectGeometry({ stages, shapes, spaces })`. It returns `{ spaces: ReadonlyMap<spaceId, DirectSpaceGeometry>, portalSides, warnings }`.

- **Floor.** The stage footprint is centred on `spaceOrigin(space waypoints)` and inset by `0.22` on every side.
- **Blockers.** Each stage prop resolves through `resolvePropShape`. An unresolvable prop gets no blocker and a warning naming the stage and prop (A1-13); `PlaySession` records the warnings as telemetry. Per part:
  - **Box:** a rectangle with centre `scale ⊙ offset` (X and Z) and half-extents `(width / 2 × scale.x, depth / 2 × scale.z)`, plus `0.03`.
  - **Cylinder, cone and icosahedron:** a circle at `scale ⊙ offset` with radius `rMax × max(scale.x, scale.z) + 0.03`. `rMax` is the larger radius for a cylinder. Every drawn vertex lies on the radius at any segment count or detail, so the circle contains the mesh without a square's corner standoff (A1-12, A3-10, A2-11).

  The blocker's pivot is the stage prop's world `position`, its yaw is `yawRadians`, and for a portal the builder bakes `hingeYawByState` from the renderer's rule. `RenderFrameBuilder` exports that rule as `portalHingeYawRadians` (renamed from its private function), so the angles stay application-owned render constants and domain only looks them up (A1-05).
- **Portal sides.** For each stage prop with `isPortal`, the side `(propId, spaceId)` gets a crossing direction: the prop's local `−Z` axis turned by its yaw, `R(yaw) · (0, −1)`.
- **No `blocksMovement` flag.** Every stage prop blocks. Overhead parts (a lintel or beam) would block the ground too; that is a recorded gap to revisit with walls and the first such prop (A1-06, A2-13).

### D6. Portal crossing

- **Links.** `SimulationCoordinator.setDirectGeometry(geometry)` stores the spaces and builds `PortalLink`s once, sorted by prop id: `{ propId, sides: [{ spaceId, waypointId, position, crossing: [x, z] }] × 2 }`.
  - A side's waypoint and space come from the registry edge.
  - Its crossing direction comes from `portalSides` for that prop in that space.
  - A side without a crossing direction, or a link whose waypoints are in the same space, never crosses from that side. A warning is recorded once (A1-02).
- **Trigger.** After a direct body moves in a sub-step, its lockout decreases by `h`, never below `0`. If it holds a steer and has no lockout, the first link side that meets all of these conditions moves it:
  - the body is in that side's space, within `0.5` m on XZ of that side's waypoint;
  - `dot(steerUnit, side.crossing) ≥ 0.5`;
  - the prop's `portalState` is `open` or `ajar`.

  This tests only the body's own room's direction and position, never cross-room coordinates (A1-02, A3-01).
- **Landing.** The candidates are the other side's waypoint, then that waypoint plus `−otherSide.crossing × 0.25` and `× 0.5`, which is a step into the other room (O-02). The first candidate that is legal in the other space, with no escape allowance, wins.
  - **Crossing:** the body's space, waypoint and position (including the authored height) become the other side's. It keeps its steer and yaw. The lockout becomes `0.4`, and `portalCrossings` reports `{ entityId, propId, fromSpaceId, toSpaceId }`.
  - **Refusal:** if no candidate is legal, the body stays and `portalCrossingRefusals` reports `{ entityId, propId }` (A3-03).
- **Telemetry and stage.** The coordinator logs a `portal_crossing` kinematics record for each crossing and refusal. `tick` adds crossing entities to `teleportEntityIds` (A2-06, A2-07). `PlaySession.frame` already resolves the resident stage from the focus body's space after the tick, and `RenderFrameBuilder` re-initialises its springs when the stage changes, so the camera cuts (A3-11). The new room then warms. The steer is empty while it does (D7), so the body stands, which is safe because the same steer cannot cross back.

### D7. `PlaySession` owns the geometry and the steer dispatch

- **Construction.** The constructor builds the geometry after the existing launch checks and calls `coordinator.setDirectGeometry`. It refuses a launch whose direct character's starting space has no stage, with an error naming both, before the world changes, as `assertStageFloors` does (A1-13). It records the builder's warnings as telemetry.
- **Steer input.** `PlayFrameInput` gains `steer?: { steer: GroundVector | null }`. The input is source-agnostic: the input layer owns when a steer starts and stops, so a later hold-or-toggle movement setting fits without changing this seam (A3-13).
- **Dispatch, before the tick:**
  - **Change only.** If the focus body is direct, `input.steer` is present and the steer differs exactly from what the body holds, `frame` dispatches one `set_direct_steer`.
  - **Rejection.** A rejected dispatch is followed by a clearing one, and the rejected value is remembered so it is not retried every frame (A1-09).
  - **No input.** An absent `input.steer` dispatches nothing, so existing tests and callers are unchanged.
- **Focus change.** `setFocusEntity` clears the previous direct focus body's steer.
- **Floor clicks.** `clickFloor` on a direct focus body returns `paused` when paused, otherwise `direct_body`, without querying waypoints.
- **Refused crossing.** A refusal for the focus body sets the session status to `landing_blocked`, which the play status shows as text.

`browserMain` passes the `LatchedSteer` that `applyInputFrame` returns as `input.steer` to `stepCampaignFrame`. It is already empty while warming, paused or in lab mode, so those states dispatch a clearing steer and the body stands (A3-12). That seam is tested by chaining `createPlayInput(...).applyInputFrame(frame)` into `session.frame` with a direct fixture body (A2-02).

### D8. Proving content: a direct operative, and the door drawn and crossable in both rooms

In this task waypoints do not move, so space origins, floors and existing waypoint tests are unchanged (A2-04). D10 then adds two waypoints when the third room arrives.

- **Operative.** `char_player_operative` gets `locomotionMode: 'direct'`; `char_yard_walker` stays waypoint.
- **Door shape.** The `oak_portal_door` part offset becomes `[0.6, 1.1, 0]`, so the group origin is the hinge at one leaf edge.
- **Yard door.** Crossed into the picture with `W`.
  - The former placement read as a freestanding door near the centre of the yard. The threshold is now at `[4, 0, −5.8]` and the door at `[3.4, 0, −6.4]`. The north wall spans local X `−6…1.2` and `2.8…6`, leaving a visible doorway centered over the threshold; the floor inset still includes the approach.
  - Crossing direction: `R(0) · (0, −1) = (0, −1)`, which is `W`.
  - It swings to `−Z`, away from the threshold. The open and ajar leaf clear the doorway; the closed and barred leaf span the doorway. The threshold remains reachable from the room side inside the walkable floor inset.
- **Chambers door.** The same prop `prop_chambers_door`, crossed toward the camera with `S`.
  - It sits at position `[6.6, 0, 1.6]` with yaw `π`, so the closed leaf spans X `5.4…6.6` at Z `1.6`, `0.6` m in front of the chambers threshold `[6, 0, 1]`.
  - Crossing direction: `R(π) · (0, −1) = (0, 1)`, which is `S`.
  - It swings to `+Z`, away from the threshold.
- **Clearances.** In every state each threshold is at least `0.6 − 0.07 − 0.03 = 0.5` m from its leaf, so landings are clear. The approach from the room side is unobstructed, so each threshold is reachable within `0.5` m. The closed leaf lies across the crossing line (A1-04, A2-03, A2-04, A3-02).
- **Yard doorway acceptance (task 4.5).** Geometry tests assert that the yard threshold and door align with the perimeter opening, the wall leaves the opening unobstructed, the room-side approach remains clear, and the closed leaf spans the opening. A headless key walk reaches the threshold and crosses to the chambers with the portal open; with it closed or barred, the leaf holds the operative in the yard. The reference-Mac run checks that the exit reads as a doorway and that the operative visibly passes through it.
- **Keys.** Yard → chambers: walk to the yard threshold and hold `W`; the body lands on the chambers threshold facing into the picture and walks on, away from the chambers door. Chambers → yard: walk to the chambers threshold (from the hearth with `W`+`A` or `S`+`A` diagonals) and hold `S`; the body lands on the yard threshold and walks toward the camera, away from the yard door.
- **Shared prop id.** The chambers stage lists the yard's portal prop under its own `formatPropSemanticId(chambers, prop_chambers_door)`. `RenderFrameBuilder` looks up the prop's state by id, so both leaves show the same state, and a portal click in either room sets it. Task 4.2 confirms that launch checks, the stage lab and the inspector accept a stage prop whose registry prop lives in the connected space. If one does not, it gets a narrowly scoped fix inside that task, recorded as an unplanned fix.

### D9. `contextmenu` releases every key (IN05D-CTXMENU-01)

`bindInputEvents` registers `contextmenu` on the window and calls `releaseAll()`. It never calls `preventDefault`, so the browser menu still opens, and the unbind function removes it with the rest.

### D10. A third room, a closed loop door, collision props and an idle clerk (owner request, O-04)

Task 4.5 extends the proving pack for collision and door testing. All positions are world metres.

- **Record hall.**
  - **Space:** `space_record_hall` ("Record Hall"), `indoor_room`, stone, `12 × 10` m stage.
  - **Waypoints:** `wp_record_hall_entry [20, 0, 2]`, `wp_record_hall_desk [22, 0, 0]` and `wp_record_hall_postern [20, 0, −2]`.
  - **Origin and floor:** origin `[21, 0, 0]`, floor X `15.22…26.78`, Z `−4.78…4.78`. An origin is the midpoint of the space's waypoint bounding box on X and Z, not their mean.
- **New waypoints elsewhere.**
  - **Chambers:** gains `wp_player_chambers_archway [7, 0, −2]`. Its origin moves to `[7, 0, −0.5]`, and its floor Z becomes `−5.28…4.28`.
  - **Yard:** gains `wp_glass_yard_postern [2, 0, 3]`. Its origin is `[2, 0, −1.4]`, and its floor Z is `−6.18…3.38`.
  - The yard threshold `[4, 0, −5.8]` and doorway opening are at the north perimeter. The remaining yard waypoints, postern and their leaf swing stay within the floor.
- **Hall door** (new portal `prop_record_hall_door`), chambers to hall, initially `ajar`:
  - **Chambers side:** threshold `wp_player_chambers_archway`, crossed with `W`. The door sits at `[6.4, 0, −2.6]` with yaw `0`, and the leaf swings `−Z`.
  - **Hall side:** threshold `wp_record_hall_entry`, crossed with `S`. The door sits at `[20.6, 0, 2.6]` with yaw `π`, and the leaf swings `+Z`.
- **Postern** (new portal `prop_record_hall_postern`), yard to hall, initially `closed`, at the far end of both rooms:
  - **Yard side:** threshold `wp_glass_yard_postern`, crossed with `S`. The door sits at `[2.6, 0, 3.6]` with yaw `π`, and the leaf swings `+Z`.
  - **Hall side:** threshold `wp_record_hall_postern`, crossed with `W`. The door sits at `[19.4, 0, −2.6]` with yaw `0`, and the leaf swings `−Z`.
  - Opening it closes the loop yard → chambers → hall → yard. It is opened with a portal request: a click on the leaf cycles `open → ajar → closed → barred`, so two clicks take it from `closed` to `open`, or the stage-lab portal buttons do it in one.
- **Door clearances.** Every door uses the `oak_portal_door` shape with its leaf `0.6` m beyond its threshold, as in D8. Every landing and approach is therefore clear in every state.
- **Doorway cues.** Every side of all three portals has paired stone jambs with a post, broad foot and cap. Their clear centre lane is `0.98` m before the operative radius, and each threshold remains more than `0.5` m from every jamb pivot. There is no lintel: the current collision projection treats overhead parts as ground blockers. The yard-to-chambers side keeps its split perimeter wall; the other five sides use the same paired jamb cue in their open rooms. Each jamb is a registered static prop.
- **Landings.** A crossing lands on the threshold, walking away from that room's door; the first fallback lies `0.25` m further into the room.
- **Collision props:**

  | Room | Props |
  | --- | --- |
  | Yard | `crate_prop` box at `[−2, 0, −2]`; `barrel_prop` cylinder (`radiusTop` and `radiusBottom` `0.35`, height `1.0`) at `[6, 0, 3]` |
  | Chambers | `crate_stack` multi-part (a `0.9` box at `[0, 0.45, 0]` and a `0.6` box at `[0.7, 0.3, 0.3]` beside it, so the footprint is an L-shaped union) at `[11, 0, 2]`; `barrel_prop` at `[3, 0, −3]` |
  | Hall | `boulder_prop` icosahedron (radius `0.5`) at `[24, 0, −3]`; `crate_prop` at `[17, 0, 0]` |

  Each prop is at least `1` m from every waypoint and off every door's approach. The new shapes join `STARTER_HOLD_SHAPES`. Each collision prop has its own `propId` (for example `prop_yard_crate`); only portal ids are shared across stages. Each collision prop is registered in the pack with `tier: 'static'`, so registry lookups and stage collision geometry refer to the same content object.
- **Hall space fields.** `tight_interior`, with an earshot and ambient mask like the chambers'.
- **Clerk.** `char_record_clerk`, a waypoint body with the default speeds, stands idle on `wp_record_hall_desk` with no behaviour. It gets a matching `CharacterVisualBlueprint` so it is drawn and collides as a disc. The dev HUD can still focus it and send it to waypoints.
- **Consumers updated in the same task.**
  - The starter-hold content tests that assert two spaces or exactly two characters.
  - `HIGHGLASS_IDS` in the content boundary test gains the new ids.
  - The root and section guides' "a portal" wording becomes "portals".
  - `PlayInput.test.ts` "walks the proving operative..." (moved to the yard walker in 4.2) asserts exact `waypointIds()` lists; they gain the new waypoints in authored `connectedSpaceIds` order. The orders are: yard `['space_player_chambers', 'space_record_hall']`, chambers `['space_glass_yard', 'space_record_hall']`, hall `['space_player_chambers', 'space_glass_yard']`. New waypoints are appended to each space's list.
  - **Ordering.** The hall is appended as the third space, and the clerk's visual is appended last, so tests that index `spaces[0]`, `spaces[1]` or `STARTER_HOLD_CHARACTER_VISUALS[0]` keep their meaning. The pack and stage header comments are updated.
  - Crossing directions are compared with `toBeCloseTo`, because `R(π)` gives floating-point residue.

### D11. Compass steering replaces the turn in place (owner revision O-07)

After walking the build from task 4.2, the owner found the tank-style controls hard to steer: `A` or `D` alone spun the body while `W`+`A` walked a diagonal, so the same key meant two different things.

**Industry practice.** Third-person and top-down games convert the movement keys into one camera-relative ground direction. Adjacent keys sum to a diagonal, which is normalised so it is not faster. The character turns toward its travel at a fixed rate (Unreal's "orient rotation to movement"), keeps its facing when the keys come up, and no key turns it in place. Fixed-camera games latch the camera reference while a key is held, so a camera cut does not reverse the walk. Mixing body-relative turning with camera-relative walking is a known trap. The shipped control frame already sums, normalises, cancels opposites and latches; only the turn in place and the slow facing differ.

- **Input (task 4.3).** `steerFromHeld` sums every held direction, so `A` alone gives `−right` and `D` alone `+right`; `W`, `S`, `A`, `D` and the four adjacent pairs give eight unit steers. Opposite keys cancel on their axis. `Steer` and `LatchedSteer` drop `turn`, and `SteerTurn` is removed. With no finite control yaw every move key gives no steer. The latch is unchanged.
- **Session (task 4.3).** `PlayFrameSteer` drops `turn`. The turn grace (`DIRECT_TURN_GRACE_SECONDS`, `MAX_TURN_GRACE_STEP_SECONDS` and the held-turn memory) is removed, and the session dispatches `turn: null` until task 4.4 removes the field. The dev readout drops the turn. A chord released a frame apart now dispatches one cardinal steer for that frame; it walks at most one frame's stride, and at `12` rad/s it can turn the facing up to `0.2` rad toward the cardinal, which stays if the player stops. That wobble is accepted without a debounce and checked in the manual run; if it reads badly, a one-frame release debounce in the input is the fallback (audit S-01).
- **Domain (task 4.4).** `set_direct_steer` loses `turn`, `EntitySimulationState` loses `directTurn`, the codec stops listing it (so a snapshot carrying it fails as an unknown field), the reducer drops the steer-and-turn rejection, and the direct step drops the turn-in-place branch. The coordinator's load reconciliation and the session's dispatch and clear stop naming it. Removing it, rather than keeping an unused capability, leaves one control model.
- **Facing (task 4.5).** The operative's `yawSpeedRadiansPerSec` rises from `6` to `12` rad/s (about `690°/s`, near the `500–720°/s` common in third-person games), so it faces a reversal in about `0.26` s. NPCs keep their speeds. The manual run records a feel verdict. While the facing catches up on a reversal the body walks backwards; if that reads badly, the fallback is a higher yaw speed (audit S-02).
- **Doors.** Both rooms use camera yaw `0`, so the screen directions are the world directions in D8 and D10: doors are still crossed with `W` or `S`, and `W`+`A`-style diagonals still reach thresholds.
- **Non-goal.** Facing the mouse cursor, or aiming independently of travel, is not part of this change.

### D12. Lab collision-footprint view and portal jambs

- The dev stage lab adds an off-by-default **Show collision outlines** toggle. In lab mode it displays depth-tested floor outlines for the resident stage's non-portal blockers using the same rectangle/circle dimensions, transformed offsets and world-space positions as direct locomotion. `PlaySession` supplies those derived blockers; the overlay subtracts the registered space origin before drawing. It is hidden outside lab mode, and its line resources are released with their resident stage graph. Portal leaves are excluded because their footprint rotates with portal state.
- Every portal side has two stone jamb props registered as static content. The paired posts, feet and caps frame the crossing point without a lintel that the current ground-only collision model would turn into a blocker. The yard perimeter wall remains split around the existing exit.
- The collision calculation and mesh builder use the same authored dimensions, offsets, yaw and stage coordinates. The outline is a practical in-game diagnostic for distinguishing a transform error from the tracking camera's perspective shift between a box's floor footprint and its top surface.

## Risks / Trade-offs

- **Visual doorway without wall collision.** Task 4.5 splits the yard's visible boundary wall around the exit, but walls are not movement blockers. A body can still walk around a door leaf or beyond the room's floor edge; only a portal crossing changes its room. Physical room-wall collision remains a later content and footprint concern.
- **Facing lags a reversal.** Movement starts instantly (owner design), so a 180° reversal shows the body moving backwards while its facing turns. At the operative's `12` rad/s (D11) that lasts about `0.26` s; NPCs keep `6` rad/s. Walk and yaw speeds are content values that can be tuned without code. The manual run records a feel verdict.
- **NPCs walk through the player** until `05d-arrival-hold-readability`. The escape rule keeps the player able to walk out.
- **Telemetry volume.** One effect is logged per steer change. Chord changes are a few per second, and the browser telemetry ring is capped at `2048` entries. A chord released a frame apart dispatches one extra cardinal steer for that frame, which moves the body at most one frame's stride.
- **Determinism.** The logic is pure, over sorted ids, fixed sub-steps and start-of-sub-step positions. Movement is identical for an identical effect log. A key change lands on a frame boundary, so a 30 fps and a 60 fps run can differ by one fixed step of movement. A save made mid-walk resumes the stored steer for one frame, until the page's first dispatch.
- **Test churn.**
  - `PlayInput.test.ts` "walks the proving operative to a connected-room command and swaps the stage" assumes a waypoint operative; task 4.2 moves it to the yard walker.
  - The door's `toMatchObject` in `StarterHoldStage.test.ts` changes with the offset.
  - The renderer hinge test is unchanged except for the rename.

## Open Questions

None. Owner decisions O-01 to O-07 (scope, landing, ajar, the third room and the loop door, the idle clerk, task 1.1's extra file, compass steering) are recorded in `finding-inventory.md`.
