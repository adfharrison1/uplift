# Agent Guide — Application Layer (`src/application/`)

## Strict Guardrails (Enforced by `npm run verify`)

1. **Allowed Imports**: May import from `src/domain/` (`src/domain/index.js`) and `zod` only, plus sibling modules inside `src/application/`.
2. **Forbidden Imports**: Must NEVER import from `src/infrastructure/`, `src/interfaces/`, `src/content/`, `three`, or `@huggingface/transformers`.
3. **Port-Driven Orchestration & Telemetry**: Communicate with session logging/compaction (`SessionTelemetryPort`), save/load persistence (`SaveSlotRepositoryPort`), and 3D rendering exclusively through abstract port interfaces defined in `src/domain/` or `src/application/`. Ensure `SimulationCoordinator` (`stepFrame`, `dispatchEffects`, `pulseCognitiveScheduler`, `exportLegacyState`, `saveToSlot`, `loadFromSlot`) and future use cases emit structured session telemetry events.
   Resolve legacy blueprints through the pure runtime resolver on construction and load. Retain immutable clamp notes, emit one structured phase-aware warning per saturation, and catch only those warning writes so later notes are attempted. Prepare load data locally and record `load_slot` before publishing any restored coordinator fields; a required load-record failure leaves prior state intact. Do not rewrite saved world entities when resolving blueprints on load.
   Use the domain world codec for save/load; it owns the version-two snapshot, version-one migration, nested validation and inner/outer epoch and tick checks. Keep raw custom slices and their version sidecar separate. Bind the optional `StateSliceRegistry` to the initial and restored slice stores. Treat absent version metadata as version one, retain unknown values and versions, and reject malformed containers, orphaned/future versions and failed migrations before publishing the loaded world or RNG. Keep `set_state_slice` effects inside the registered validation boundary. A `save_slot` telemetry failure after repository success is best effort; repository failures still propagate.
   Require a registry bound to the requested epoch. Stamp its primary pack ID/version on save and reject epoch, pack ID or version mismatches before decoding and publishing a load. Earlier campaign ticks under the current pack version remain loadable; do not infer a pack for an old identity-free envelope.
4. **Human-Paced Gameplay vs. Fast-Eval Pacing**: Always respect `WorldState.pacingConfig` (`DEFAULT_GAMEPLAY_PACING_CONFIG` for live 60Hz gameplay with `MAX_FRAME_DT_SECONDS = 0.25` clamping and `maxCognitiveEvaluationsPerPulse = 1`; `FAST_EVAL_PACING_CONFIG` for millisecond headless tests and AI evaluations).
5. **Pure Frame Building & Epoch-Agnostic Visual Blueprints**: Keep 3-Layer Visual Blueprint schemas (`SceneVisualBlueprints.ts`), 3rd-person tracking camera bounds, critically damped spring transitions, de-anchored debug camera state, and behind-camera-guarded (`clipW <= 1e-5`) 3D-to-NDC floating debug inspector card projections (`RenderFrameBuilder.ts`) in pure TypeScript with open identifier tokens so they can be tested in `tests/unit/application/` without a browser or WebGL context.
   Use domain `validateEntityId` in character root and part semantic-ID formatting. Registration and snapshot decoding reject malformed IDs before a frame; keep the frame builder's existing defensive formatting without adding new frame-path validation.
6. **Zero `any`**: Implicit and explicit `any` are forbidden.

## Adding New Application Use Cases or Coordinators

1. Place application coordinators, the play session, and pure frame builders in dedicated subdirectories (e.g., `src/application/simulation/`, `src/application/shell/`, `src/application/rendering/`).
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

- Keep `PlaySession` in `src/application/shell/PlaySession.ts` and re-export it from `src/application/index.ts`. Do not import `src/content/`, `three`, or DOM. `STARTER_HOLD_CHARACTER_VISUALS` and `STARTER_HOLD_STAGE_DIRECTORY` are a launch payload supplied by the caller.
- `PlaySessionLaunch.stages` is keyed by `spaceId`. Throw when `stage.spaceId` does not equal that key.
- `frame` calls `stepFrame` with the raw `dt`, then `pulseCognitiveScheduler` once, then resolves the resident stage. Forward `reduceMotionAndFlashing` when the caller sets it. Forward `aspect` only when it is finite and greater than `0`.
- An unregistered focus space keeps the resident stage and sets status `missing_stage`. A registered space change returns the previous `stageId` as `releasedStageId`. The first resolve, when no stage was resident, returns `null`.
- `clickFloor` takes world meters. While paused it returns `paused` and does not query waypoints. A point farther than `FLOOR_WAYPOINT_RADIUS_METERS` (`1.5`) from every waypoint in the focus entity's space returns `miss`.
- The space origin is the center of that space's waypoints on X and Z, with Y at 0 (`rendering/SpaceFrame.ts`). `frame` passes it as `spaceOrigin`. Entity positions and stage prop positions subtract it. The camera follows the focus entity only when that entity's `spaceId` is the stage's `spaceId`; otherwise the look-at stays at the stage center. `focusPositionOverride` is already stage-local. `getSpaceOrigin` returns the drawn stage's origin so a stage-local floor hit can be converted with `toWorld` before `clickFloor`. `focusSharesDrawnSpace` is false when the focus entity has left that stage. A waypoint whose local XZ is outside the stage footprint throws from the constructor and does not change `WorldState`. Authored waypoint Y is kept.
- `requestMove` calls `requestWaypointMove`. `requestPortalState` calls `requestSetPortalState`. Both store the returned status.
- `setFocusEntity` on an unknown id sets status `unknown_entity`, leaves the focus unchanged, and returns `null`. A known id resolves the resident stage before the method returns.
- `setFreeCamOffset` changes the camera offset and does not write an entity position. `setPaused` toggles only the domain freeze bit and cannot unpause while `labMode` is true. `setLabMode` enters inspector ergonomics, sets the freeze bit on entry, and de-anchors the camera; clearing lab mode only drops de-anchor and leaves the freeze bit as-is until `setPaused(false)`. A known `setFocusEntity` restores `ready` unless the focus space has no stage (`missing_stage`). `requestMove`, `requestPortalState`, and successful `clickFloor` paths refresh `this.status` before returning. A floor `miss` leaves the prior status. `frame` forwards `cameraDeAnchored` without `debugMode`, so free-cam does not build inspector cards.
