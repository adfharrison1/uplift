# Tasks

Use the default checkout. Each task is one green Conventional Commit. It touches at most three source or tooling files plus tests and the related section README/AGENTS. Seven planned implementation tasks, the owner-approved task 1.2 and closing evidence make nine, one over the eight-task cap. Task 1.2 is the owner-approved exception: it builds the dev room-change controls and frame readout without which the D9 acceptance bar cannot be measured. It stays in interfaces, so the change still spans exactly three runtime layers (application, content, interfaces), the cap.

At every checkpoint:

- Run the named tests, `npm run verify` and `npm run defects -- reconcile --check`.
- Run the document-integrity procedure for that task's doc edits, folding its two lenses into the two task reviewer briefs.
- Obtain two independent task reviews. Before dispatch, read `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md` and use the list for the current framework.
- Record dispositions in `finding-inventory.md`.
- Inspect the scoped diff and pause for owner approval before commit.

## 1. Shape descriptor contract

- [x] 1.1 Shape descriptor contract. **Commit:** `feat(application): add shape descriptor and prop resolver`
  - **Files:**
    - Add `src/application/rendering/ShapeDescriptor.ts`: strict discriminated `ShapePartSchema` with bounded dimensions and offsets, strict `ShapeEntrySchema` (`surface` plus `1`–`16` parts), `SHAPE_RADIAL_SEGMENTS` and `SHAPE_ICOSAHEDRON_DETAIL`, `ShapeLibrarySchema` with a null-prototype output, the `Object.hasOwn` `resolvePropShape`, and `checkStageShapes`.
    - Export `IdentifierTokenSchema` from `SceneVisualBlueprints.ts`.
    - Export the new module from `src/application/index.ts`.
  - **Tests (`tests/unit/application/ShapeDescriptor.test.ts`), for every vocabulary, library and resolver scenario:** each primitive; unknown primitive; non-positive and non-finite dimensions; the inclusive `200` ceiling; offset bounds, NaN and length; cross-primitive dimensions; bad surface; multi-part entry order; empty parts; the inclusive `16`-part cap; entry without surface; bad key; prop surface fallback and override; part surface override; typed miss; `constructor` miss; input immutability.
  - **Manual baseline evidence:** moved to task 1.2 by owner decision, because the page offered no room change and no readout.
  - **Docs:** update `src/application/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/application/ShapeDescriptor.test.ts`, `npm run verify`.

- [x] 1.2 Dev room-change instrument. **Commit:** `feat(interfaces): add dev room-change controls and frame readout`
  - **Files:**
    - `src/interfaces/composition/residentPlayLists.ts`: `waypointIds()` lists the focus space's waypoints, then the waypoints of each space in its `connectedSpaceIds`, in authored order, without duplicates and cached per focus space. The list source gains `connectedSpaceIds(spaceId)`.
    - Add `src/interfaces/composition/frameReadout.ts`, a pure tracker with:
      - the longest frame interval in the last `5` s, a peak since the last reset, and `resetPeak`;
      - `skipNext` for the gap after a hidden page;
      - the last room change's frame work and next interval;
      - `countPrograms` (live count, and created as the highest program id seen plus one);
      - a text formatter and a publish throttle of at most one text change per `250` ms.
    - In `browserMain.ts`:
      - pass `connectedSpaceIds` from the registry;
      - feed each frame interval to the readout, except while the page is hidden, and skip the first interval after it becomes visible;
      - time the swap and render work of a frame that releases a stage;
      - write its text to a `data-dev-readout="frame"` element in the dev HUD stage panel, only when the text changes, with program counts from `renderer.info.programs`;
      - add a reset-peak command.
  - **Tests:**
    - `ResidentPlayLists.test.ts`:
      - a yard focus lists yard then chambers waypoints;
      - an unknown connected space adds nothing;
      - the list is cached per focus space and changes when the focus space changes.
    - Proving-pack consumer (`PlayInput.test.ts`): with the operative in the chambers and the door open, activating the yard gate command returns `path`. After frames, the resident stage becomes the yard stage. The existing barred-door scenario stays `blocked`.
    - `FrameReadout.test.ts`:
      - intervals older than `5` s leave the window;
      - the peak outlives the window and clears on reset;
      - the throttle allows at most one publish per `250` ms;
      - the text names both intervals in milliseconds, the program counts and the last room change;
      - non-finite or negative intervals are ignored;
      - the interval after a hidden page is skipped, and a pending room change then shows its next frame as unknown;
      - a room change records its work and the next recorded interval, and survives a peak reset;
      - created programs count a released and recompiled program.
  - **Manual baseline evidence (reference Mac, before task 4 lands):** record the following in `measurements.md` in this change:
    - the readout's last room change (work and next frame) for chambers→yard and for yard→chambers, with the window kept in front and the peak reset before each trip;
    - the live and created program counts at load, after A→B and after A→B→A.
  - **Manual-only wiring:** the page's `onFrame` gating (hidden or visibility-spanning intervals, room-change timing on a released stage, text written only on change) has no headless test; run 2 observes it.
  - **Docs:** update `src/interfaces/README.md` and `AGENTS.md` (connected-room commands, the dev readout).
  - **Verify:** `npx vitest run tests/unit/interfaces/ResidentPlayLists.test.ts tests/unit/interfaces/FrameReadout.test.ts tests/unit/interfaces/PlayInput.test.ts`, `npm run verify`, manual room change on the reference Mac.

## 2. Required shape ids and proving shapes

- [x] 2.1 Required shape ids and proving shapes. **Commit:** `feat(content): require prop shape ids and add proving shapes`
  - **Files:**
    - In `SceneVisualBlueprints.ts`, make `kitbashId` required and prop `surfaceMaterial` optional with no default.
    - In `StageKitbashBuilders.ts`, re-export the shape contract for scene content and use the interim `prop.surfaceMaterial ?? 'wood'` in `buildStagePropGroup`.
    - In `src/content/scene/starterHoldStages.ts`, add `STARTER_HOLD_SHAPES`, built through `ShapeLibrarySchema.parse` and deep-frozen:
      - `oak_portal_door`: surface `wood`, one box part `1.2 × 2.2 × 0.14` at offset `[0, 1.1, 0]`;
      - `crate_prop`: surface `wood`, one `0.9` cube part at offset `[0, 0.45, 0]`.
    - Make `stageFor` take each prop's `kitbashId`, drop its hard-coded surface, and set the yard door to `oak_portal_door`. The charnel default door already names `oak_portal_door`.
  - **Tests:**
    - Add explicit `kitbashId` to the props in `tests/unit/interfaces/PlayInput.test.ts`, `tests/unit/application/PlaySessionStage.test.ts`, `tests/unit/application/SceneVisualBlueprints.test.ts`, `tests/unit/application/RenderFrameBuilder.test.ts` and `tests/unit/interfaces/ChiaroscuroStageRenderer.test.ts`, where missing.
    - Add schema tests for a missing `kitbashId` and an unset surface.
    - Add a raw-text architecture scan that application source contains no key of `STARTER_HOLD_SHAPES`.
  - **Docs:** update `src/content/README.md` and `AGENTS.md` (the add-a-shape recipe).
  - **Verify:** `npx vitest run tests/unit/application tests/unit/content tests/unit/interfaces/PlayInput.test.ts tests/unit/interfaces/ChiaroscuroStageRenderer.test.ts tests/architecture`, `npm run verify`.

## 3. Launch carries shapes and rejects bad ones

- [x] 3.1 Launch carries shapes and rejects bad ones. **Commit:** `feat(application): check launch shapes before play`
  - **Files:**
    - Add `shapes` to `PlaySessionLaunch`. In the `PlaySession` constructor, parse the library and run `checkStageShapes` before `resolveResident`, throwing one error that lists every miss or the bad library key.
    - Add `shapes` to `CampaignLaunch` in `browserMain.ts` and pass `STARTER_HOLD_SHAPES` at startup.
    - Export the library from `src/content/index.ts`.
  - **Tests:**
    - The two-stage collected error.
    - An invalid-library rejection.
    - An unchanged `WorldState` after either rejection.
    - The proving launch passing, with the door resolving to `1.2 × 2.2 × 0.14`.
    - The `space_other` second-pack scenario with shapes.
    - The exemplar-id absence check extended to shape ids.
    - Update every `new PlaySession` site: `PlaySessionFixtures.ts`, `PlaySessionControls.test.ts`, `PlaySessionStage.test.ts`, `PlayInput.test.ts`.
  - **Docs:** update `src/application/README.md` and `AGENTS.md`, plus the launch bullets in `src/interfaces/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/application tests/unit/interfaces/PlayInput.test.ts`, `npm run verify`.

## 4. Props drawn from descriptors

- [x] 4.1 Props drawn from descriptors. **Commit:** `feat(interfaces): draw stage props from shape descriptors`
  - **Files:**
    - `buildStagePropGroup` builds one mesh per resolved part: the four primitives with the contract tessellation, each at its part's offset, coloured by the part's effective surface. It drops the `isPortal` geometry branch and the interim surface fallback.
    - `buildStageSceneGraph` takes `shapes`, resolves every prop before building anything, and throws on a miss naming stage, prop and `kitbashId`.
    - `browserMain.mountStage` passes `launch.shapes`.
  - **Tests:**
    - One single-part prop per primitive, with geometry type, dimensions, tessellation and offset.
    - A two-part prop drawing two meshes in order at their offsets, both resolving to the prop's `semanticId`, with a part surface overriding the prop surface for that mesh only.
    - The box mesh bounding box equal to the descriptor at scale 1.
    - A portal box posed by hinge yaw.
    - A missing shape throwing, with no graph returned.
    - The existing semantic-id scenario with props.
    - Add `shapes` to `ChiaroscuroStageRenderer.test.ts` and `StageInspectorDomMirror.test.ts`.
  - **Docs:** update `src/interfaces/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/interfaces`, `npm run verify`.

## 5. Counted cache, leases and per-object highlight

- [x] 5.1 Counted cache, leases and per-object highlight. **Commit:** `feat(interfaces): share stage resources through counted leases`
  - **Files:**
    - Add `src/interfaces/three/StageResourceCache.ts`: leases with at most one reference per entry, idempotent `releaseAll`, `sweep`, theme-keyed materials, exact geometry keys, `highlightVariant`, `materials`, `size`.
    - Route floor, wall, motif, prop, god-ray and character resources in `StageKitbashBuilders.ts` and `ChiaroscuroStageRenderer.ts` through one lease per graph, with rollback on a throwing build.
    - Optional shared `resources`, otherwise a private cache.
    - `disposeSceneGraph` releases a cache-backed root through the `WeakMap` link and keeps the plain-root traversal and ramp option.
    - Highlight uses variants under the nearest-semantic-id rule, skipping non-toon meshes and only on change; desaturation recolours only on change.
  - **Tests:**
    - Equal shapes sharing geometry and material.
    - Repeated use plus a double dispose releasing fully.
    - Shared resources surviving a swap, and stage-only resources disposed once after a sweep.
    - Cache size returning to the resident stage's.
    - A different theme getting distinct materials.
    - A throwing build leaving counts unchanged.
    - God-ray resources disposed once.
    - The legacy root path not destroying shared resources.
    - Highlight confined to the selected prop and restored.
    - A wall selected without its motifs lit.
    - Cone untouched.
    - A stale id tolerated.
    - Dispose-while-selected leaving no live variant.
    - No recolour or material construction on unchanged frames.
    - The ramp surviving.
  - **Docs:** update `src/interfaces/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/interfaces/ChiaroscuroStageRenderer.test.ts tests/unit/interfaces/StageResourceCache.test.ts tests/unit/interfaces/StageInspectorDomMirror.test.ts`, `npm run verify`.

## 6. Resident-space poses and pose-driven bodies

- [x] 6.1 Resident-space poses and pose-driven bodies. **Commit:** `feat(interfaces): build bodies only for resident poses`
  - **Files:**
    - `RenderFrameBuilder.buildFrame` emits poses only for the drawn stage's space, in id order.
    - `buildStageSceneGraph` builds no bodies up front.
    - `applyRenderFrameToScene` builds a body on the first matching pose at the applied desaturation. It attaches and detaches by frame stamp, removes and restores the body's `semanticIndex` entries, reuses detached groups, and applies highlight to a body that attaches while hovered or selected.
  - **Tests:**
    - An entity in another space omitted.
    - An entity entering through an open portal appearing at its stage-local position.
    - A visual with no pose building no body.
    - A departing body detached and unindexed while the other meshes stay undisposed.
    - A returning body reusing its group.
    - A body first appearing in lab mode matching the stage's desaturation.
    - A hovered body highlighted on attach.
    - A pose with no visual still skipped.
    - The existing open-door swap scenario.
    - Update the pre-frame body assertions in `StageInspectorDomMirror.test.ts:77` and `ChiaroscuroStageRenderer.test.ts`, and check `SimulationCoordinator/save-codec.test.ts`.
  - **Docs:** update `src/application/README.md`, `src/interfaces/README.md` and both AGENTS.
  - **Verify:** `npx vitest run tests/unit/application tests/unit/interfaces`, `npm run verify`.

## 7. Warm room change

- [x] 7.1 Warm room change. **Commit:** `feat(interfaces): warm resident stages before drawing`
  - **Files:**
    - Add `src/interfaces/composition/stageResidency.ts`, exporting:
      - `createStageResidency`, a state machine (`empty`, `holding`, `ready`, `failed`) with a `400` ms hold, token invalidation on timeout, a synchronous-throw guard around `warm`, a build-failure latch, sweep after settlement, and one report per swap;
      - `stepCampaignFrame`.
    - Wire `browserMain.ts`:
      - one shared `StageResourceCache`;
      - `renderer.compileAsync` as `warm`;
      - `onFrame` through `stepCampaignFrame`;
      - focus changes through `residency.swap` inside a try/catch;
      - raycast closures gated on `canDraw()`;
      - the dedicated `data-stage-status` live region.
  - **Tests (`StageResidency.test.ts`, with fakes):**
    - Holding while pending, with one session tick per frame and the frame applied.
    - The boot stage held.
    - Draw and sweep after resolve.
    - Draw and one report after reject and after a synchronous throw.
    - Draw, one sweep and one report after `400` ms.
    - A late settlement after timeout ignored.
    - A superseded warm-up ignored without sweeping the new stage's resources.
    - A build throw: no resident graph, one report, no retry for the same stage, retry for a different one.
    - Raycasts inert while holding.
    - The stage status kept separate from `data-play-status`.
  - **Manual evidence (reference Mac):**
    - The readout's room-change timing, against the task 1.2 baseline in `measurements.md`.
    - The readout's created program count across an A→B→A round trip, not rising on the return.
    - The readout's peak for each trip, reset before the trip, no worse than the `50.0` ms baseline.
    - The typical hold.
    - The proving-slice page load with its shape library.
  - **Docs:**
    - Update `src/interfaces/README.md` and `AGENTS.md`.
    - In `DESIGN_NOTES.md`, mark the Contracts shape-descriptor and residency bullets shipped and update the Play shell Session bullet.
    - In `openspec/roadmap.yaml`: add `chiaroscuro-stage-and-kitbash-renderer` to this row's `specs_modified`, add the `05d-locomotion-footprint` resolver note, and add the `05d-input-and-control-frame` `canDraw()` note.
  - **Verify:** `npx vitest run tests/unit/interfaces`, `npm run verify`, manual browser room change.

## 8. Closing evidence

- [x] 8.1 Closing evidence. **Commit:** `chore(renderer): close renderer shape evidence`
  - **Scope:**
    - Complete the G1–G6 scenario matrix: every spec scenario mapped to a named test or manual evidence, with its result.
    - Finalize `finding-inventory.md` dispositions.
    - Record any unplanned fixes from task or delivery reviews.
    - Obtain the six delivery reviews before archive.
  - **Verify:** `openspec validate pre-05d-renderer-shape --strict`, `npm run verify`, `npm run defects -- reconcile --check`, delivery review record, clean scoped diff.

## Workflow follow-up

- Present the completed artifacts for owner approval before apply.
- After delivery, obtain separate owner archive approval and run `npm run change:archive -- pre-05d-renderer-shape`.
