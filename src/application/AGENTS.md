# Agent Guide — Application Layer (`src/application/`)

## Strict Guardrails (Enforced by `npm run verify`)

1. **Allowed Imports**: May import from `src/domain/` (`src/domain/index.js`) and `zod` only, plus sibling modules inside `src/application/`.
2. **Forbidden Imports**: Must NEVER import from `src/infrastructure/`, `src/interfaces/`, `src/content/`, `three`, or `@huggingface/transformers`. ESLint `no-restricted-syntax` and `no-restricted-imports` on `src/application/**/*.ts` forbid ambient `Math.random`, `Date` / `performance` wall time, `node:` imports, `require()`, and non-literal dynamic `import()`; golden harness stubs in `tests/golden/` are exempt because they are outside this glob.
3. **Port-Driven Orchestration & Telemetry**: Communicate with session logging/compaction (`SessionTelemetryPort`), save/load persistence (`SaveSlotRepositoryPort`), and 3D rendering exclusively through abstract port interfaces defined in `src/domain/` or `src/application/`. Ensure `SimulationCoordinator` (`tick`, `stepFrame`, `dispatchEffects`, `pulseCognitiveScheduler`, `exportLegacyState`, `saveToSlot`, `loadFromSlot`) and future use cases emit structured session telemetry events. `tick` owns portal truncation, capped fixed substeps, a single cognitive pulse per frame, and render pose snapshots with interpolation `alpha`; legacy callers may still use `stepFrame` for single-pass integration.
   Resolve legacy blueprints through the pure runtime resolver on construction and load. Retain immutable clamp notes, emit one structured phase-aware warning per saturation, and catch only those warning writes so later notes are attempted. Prepare load data locally and record `load_slot` before publishing any restored coordinator fields; a required load-record failure leaves prior state intact. Reset `fixedStepAccumulatorSeconds` to `0` when publishing a loaded world. Do not rewrite saved world entities when resolving blueprints on load.
   Use the domain world codec for save/load; it owns the version-two snapshot, version-one migration, nested validation and inner/outer epoch and tick checks. Keep raw custom slices and their version sidecar separate. Bind the optional `StateSliceRegistry` to the initial and restored slice stores. Treat absent version metadata as version one, retain unknown values and versions, and reject malformed containers, orphaned/future versions and failed migrations before publishing the loaded world or RNG. Keep `set_state_slice` effects inside the registered validation boundary. A `save_slot` telemetry failure after repository success is best effort; repository failures still propagate.
   Require a registry bound to the requested epoch. Stamp its primary pack ID/version on save and reject epoch, pack ID or version mismatches before decoding and publishing a load. Earlier campaign ticks under the current pack version remain loadable; do not infer a pack for an old identity-free envelope.
4. **Human-Paced Gameplay vs. Fast-Eval Pacing**: Always respect `WorldState.pacingConfig` (`DEFAULT_GAMEPLAY_PACING_CONFIG` for live 60Hz gameplay with `MAX_CATCHUP_STEPS_PER_FRAME` fixed substeps per `tick` and `maxCognitiveEvaluationsPerPulse = 1`; `FAST_EVAL_PACING_CONFIG` for millisecond headless tests and AI evaluations). Legacy `stepFrame` still clamps raw dt to `MAX_FRAME_DT_SECONDS` when `allowUnclampedFrameDt` is false.
5. **Pure Frame Building & Epoch-Agnostic Visual Blueprints**: Keep 3-Layer Visual Blueprint schemas (`SceneVisualBlueprints.ts`), 3rd-person tracking camera bounds, yaw/pitch/distance camera placement, critically damped spring transitions, de-anchored debug camera state, entity poses for the drawn stage's space only (in entity-id order), tick pose interpolation (stage-local position and shortest-arc yaw from `tickInterpolation`; teleports snap to post-tick poses), and behind-camera-guarded (`clipW <= 1e-5`) 3D-to-NDC floating debug inspector card projections (`RenderFrameBuilder.ts`) in pure TypeScript with open identifier tokens so they can be tested in `tests/unit/application/` without a browser or WebGL context.
   Use domain `validateEntityId` in character root and part semantic-ID formatting. Registration and snapshot decoding reject malformed IDs before a frame; keep the frame builder's existing defensive formatting without adding new frame-path validation.
6. **Zero `any`**: Implicit and explicit `any` are forbidden.

## Shape descriptors

- Keep the shape schema, tessellation constants and `resolvePropShape` in `rendering/ShapeDescriptor.ts`. Shape tables and exemplar shape ids belong in content and arrive through the launch payload.
- Look up library keys only with `Object.hasOwn`, so inherited names such as `constructor` are misses. Keep entry and part objects strict; add later entry fields explicitly. Library keys are matched untrimmed, and an own `__proto__` key is rejected.
- The resolver does not mutate its inputs. Its prop surface is `prop.surfaceMaterial ?? entry.surface`, and each part's surface is `part.surface ?? prop surface`.

## Tracking camera

- Place the camera from the smoothed yaw, pitch and distance around the smoothed look-at; never add the volume `offset` as a position. Read only `|offset|`, floored at `CAMERA_MIN_DISTANCE_METERS` when shorter or non-finite, and multiply by `CAMERA_ZOOM_OUT_FACTOR` when `zoomedOut` is set.
- Emergency and burn modifiers change the target pitch only; the look-at stays on the focus. Reduced motion zeroes the modifiers and snaps pitch, yaw and distance; look-at and FOV still ease.
- Reset any non-finite camera spring to its target before stepping. Clamp the placed pitch to `±89°` so modifiers cannot flip the camera over the target. `controlYawDegrees` is the target volume yaw normalised to `(-180, 180]`, not the spring yaw.

## Control frame and steer

- Keep `input/ControlFrame.ts` pure: no DOM, key codes, content ids or wall time. `PlayAction` names actions, including the free-cam ones; key codes stay outside application.
- The basis is forward `(-sin θ, -cos θ)` and right `(cos θ, -sin θ)` in stage `(x, z)`: yaw `0` gives forward `-Z` and right `+X`, and yaw `90` gives forward `-X` and right `-Z`.
- `steerFromHeld` normalises the summed move directions, returns `null` for a zero or non-finite sum, and returns a `left`/`right` turn only when neither forward nor back is held and exactly one of left or right is.
- `createSteerLatch().step(held, control, currentStageId)` latches only a finite yaw whose `stageId` equals `currentStageId`, keeps it while any move action is held (including across a room change), and clears when none is. Without a latch it reports no steer, but still reports a turn. Results are frozen. Gating on pause, lab mode and `canDraw()` belongs to the caller.

## Adding New Application Use Cases or Coordinators

1. Place application coordinators, the play session, headless harnesses, and pure frame builders in dedicated subdirectories (e.g., `src/application/simulation/`, `src/application/headless/`, `src/application/shell/`, `src/application/rendering/`). Use `runScenario` for golden scripts; advance simulation with `tick` only, combine checkpoint digests with persisted RNG, and reject non-finite scripted `dtSeconds`.
2. Re-export public classes, interfaces, schemas, and constants from `src/application/index.ts`.
3. Add deterministic unit tests in `tests/unit/application/<UseCaseName>.test.ts`.
4. Update both `src/application/README.md` and `src/application/AGENTS.md` and run `npm run verify`.

## Waypoint requests

- Do not import content packs. Build the space list and space-kind directory from `EpochModuleRegistry.getAllSpaces()` when the coordinator is constructed.
- `requestWaypointMove` returns `paused` or `unknown_entity` before `dispatchEffects`. On a planned path, dispatch only `move_entity_to_waypoint`. Leave a deliberating entity in that phase. `already_there`, `blocked`, and `unknown_waypoint` do not change `WorldState`.
- `requestSetPortalState` dispatches the existing `update_prop_state` effect. An unknown prop returns `unknown_prop`.
- On an unpaused frame with `dtSeconds > 0`, truncate active paths once, including the hop off the current waypoint, and then call `stepKinematics` with the space-kind directory. Do not read portal state again during that step.
- `dispatchEffects` still calls `applyWorldEffects` while `WorldState.paused` is true. `advanceTick: true` may still increment `worldTick`; omit it while frozen to hold the discrete tick. Player verbs (`requestWaypointMove`, `requestSetPortalState`) still return `paused` before dispatch.

## Play session

- Keep `PlaySession` in `src/application/shell/PlaySession.ts` and re-export it from `src/application/index.ts`. Do not import `src/content/`, `three`, or DOM. `STARTER_HOLD_CHARACTER_VISUALS`, `STARTER_HOLD_STAGE_DIRECTORY` and `STARTER_HOLD_SHAPES` are a launch payload supplied by the caller.
- `PlaySessionLaunch.stages` is keyed by `spaceId`. Throw when `stage.spaceId` does not equal that key.
- `PlaySessionLaunch.shapes` is replaced together with the stages and theme. Before stage floors are checked or a stage is resolved, parse it with `ShapeLibrarySchema` and run `checkStageShapes`. Throw one error naming the invalid library keys, or every miss as stage, prop and `kitbashId`. This interim check moves into launch validation later.
- `frame` calls `coordinator.tick` with wall-clock `dt`, resolves the resident stage, then `buildFrame` with `tickInterpolation` from `getLastTick()`. Forward `reduceMotionAndFlashing` when the caller sets it. Forward `aspect` only when it is finite and greater than `0`.
- An unregistered focus space keeps the resident stage and sets status `missing_stage`. A registered space change returns the previous `stageId` as `releasedStageId`. The first resolve, when no stage was resident, returns `null`.
- `clickFloor` takes world meters. While paused it returns `paused` and does not query waypoints. A point farther than `FLOOR_WAYPOINT_RADIUS_METERS` (`1.5`) from every waypoint in the focus entity's space returns `miss`.
- The space origin is the center of that space's waypoints on X and Z, with Y at 0 (`rendering/SpaceFrame.ts`). `frame` passes it as `spaceOrigin`. Entity positions and stage prop positions subtract it. The camera follows the focus entity only when that entity's `spaceId` is the stage's `spaceId`; otherwise the look-at stays at the stage center. `focusPositionOverride` is already stage-local. `getSpaceOrigin` returns the drawn stage's origin so a stage-local floor hit can be converted with `toWorld` before `clickFloor`. `focusSharesDrawnSpace` is false when the focus entity has left that stage. A waypoint whose local XZ is outside the stage footprint throws from the constructor and does not change `WorldState`. Authored waypoint Y is kept.
- `requestMove` calls `requestWaypointMove`. `requestPortalState` calls `requestSetPortalState`. Both store the returned status.
- `setFocusEntity` on an unknown id sets status `unknown_entity`, leaves the focus unchanged, and returns `null`. A known id resolves the resident stage before the method returns.
- `setFreeCamOffset` changes the camera offset and does not write an entity position. `setPaused` toggles only the domain freeze bit and cannot unpause while `labMode` is true. `setLabMode` enters inspector ergonomics, sets the freeze bit on entry, and de-anchors the camera; clearing lab mode only drops de-anchor and leaves the freeze bit as-is until `setPaused(false)`. A known `setFocusEntity` restores `ready` unless the focus space has no stage (`missing_stage`). `requestMove`, `requestPortalState`, and successful `clickFloor` paths refresh `this.status` before returning. A floor `miss` leaves the prior status. `frame` forwards `cameraDeAnchored` without `debugMode`, so free-cam does not build inspector cards.
- The zoom-out flag is session state: `toggleZoomOut` and `isZoomedOut` own it, `frame` always passes `zoomedOut`, and room changes, pause and lab mode leave it alone. `setCameraFocusOverride(point | null)` copies a stage-local point and `frame` passes it as `focusPositionOverride`; `null` and any resident-stage change clear it, so a stale point is never framed in another room. `getCameraFocusOverride` reads it. Player input must not call `setCameraFocusOverride`.
