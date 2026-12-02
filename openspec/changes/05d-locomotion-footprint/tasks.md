# Tasks

Use the default checkout. Each task is one green Conventional Commit. It touches at most three source or tooling files plus tests and the related section README/AGENTS.

This change has twelve tasks (eleven implementation tasks plus closing evidence) across four runtime layers (domain, application, content, interfaces). The owner approved this size (O-01, O-04, O-07). The first observable consumer, a body walked by WASD through a door, needs all four layers.

Tasks run inward-out. Tasks 1.1–3.1 add domain and application behaviour that the session consumes in task 3.2. The page wires the input frame to it in task 4.1, while the operative is still a waypoint body. Task 4.2 makes the operative direct, so G1 closes and the build never ships an operative that nothing can move. Tasks 4.3 and 4.4 replace the tank-style turn in place with compass steering after the owner walked the 4.2 build (O-07, design D11): the input and session first, then the domain field. Task 4.5 adds the third room, the loop door, props and the clerk for collision and door testing (O-04, O-05), and raises the operative's yaw speed.

Commit scopes name the inner layer. Tasks 1.2 and 2.2 also touch the application coordinator.

At every checkpoint:

- Run the named tests, `npm run verify` and `npm run defects -- reconcile --check`.
- Run the document-integrity procedure for that task's doc edits, folding its two lenses into the two task reviewer briefs.
- Obtain two independent task reviews. Before dispatch, read `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md` and use the list for the current framework.
- Record dispositions in `finding-inventory.md`.
- Inspect the scoped diff and pause for owner approval before commit.

## 1. Direct-mode contract

- [x] 1.1 Locomotion mode and direct entity fields. **Commit:** `feat(domain): add direct locomotion mode and entity fields`
  - **Files:**
    - `EpochBlueprints.ts` (design D1): optional `locomotionMode` on `CharacterBlueprintSchema`.
    - `WorldState.ts`: the optional `locomotionMode`, `directSteer`, `directTurn` and `portalHopCooldownSeconds` on `EntitySimulationState`, omitted at their defaults.
    - `WorldStateCodec.ts`: lists the fields and validates them across fields.
  - **Tests:**
    - **Blueprint:**
      - an absent mode parses without the field;
      - `direct` parses;
      - an unknown mode fails on its field.
    - **Codec:**
      - a direct body with steer, turn and lockout round-trips with an equal hash;
      - a half-length steer round-trips;
      - an old snapshot loads with an unchanged hash.
      - **Rejected:**
        - a non-finite steer;
        - a steer length of `0` or more than `1`;
        - a lockout of `0` or outside `(0, 0.4]`;
        - a steer and a turn together;
        - direct fields without the direct mode.
    - **Goldens:** the golden scenario digests are unchanged.
  - **Docs:** update `src/domain/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/domain tests/golden`, `npm run verify`.

- [x] 1.2 Steer effect, waypoint refusal and mode reconciliation. **Commit:** `feat(domain): add direct steer effect and refuse waypoint paths for direct bodies`
  - **Files:**
    - `WorldState.ts` (design D2): the `set_direct_steer` effect schema.
    - `WorldEffectReducer.ts`:
      - the new rejection codes;
      - `set_direct_steer`, including `moving` → `idle`;
      - `move_entity_to_waypoint` rejecting a direct body.
    - `SimulationCoordinator.ts`:
      - spawn copies `locomotionMode: 'direct'`;
      - `requestWaypointMove` checks `paused`, `unknown_entity`, `direct_body`, then `zero_speed`;
      - `WaypointMoveRequestStatus` gains `direct_body`;
      - `loadFromSlot` re-applies the registry mode and drops direct fields from a waypoint body.
  - **Tests:**
    - **Reducer:**
      - a steer is stored, the path is cleared, and position and yaw are unchanged;
      - a `moving` phase becomes `idle`;
      - clearing the steer;
      - rejection codes for a waypoint body, an unknown entity, a non-finite steer, zero and over-unit lengths, and a steer with a turn;
      - the path effect is rejected on a direct body with `direct_body`.
    - **Coordinator:**
      - it spawns the mode;
      - a request returns `direct_body` unpaused and `paused` paused, with the world unchanged;
      - `saveToSlot`/`loadFromSlot` keeps a direct body's steer, turn and lockout with an equal hash;
      - a save loaded into a registry with the other mode takes the registry's mode.
  - **Docs:** update the domain and application README and AGENTS.
  - **Verify:** `npx vitest run tests/unit/domain tests/unit/application`, `npm run verify`.

## 2. Direct motion

- [x] 2.1 Walking, facing, sliding and blocking. **Commit:** `feat(domain): walk direct bodies on the floor and around obstacles`
  - **Files:**
    - Add `src/domain/simulation/DirectLocomotion.ts` (design D3, D4):
      - the constants and geometry types (rectangle and circle blockers, with an optional `hingeYawByState`);
      - the moved angle helpers;
      - signed clearances, legality with the escape rule, and the tangent slide;
      - sub-stepped walk and turn;
      - `directSteps`.
    - `KinematicsEngine.ts`: import the angle helpers, `directGeometry` in the options, and the direct pass after the waypoint pass.
    - `src/domain/index.ts`: exports.
  - **Tests (`DirectLocomotion.test.ts`, `Kinematics.test.ts`):**
    - **Walking:**
      - 60 steps of `1/60` s at `1.4` m/s;
      - a unit diagonal at full speed;
      - a half steer at half speed;
      - a `0.25` s step does not tunnel through a `0.5` m footprint;
      - facing turns `0.1` rad per `1/60` s;
      - an exact reversal turns by increasing yaw;
      - turn in place left and right, own-frame;
      - release stops the body that step;
      - walk speed `0` only turns;
      - paused does not move;
      - `directSteps` reports distance.
    - **Blocking:**
      - the floor edge leaves the body between `0.22` m and `0.22` m plus one sub-step inside;
      - the straight edge slide;
      - the `45°` face slide;
      - discs keep `0.44` m;
      - other-space and off-stage bodies do not block;
      - box and circle footprints block at `0.22` m;
      - the rotation sense matches three.js `rotation.y`;
      - a hinged footprint turns by its baked angle per state, in the renderer's sense.
    - **Escape rule:**
      - from inside a disc, rectangle or outside the floor, penetration never increases over many random steers, and a reducing step is taken;
      - alternating steers from outside never enter a footprint;
      - a leaf that closes onto a body lets it walk out.
    - **Edge cases:**
      - no geometry means no move;
      - a world with no direct body steps exactly as before, with an equal hash.
  - **Docs:** update `src/domain/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/domain tests/golden`, `npm run verify`.

- [x] 2.2 Portal crossing and coordinator geometry. **Commit:** `feat(domain): move direct bodies through open portals`
  - **Files:**
    - `DirectLocomotion.ts` (design D6): links, crossing cone, lockout, landing fallbacks, `portalCrossings` and `portalCrossingRefusals`.
    - `KinematicsEngine.ts`: `portalLinks` in the options and the optional result arrays.
    - `SimulationCoordinator.ts`:
      - `setDirectGeometry` builds the links from the edges and the crossing directions, with warnings for sides without a direction and same-space links;
      - both are passed to every step;
      - `portal_crossing` telemetry for crossings and refusals;
      - crossings are added to `teleportEntityIds` in `tick`.
  - **Tests:**
    - **Crossing:**
      - an `open` crossing lands on the far waypoint and keeps steer and yaw;
      - both directions;
      - `ajar` crosses;
      - `closed` and `barred` do not.
    - **Not crossing:**
      - steering more than `60°` away does not cross, including along the doorway and back into the room;
      - a side without a crossing direction never crosses, and a warning is recorded.
    - **Lockout:** it holds for `0.4` s.
    - **Landing:**
      - an occupied waypoint lands on the `0.25` m fallback;
      - a fully blocked landing refuses and reports it.
    - **Coordinator:**
      - telemetry names the body, portal and spaces;
      - a tick marks the crossing in `teleportEntityIds`;
      - a coordinator save made after a crossing keeps the lockout with an equal hash (deferred from task 1.2);
      - existing coordinator and golden results are unchanged.
  - **Docs:** update the domain and application README and AGENTS.
  - **Verify:** `npx vitest run tests/unit/domain tests/unit/application tests/golden`, `npm run verify`.

## 3. Shell

- [x] 3.1 Floor, footprint and crossing builder. **Commit:** `feat(application): build direct floors, prop footprints and portal sides from shapes`
  - **Files:**
    - Add `src/application/locomotion/DirectGeometry.ts` (design D5): `buildDirectGeometry`, `FOOTPRINT_SLOP_METERS = 0.03`, portal sides and warnings.
    - `RenderFrameBuilder.ts`: export its hinge rule as `portalHingeYawRadians`, unchanged.
    - `src/application/index.ts`: exports.
  - **Tests (`DirectGeometry.test.ts`, `RenderFrameBuilder.test.ts`):**
    - **Floor:** `ox ± 5.78`, `oz ± 4.78` for a `12 × 10` stage.
    - **Footprints:**
      - a box is `0.48 × 0.48` half-extents;
      - scale, yaw and offset match the renderer's part placement;
      - multi-part union;
      - radial and icosahedron circles contain every vertex at the current tessellation constants;
      - a portal's baked hinge angles equal `portalHingeYawRadians`.
    - **Portal sides:** the crossing direction is `R(yaw) · (0, −1)`.
    - **Warnings:** an unresolvable prop is skipped with a warning naming it.
    - **Renderer:** the hinge angles are unchanged.
  - **Docs:** update `src/application/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/application`, `npm run verify`.

- [x] 3.2 Session steer dispatch. **Commit:** `feat(application): drive the direct focus body from the frame steer`
  - **Files:**
    - `PlaySession.ts` (design D7):
      - build and set the geometry, recording warnings as telemetry;
      - refuse a direct character without a stage;
      - `PlayFrameInput.steer`, with the `0.1` s turn grace;
      - dispatch on change before the tick;
      - clear on rejection without retrying;
      - clear on focus change;
      - `clickFloor` returns `paused` or `direct_body`;
      - status `landing_blocked` on a refused crossing.
  - **Tests (`PlaySessionControls.test.ts`, `PlaySessionStage.test.ts`, with a direct character in `PlaySessionFixtures.ts`):**
    - **Dispatch:**
      - holding a steer walks the focus body;
      - a held steer dispatches once;
      - release clears it and the body stops;
      - a sub-`0.1` s turn between chords is ignored, and a longer one turns;
      - an empty steer while paused, in lab mode or warming clears it, and the body stays still after;
      - no steer input dispatches nothing;
      - a focus change clears the old body;
      - a rejected steer clears and is not retried;
      - a waypoint focus body ignores the steer.
    - **Refusals:**
      - `clickFloor` anywhere and `requestMove` on a direct body report `direct_body`, or `paused` while paused, with the world unchanged;
      - a direct character with no stage refuses the launch.
    - **Crossing:**
      - a crossing swaps the resident stage that frame and the camera does not blend;
      - a refused crossing shows `landing_blocked`.
  - **Docs:** update `src/application/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/application`, `npm run verify`.

## 4. Page and proving slice

- [x] 4.1 The page drives the focus body. **Commit:** `feat(interfaces): walk the focus body from the input frame`
  - **Files:**
    - `browserMain.ts` (design D7): pass `applyInputFrame`'s result as the frame input's `steer`.
    - `inputState.ts` (design D9): release on `contextmenu` without preventing it.
  - **Tests:**
    - **`InputState.test.ts`:**
      - `contextmenu` releases held keys and pending presses;
      - it does not call `preventDefault`;
      - unbind removes it.
    - **`PlayInput.test.ts` (with a direct fixture body):**
      - `createPlayInput(...).applyInputFrame` holding `W` chained into `session.frame({ steer })` walks the body along the latched forward;
      - with the game paused, in lab mode or `canDraw` false, the same chain stands it still.
  - **Docs:** update `src/interfaces/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/interfaces`, `npm run verify`.

- [x] 4.2 The operative walks the starter hold. **Commit:** `feat(content): make the starter operative direct and draw the door in both rooms`
  - **Files:**
    - `starterHoldPack.ts` (design D8): the operative is `direct`.
    - `starterHoldStages.ts`:
      - the door part offset `[0.6, 1.1, 0]`;
      - the yard door at `[3.4, 0, −0.6]` with yaw `0`;
      - the chambers door at `[6.6, 0, 1.6]` with yaw `π`.
  - **Tests (`StarterHoldStage.test.ts`, `PlayInput.test.ts`, `PlaySessionStage.test.ts`):**
    - **Pack:**
      - the operative is direct and the walker is waypoint;
      - the yard walker's headless crossing and barred tests still pass.
    - **Door geometry:**
      - every passable landing and approach is clear in every door state;
      - the closed leaf lies across the crossing line;
      - each crossing direction is `W` in the yard and `S` in the chambers.
    - **Headless key walks on the starter launch** (chained input frames, as in 4.1):
      - hearth to chambers threshold, `S` into the yard, `W` back into the chambers, with the door `open`, then `ajar`;
      - it stays in its room and is held by the leaf when `closed` or `barred`.
    - **Prop sharing:** launch checks, the stage lab and the inspector accept the chambers stage's prop whose registry prop is in the yard (design D8). Any narrow fix this needs is recorded.
    - **Updated test:** `PlayInput.test.ts` "walks the proving operative to a connected-room command and swaps the stage" now uses the yard walker.
  - **Docs:** update `src/content/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/content tests/unit/application tests/unit/interfaces`, `npm run verify`.

- [x] 4.3 Compass steer. **Commit:** `feat(application): steer the direct body by compass directions`
  - **Size:** three source files plus a one-line removal from the application barrel, `src/application/index.ts`, which re-exports `SteerTurn` and `DIRECT_TURN_GRACE_SECONDS` (audit C-01).
  - **Files:**
    - `ControlFrame.ts` (design D11): `steerFromHeld` sums every held direction, so `A` or `D` alone steers sideways on the screen; `turnFromHeld` is removed; `Steer` and `LatchedSteer` drop `turn`; `SteerTurn` is removed; the latch's no-yaw branch returns no steer.
    - `PlaySession.ts`: `PlayFrameSteer` drops `turn`; `DIRECT_TURN_GRACE_SECONDS`, `MAX_TURN_GRACE_STEP_SECONDS`, `heldTurn`, `heldTurnSeconds` and their reset are removed, along with the `DirectTurn` import; `applyFrameSteer` drops its now-unused `dtSeconds` parameter; the dispatch and clear send `turn: null` until task 4.4.
    - `playInput.ts`: `NO_STEER`, `InputReadoutState`, `formatInputReadout` and its doc comment drop the turn.
    - `src/application/index.ts`: drop the `SteerTurn` and `DIRECT_TURN_GRACE_SECONDS` exports.
  - **Tests:**
    - **`ControlFrame.test.ts`:** the turn assertions (left or right alone, and the latch with no yaw) are rewritten:
      - each of the eight directions at yaw `0`, with `A` alone `[−1, 0]` and `D` alone `[1, 0]`;
      - `W`+`S` and `A`+`D` cancel, and `A`+`D`+`W` is forward;
      - the basis follows the yaw for a sideways key;
      - no finite yaw gives no steer for `A` alone;
      - the remaining latch scenarios still pass, and a sideways key held across a room change keeps its direction.
    - **`PlaySessionControls.test.ts`:** every `PlayFrameSteer` literal drops `turn` (expected `set_direct_steer` effects keep `turn: null` until 4.4); the turn-grace tests are replaced by a sideways steer that walks the body along `+X` and turns its facing to `π / 2`; release, focus change and rejection still clear the steer.
    - **`PlaySessionStage.test.ts`:** its `PlayFrameSteer` literals drop `turn`.
    - **`PlayInput.test.ts`:**
      - the `.turn` assertions while warming, paused and in lab mode are removed, and the "no steer or turn" test is retitled;
      - the readout strings drop `turn …`, and the readout shows `steer 1.00, 0.00` while `D` is held;
      - `A` alone chained from `applyInputFrame` into `session.frame` walks the operative screen-left;
      - the 4.2 key walks still cross the doors.
  - **Docs:** update `src/application/README.md` and `AGENTS.md` (the `steerFromHeld` turn, the no-latch turn and the grace), and `src/interfaces/README.md` and `AGENTS.md` where they describe the readout.
  - **Verify:** `npx vitest run tests/unit/application tests/unit/interfaces`, `npm run verify`.

- [x] 4.4 Retire turn-in-place from the domain. **Commit:** `refactor(domain): remove the direct turn in place`
  - **Scope justification:** this is removal only, of one field, across its type, codec, reducer, step and two application callers. It touches up to seven source files (`WorldState.ts`, `WorldStateCodec.ts`, `WorldEffectReducer.ts`, `DirectLocomotion.ts`, `src/domain/index.ts` for the `DirectTurn` export, `SimulationCoordinator.ts`, `PlaySession.ts`), beyond the three-file rule. Splitting it would leave a commit whose type and codec disagree. The owner approved the task (O-07).
  - **Files (design D11):**
    - `WorldState.ts` and `src/domain/index.ts`: remove `directTurn` and `DirectTurn`.
    - `WorldStateCodec.ts`: stop listing `directTurn`, so a snapshot carrying it fails as an unknown field.
    - `WorldEffectReducer.ts`: `set_direct_steer` loses `turn`, and `invalid_steer` loses the steer-and-turn case.
    - `DirectLocomotion.ts`: remove the turn-in-place branch and the `directTurn` check in the idle test; a body with no steer neither moves nor turns.
    - `SimulationCoordinator.ts` and `PlaySession.ts`: the load reconciliation, dispatch and clear stop naming the turn.
  - **Tests (`DirectLocomotion.test.ts`, `DirectLocomotionContract.test.ts`, `SimulationCoordinator/direct-locomotion.test.ts`):**
    - the turn-in-place and steer-and-turn tests are removed;
    - a snapshot carrying `directTurn` is rejected;
    - a body with no steer neither moves nor turns;
    - a coordinator save with a steer and a lockout round-trips with an equal hash.
  - **Docs:** update `src/domain/README.md` and `AGENTS.md`, and `src/application/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/domain tests/unit/application`, `npm run verify`.

- [x] 4.5 A third room, a loop door, props and a clerk. **Commit:** `feat(content): add the record hall, the postern, collision props and a clerk to the starter hold`
  - **Files:**
    - `starterHoldPack.ts` (design D10):
      - the record hall space and waypoints;
      - the chambers archway and yard postern waypoints;
      - the hall door (`ajar`) and postern (`closed`) portals;
      - the updated `connectedSpaceIds`;
      - `char_record_clerk`;
      - the operative's `yawSpeedRadiansPerSec` becomes `12` (design D11).
    - `starterHoldStages.ts`:
      - the hall stage;
      - both new doors in both of their rooms;
      - the new shapes (`barrel_prop`, `boulder_prop`, `crate_stack`, `doorway_jamb`);
      - paired registered jambs at every portal side, clear of the crossing lane;
      - two collision props per room.
      - move the yard-to-chambers threshold and door to a visible perimeter opening, splitting the yard boundary wall around the doorway while keeping its approach and portal landing clear.
    - `starterHoldCharacterVisuals.ts`: the clerk's visual.
    - `PlaySession.ts`: expose non-portal derived collision footprints and per-space origins for diagnostics.
    - `stageLabPanel.ts`, `browserMain.ts`, `CollisionFootprintOverlay.ts`: add an off-by-default, lab-only toggle drawing the resident stage's exact non-portal blocker footprints.
  - **Tests (`StarterHoldStage.test.ts`, `PlaySessionStage.test.ts`, `PlayInput.test.ts`):**
    - **Pack:**
      - three spaces, three portals with their initial states, and exactly three characters with their modes;
      - the operative's yaw speed is `12` rad/s and the NPCs' are unchanged;
      - every character has a visual;
      - the stage directory covers every space.
    - **Geometry:**
      - every landing and approach is clear for all three portals in every state;
      - each closed leaf lies across its crossing line;
      - the yard exit aligns with its perimeter wall opening, the wall does not cover the opening, and the open door permits the operative to cross while a closed or barred leaf blocks the passage;
      - each clutter prop is at least `1` m from every waypoint and off every approach; doorway jambs remain clear of their thresholds and walk lanes;
      - each room has at least two props, with box, radial and multi-part shapes used.
      - the collision overlay uses the same offset, yaw, extents/radius and world-to-stage transform as direct movement, and releases its Three.js resources with the stage graph.
    - **Headless key walks:**
      - yard to chambers and back through the perimeter exit;
      - chambers to hall through the ajar door and back;
      - the closed postern holds the operative in the yard and in the hall;
      - opened by `requestPortalState`, the postern carries it from the hall to the yard;
      - walking into a prop and into the clerk holds it clear and slides it.
    - **Lab diagnostic:** the collision-footprint toggle draws outlines when lab mode is active, hides them when toggled off or lab mode ends, and draws no portal leaf outline with a stale hinge state.
    - **Updated tests:**
      - the existing two-space and two-character assertions;
      - `HIGHGLASS_IDS`;
      - the exact `waypointIds()` lists in `PlayInput.test.ts`, in the design D10 `connectedSpaceIds` order.
    - **Ordering:** the hall is the third space and the clerk's visual is last; the header comments are updated.
  - **Manual evidence (reference Mac), recorded in `measurements.md` in this change:**
    - **Walking:**
      - `W`, `S`, `A`, `D` and the four diagonals walk the operative up, down, left, right and diagonally on the screen at a steady speed, and it turns to face its travel;
      - releasing stops it and it keeps its facing;
      - crossing a door with a key still held keeps walking the same way;
      - releasing a diagonal one key at a time leaves the facing settled close to the diagonal (design D11 chord wobble);
      - a feel verdict on walk and turn speed, including the reversal.
    - **Blocking:**
      - it stops at the floor edge and slides along it;
      - it is blocked by every door leaf in each room, by each collision prop (box, barrel, multi-part stack and boulder) and by the yard walker and the clerk, sliding along them.
    - **Doors:**
      - it crosses the chambers door from the yard with `W` and from the chambers with `S`, and the room visibly changes each time;
      - from the normal camera, the yard door reads as an exit at the room perimeter and the operative visibly passes through it when open;
      - the ajar hall door crosses both ways;
      - the closed postern does not cross from the yard or the hall;
      - once the postern is opened (two leaf clicks through `barred`, or the stage-lab buttons), the loop yard → chambers → hall → yard walks through;
      - `barred` does not cross.
    - **Pause and lab:** pause and lab mode stop it.
    - **Lost keys:** a Ctrl-click context menu while holding `W` stops it.
    - **Frames:** the frame readout while walking.
  - **Docs:** update the content, application, interfaces, tests and root README/AGENTS guides for the new rooms, registered doorway jambs, collision overlay and its test ownership; update the root pack summary ("a portal" becomes "portals").
  - **Verify:** `npx vitest run tests/unit/content tests/unit/application tests/unit/interfaces`, `npm run verify`, manual checks above.

## 5. Closing evidence

- [ ] 5.1 Closing evidence. **Commit:** `chore(locomotion): close direct locomotion evidence`
  - **Scope:**
    - Complete the G1–G6 scenario matrix: every spec scenario mapped to a named test or manual evidence, with its result.
    - Resolve the owned ledger defect IN05D-CTXMENU-01 with the checked commands, with evidence and an independent review.
    - Update `DESIGN_NOTES.md`:
      - Direct floor locomotion: Input and walk, Floor and footprints, Portal hop and Contracts are shipped, with the landing interpretation (O-02), ajar crossing by rule (O-03), circle footprints, compass steering (O-07) and the overhead-part gap;
      - the Input and walk bullets: record the owner's compass revision (O-07) against the lines saying `A` and `D` alone turn in place and that the readout shows a turn, keeping the owner's wording;
      - the play-shell Contracts line naming the first loadable pack gains the record hall and the clerk;
      - the status index row;
      - the WASD disposition row.
    - Update `openspec/roadmap.yaml`:
      - this row's `specs_modified` lists `(new) direct-locomotion`, `player-input` and `starter-hold-embodied-slice`;
      - the `05d-arrival-hold-readability` note: it uses the player disc radius, the escape rule and `directSteps`;
      - the `05e-modal-stack-use-and-menu` note: it reuses the prop footprints, facing and the `landing_blocked` text;
      - the `audio-minimal` note: footsteps read `directSteps`.
    - Update the main `starter-hold-embodied-slice` Purpose ("two-space" becomes three rooms) directly in `openspec/specs/` after archive, as the schema requires for Purpose edits.
    - Finalize `finding-inventory.md` and record unplanned fixes.
    - Obtain the six delivery reviews and write `final-reviews.yaml`.
  - **Verify:** `openspec validate 05d-locomotion-footprint --strict`, `npm run verify`, `npm run defects -- reconcile --check` with no open defect owned by this change, delivery review record, clean scoped diff.

## Workflow follow-up

- Present the completed artifacts for owner approval before apply.
- After delivery, obtain separate owner archive approval and run `npm run change:archive -- 05d-locomotion-footprint`.
