# Task evidence

## 2.1 Walking, facing, sliding and blocking

**Scope.** Added the pure direct-locomotion geometry and integrator, connected it after waypoint kinematics, exported its public domain contract, added focused domain and compatibility tests, and updated the live D3/D4 design plus domain/test guides. Portal crossing, application geometry construction and the playable input consumer remain in their later tasks.

**Verification.** The task command `npx vitest run tests/unit/domain tests/golden` passed 18 files and 225 tests. Focused correction runs passed `DirectLocomotion.test.ts` and `Kinematics.test.ts` (38 tests). `npm run verify` and `npm run defects -- reconcile --check` are rerun for the approval checkpoint; their final results belong in the approval package rather than duplicated as raw logs here.

**Independent reviews.** T2.1-COR (correctness, edge cases and performance) and L21B (architecture, spec, types, coverage and document integrity) ran independently on `gpt-5.6-sol`. Their stable findings and final dispositions are retained in [finding-inventory.md](finding-inventory.md). All verified findings were fixed and returned to the originating slot for closure.

### G1–G6

- **G1 Consumer trace — unverified downstream consumer.** `stepKinematics` calls `stepDirectLocomotion`, returns the updated world and optional `directSteps`, and the focused tests consume both. The application geometry builder, session dispatch and player-visible browser consumer are deliberately later tasks; the change plan closes the playable trace when the operative becomes direct.
- **G2 Trust boundary — verified for task inputs.** Schema-valid high speeds cannot tunnel through floor, disc, circle or oriented-rectangle limits because candidate legality covers the swept segment and clips to contact. Simultaneous direct bodies use swept relative motion. Geometry is trusted domain input; validation/warning of stage-derived geometry belongs to the later application builder.
- **G3 Hot-path cost — unverified on target hardware.** Work is deterministic over fixed time sub-steps, direct bodies, resident bodies and blockers; blocked components add a bounded 48-iteration contact search, and pair conflict checks are quadratic in the number of simultaneously steered direct bodies. No 2019 Intel MacBook Pro measurement was obtained. Reviewer probes found no immediate budget blocker, but they are not target-hardware evidence.
- **G4 Failure containment — verified in task scope.** Paused and missing-floor steps do not translate; high-speed candidates stop at contact; existing overlaps can move outward or tangent but not initially deeper; symmetric body conflicts restore positions while retaining facing; inputs remain immutable. Malformed stage-derived geometry is outside this task's trusted boundary.
- **G5 Defect reconciliation — verified.** Every task-review finding is retained with a disposition in `finding-inventory.md`; checked ledger reconciliation passes at the approval checkpoint. No runtime ledger defect is owned by task 2.1.
- **G6 Scenario traceability — verified for task 2.1, downstream scenario pending.** Walking, proportional steer, facing/reversal, turning, release, pause, distance reporting, swept high-speed confinement, floor/straight/angled/curved sliding, body/box/circle/hinge blocking, overlap escape, simultaneous-body conflicts, missing geometry and waypoint/hash compatibility are asserted in the two focused suites. Browser key-to-body behavior remains explicitly unverified until its later task.

**Limits.** No hardware FPS claim is made. The current task supplies no floor geometry in the shipped application, so a direct body can turn but cannot yet translate through the browser. `directSteps` is produced but has no footsteps/noticing consumer yet.

## 2.2 Portal crossing and coordinator geometry

**Scope.** Added directed portal links, crossing-cone and proximity checks, open/ajar gating, strict landing candidates, lockout expiry, and crossing/refusal results in the direct integrator. The coordinator accepts derived geometry and side directions, constructs sorted links from registered edges, emits setup warnings and crossing telemetry, and marks crossing bodies as teleports in fixed-step ticks. Only the three planned source files changed; the new types are available structurally through the existing exported kinematics options/results.

**Verification.** `npx vitest run tests/unit/domain tests/unit/application tests/golden` passed 34 files and 407 tests after review fixes; the focused portal/coordinator pair passed 26 tests. The first full verification exposed sandbox-denied HTTP sockets and a same-space test fixture rejected by the registry. The fixture now explicitly injects a corrupt registry read for the defensive warning branch; the real registry validation remains unchanged. After a formatting correction for that fixture, loopback-enabled full verification passed all four checks. A final full run follows the review fixes, with its result reported in the approval package. Ledger reconciliation passed with 24 active and 58 resolved records.

**Document integrity.** Additive shipped guidance lives in domain/application/test README and AGENTS. The application agent instruction about portal snapshots now distinguishes waypoint gating from direct crossing checks against the same immutable world. No owner wording, inbox material, design decisions or historic evidence was removed. The status index, design disposition and roadmap remain unchanged: the playable change is incomplete and their updates belong to the closing task. No new design file or navigation entry is needed. Section guide word counts after edits: domain README/AGENTS 1666/1625, application 1806/1809, tests 1676/1938; root/config budgets are unaffected. Independent fidelity and coherence are included in the two task-review lenses.

**Independent reviews.** T22C (`gpt-5.6-sol`, high) reviewed correctness, edges, performance and document fidelity. T22A (`gpt-5.6-sol`, high) reviewed architecture, spec, types, coverage and document coherence. T22C-01 fixed superseded refusal results after a moving blocker clears; T22C-02 removed repeated hot-path sorting; T22C-DOC documented the tick event seam. The originating reviewer independently closed all three. T22A-001 moved test guidance under its own heading; the architecture reviewer independently closed it. Primary inspection also carried optional crossing/refusal arrays through `tick`, with architecture review and assertions. Full claims/dispositions remain in the finding inventory.

**G1–G6.** G1 is verified through `stepFrame` crossing → telemetry and save/load, and `tick` crossing/refusal → optional aggregated events, teleport ids and pose snapshots. The refusal event seam needed by session status is retained, while the browser stage/status consumer remains in later tasks. G2 is verified for cone/proximity/state guards and strict destination floor, prop and body confinement; missing geometry refuses, invalid/missing directions warn without guessing. Geometry itself is trusted derived input. G3 is unverified on target hardware: link construction/sorting is setup-only, active direct bodies scan links per sub-step, and landing candidates scan destination limits; no hardware/FPS claim is made. G4 is verified for blocked landing, idle/paused lockout, omitted expiry fields, immutable prior state and retained steer/facing; warnings are produced at setup rather than every frame. G5 records all verified findings as fixed with independent closure; checked reconciliation is repeated at approval. G6 maps the task's crossing, cone, lockout, fallback and blocking cases to `DirectPortals.test.ts`, and coordinator warning, telemetry, aggregated events, teleport and persisted-lockout cases to its direct-locomotion suite. Both suites assert that a moving blocker may clear later in the same integration/tick and leave a success without stale refusal. Final player-visible text/camera and manual reference-Mac checks remain unverified here.

## 3.1 Floor, footprint and crossing builder

**Scope.** Added `buildDirectGeometry` with public input/result/side contracts and footprint slop. It derives world floors from the waypoint bounding-box centre and body inset; resolves every prop through the shared shape resolver; emits scaled, offset rectangle/circle blockers; bakes portal hinge angles through the exported renderer rule; and supplies local-minus-Z crossing directions. Missing shapes return structured warnings while valid props continue. A mismatched stage key or missing registered space fails before a result is returned. The renderer's hinge values and use are unchanged; only its helper's name/export changed. Three planned source files are touched, with tests and related guidance.

**Verification.** `npx vitest run tests/unit/application` passed 16 files and 181 tests (1.39 s observed for that run, not a reference-hardware measurement). Focused geometry/render-frame suites passed 34 tests, including the stage-key regression and final authored-yaw/pivot assertions. Full `npm run verify` passed all four checks before the key regression. The server restart lost the following full run's result; recovery reran verification, with final results reported at the approval checkpoint. Checked defect reconciliation passed with 24 active and 58 resolved records.

**Review recovery.** The original two independent sessions were lost during the daemon restart. After the initial primary fallback, the owner explicitly requested rerunning both agents. Fresh `gpt-5.6-sol` high-reasoning reviews completed independently: correctness/edges/performance plus document fidelity PASS (no findings), and architecture/spec/types/coverage plus document coherence PASS (no findings). Both reran the focused suites with 2 files/34 tests passing. The architecture reviewer independently closed primary finding T31P-01, whose fix pins the authored yaw and world pivot before the Three.js corner comparison. The finding inventory retains identities, distinct briefs, judgments and the superseded fallback history.

**Recovery checkpoint.** Full verification passed format (1806 ms), lint (2536 ms), types (2391 ms) and tests (46868 ms). These are observed runner durations, not target-hardware measurements. G5 now retains both successful independent reruns and the verified T31P-01 closure; the earlier pending-review statement below is superseded by this checkpoint. Task 3.1 stays unchecked until owner-approved commit.

**Document integrity.** Shipped builder guidance lives in application README/AGENTS and test ownership in tests README/AGENTS. The previous sentence saying stage-derived construction was pending is superseded by this builder; session wiring remains explicitly pending. All other prior capability, warning, save and telemetry contracts remain. Design status/index, roadmap, owner dispositions and navigation are unchanged because the full playable change is incomplete and closing task owns their updates. No design file was introduced. Word counts: application README/AGENTS 1806/1809 before, 1926/1905 after; tests 1676/1938 before, 1722/1992 after. Root/config files and their budgets are untouched. Independent reruns completed the fidelity and coherence lenses without findings.

**G1–G6.** G1 is verified for builder → domain geometry → real `stepKinematics` multipart blocking and clear-gap progress, plus shared hinge helper → render poses. Coordinator/session construction is not wired until task 3.2, so the complete browser trace remains unverified here. G2 is verified for parsed authoring input, stage-key/registered-space agreement and missing-shape warnings; geometry inputs are trusted launch data and this builder is not a parser for raw JSON. G3 has setup-only work linear in registered spaces, stages, props and parts, with fresh maps/arrays and no per-frame mesh work; target-hardware limits are unverified. G4 is verified for rejecting unmatched stage/space input without publishing results, preserving inputs, and continuing after a missing shape. G5 awaits independent review dispositions and final checked reconciliation. G6 maps all seven shape-descriptor scenarios to `DirectGeometry.test.ts`: box extents; transform order; multipart union/gap; all actual rounded mesh vertices at shared tessellation; hinge state table; missing-shape warning; floor origin/inset. `RenderFrameBuilder.test.ts` retains its render-pose assertion and pins every exported hinge value. Overhead projection remains an explicit design gap, not height-aware collision.

## 3.2 Session steer dispatch

**Scope.** `PlaySession` filters launch stages to registered spaces, refuses a direct character whose starting space has no stage, builds the direct geometry once and sets it on the coordinator with the builder's shape warnings. `PlayFrameInput.steer` is dispatched before the tick only when it differs from what the direct focus body holds, after a `0.1` s turn grace (at most `1/30` s per frame). A rejected steer is cleared and not retried until the input matches the body again; a focus change clears the previous body. `clickFloor` returns `paused` or `direct_body` for a direct body, and a refused crossing sets `landing_blocked` until a frame without one. Source files: `PlaySession.ts`, `SimulationCoordinator.ts` (optional `shapeWarnings`, recorded as `missing_shape` warnings, because the session has no telemetry port) and `src/application/index.ts` (exports for the page), three in all.

**Verification.** `npx vitest run tests/unit/application` passed 16 files and 200 tests after review fixes. `npm run verify` and `npm run defects -- reconcile --check` results are in the approval package.

**Independent reviews.** L32A (correctness, edges and performance) and L32B (architecture, spec, types, coverage and document integrity) ran independently on `sonnet`. Dispositions are in [finding-inventory.md](finding-inventory.md).

**G1–G6.**
- **G1:** verified through `PlaySession.frame` → `set_direct_steer` → coordinator tick → direct integration → body position, crossing → resident stage and camera, and refusal → status text. The page passing the input frame is task 4.1; the playable browser trace closes in task 4.2.
- **G2:** a rejected steer is cleared and not retried; a missing stage for a direct character refuses the launch before the world changes; an unregistered stage is tolerated.
- **G3:** per frame, one entity lookup, a small tuple and a scan of the tick's refusals; dispatch only on change. No target-hardware measurement.
- **G4:** pause, lab mode and release dispatch a clearing steer; the body stays still after; a refusal leaves the body in its room.
- **G5:** all findings dispositioned.
- **G6:** every task 3.2 test bullet maps to a test in `PlaySessionControls.test.ts`, `PlaySessionStage.test.ts` or the coordinator suite, except warming, which task 4.1's page chain covers.

## 4.1 The page drives the focus body

**Scope.** `browserMain.ts` passes `applyInputFrame`'s returned steer as the frame input's `steer` to `stepCampaignFrame`, which hands it to `PlaySession.frame` on every frame. `inputState.ts` releases every key on window `contextmenu` without preventing it, which fixes ledger defect IN05D-CTXMENU-01. Two source files.

**Verification.** `npx vitest run tests/unit/interfaces` passed 20 files and 222 tests. `npm run verify` and reconcile results are in the approval package.

**Evidence for later tasks.**
- **IN05D-CTXMENU-01 (task 5.1 ledger verification):** `InputState.test.ts` "releases on a context menu without preventing it" (held keys and pending presses released, `preventDefault` not called, a late keyup revives nothing) and "removes every listener on unbind".
- **Warming deferred from 3.2:** `PlayInput.test.ts` "stands the body still while warming" chains `applyInputFrame` with `canDraw` false into `session.frame` and shows the steer cleared and the body still.
- **Key-to-body seam:** `PlayInput.test.ts` "walks the body along the latched forward while W is held".
- **Deferred doc edit:** `DESIGN_NOTES.md` Input and walk's shipped release list gains the context menu in task 5.1 (L41B-01).

**Independent reviews.** L41A and L41B on `sonnet`; dispositions in [finding-inventory.md](finding-inventory.md).

**G1–G6.**
- **G1:** verified from the input frame through `applyInputFrame` and `session.frame` to the body's position in tests. The `browserMain` line itself is covered by the manual run in task 4.2, when the operative becomes direct.
- **G2:** the context menu is never prevented.
- **G3:** no new per-frame work beyond passing one object.
- **G4:** a lost keyup after a context menu cannot leave a key held.
- **G5:** all findings dispositioned.
- **G6:** every task 4.1 test bullet maps to a test.

## 4.2 The operative walks the starter hold

**Scope.** The starter operative is `locomotionMode: 'direct'`. The `oak_portal_door` part offset is `[0.6, 1.1, 0]`, so the group origin is the leaf's hinge edge. The yard stage draws the door at `[3.4, 0, −0.6]` with yaw `0` (crossed with `W`), and the chambers stage draws the same portal prop at `[6.6, 0, 1.6]` with yaw `π` (crossed with `S`). Two content source files. No source fix was needed for the shared prop: launch checks, the renderer, the pointer portal binding, the stage lab and the inspector mirror all accept a stage prop whose registry prop is in the connected space.

**Verification.** `npx vitest run tests/unit/content tests/unit/application tests/unit/interfaces` passed 37 files and 439 tests, then 21 files and 239 tests for the content and interfaces suites after review fixes. One unidentified failure occurred once in the first full run of that set and did not recur in seven reruns or in either reviewer's run; it is recorded as a transient. Three existing tests changed: the connected-room command test now uses the yard walker, and the door-mesh and shape-entry tests expect the new hinge offset.

**Evidence.** `StarterHoldStage.test.ts` "starter hold direct walking geometry": operative and walker modes, `W`/`S` crossings, clear landings and approaches in every state, the closed leaf across the crossing line, and the ajar rotation sense. `PlayInput.test.ts` "the starter operative walks through the chambers door on keys": key walks crossing both ways with the door open and ajar, held by the leaf when closed or barred, and the shared door through the pointer, stage lab and inspector.

**Independent reviews.** L42A and L42B on `sonnet`; dispositions in [finding-inventory.md](finding-inventory.md).

**G1–G6.**
- **G1:** verified headlessly from key input frames to crossings and stage swaps on the real starter launch. The browser trace (keys, `browserMain`, the drawn page) is proved by the record-hall content task's manual run on the reference Mac (task 4.5 once the compass-steer tasks are inserted as 4.3 and 4.4).
- **G2:** content data only; it parses through the existing schemas.
- **G3:** no new runtime work; one more stage prop.
- **G4:** closed and barred doors hold the body in its room against the leaf.
- **G5:** all findings dispositioned.
- **G6:** every task 4.2 test bullet maps to a test.

## 4.3 Compass steer

**Scope.** `ControlFrame.ts`: `steerFromHeld` sums every held direction, so the move keys and adjacent pairs give eight screen directions and `A` or `D` alone steers sideways; `turnFromHeld`, `SteerTurn` and `turn` on `Steer` and `LatchedSteer` are removed, and the no-yaw latch returns no steer. `PlaySession.ts`: `PlayFrameSteer` drops `turn`; the turn grace, its constants and memory, the `DirectTurn` import and `applyFrameSteer`'s `dtSeconds` are removed; a body still holding a turn is cleared; effects send `turn: null` until task 4.4. `playInput.ts`: the readout drops the turn. `src/application/index.ts`: the two removed exports (size note in task 4.3).

**Verification.** `npx vitest run tests/unit/application tests/unit/interfaces` passed 36 files and 429 tests. `npm run verify` passed all four checks. An earlier run failed format (fixed by Prettier) and once failed the loopback `LocalDiskBridgeHttp/lifecycle.test.ts` "failed replacement and retry" case, which passed 15/15 in isolation and in the next full run and is untouched by this task. `npm run defects -- reconcile --check` ok.

**Evidence.** `ControlFrame.test.ts`: eight compass directions, cancelling pairs, the yaw-90 sideways basis, no steer with no yaw, a latched sideways key and one held across a stage change. `PlaySessionControls.test.ts`: a sideways steer walks `+X` and faces `π / 2`; a body still holding a turn is cleared; release, pause, focus change and rejection still clear. `PlayInput.test.ts`: `A` alone walks the starter operative screen-left and `D` alone screen-right, facing the travel; the readout shows `steer 1.00, 0.00` for `D` and no turn; the 4.2 door walks still pass.

**Independent reviews.** L43A and L43B on `sonnet`; no findings. Dispositions in [finding-inventory.md](finding-inventory.md).

**G1–G6.**
- **G1:** verified headlessly from input frames through the session to the walking body on the starter launch; the browser trace is proved by task 4.5's manual run.
- **G2:** no new trust boundary; the domain still validates the steer effect.
- **G3:** less per-frame work (no grace accumulator).
- **G4:** a stale turn is cleared; a rejected steer is cleared and not retried.
- **G5:** no findings.
- **G6:** every task 4.3 test bullet maps to a test.

## 4.4 Retire turn-in-place from the domain

**Scope.** Removed `directTurn` and `DirectTurn` from entity state, domain exports, strict snapshots, the steer effect/reducer, direct integration, registry-mode load reconciliation and session dispatch/clear. Direct bodies with no steer now remain still. Added a regression proving a saved snapshot carrying the removed field is rejected; save/load retains an active steer and portal lockout with an equal hash. Updated the domain and application README/AGENTS to describe the shipped contract. The only remaining `directTurn` reference is the explicit strict-rejection test.

**Verification.** `npx vitest run tests/unit/domain tests/unit/application` passed 30 files and 427 tests. The first `npm run verify` passed format, lint and typecheck; 36 HTTP tests failed because the sandbox denied `127.0.0.1` sockets (`listen EPERM`). The loopback-enabled rerun passed all four checks: format, lint, typecheck and test (66 test files, 990 tests). `npm run defects -- reconcile --check` passed with 24 active and 58 resolved records. `git diff --check` passed.

**Document integrity.** Shipped capability guidance was updated only in the domain/application README and AGENTS. The status index, Where-facts-live table, design disposition, roadmap and owner decisions are unchanged because this task changes the implementation of the already-approved D11/O-07 decision, not its intent or ordering. No wording, unresolved inbox material or other capability guidance was cut. Section guide word counts before → after: domain README 1666 → 1645, domain AGENTS 1625 → 1616, application README 2082 → 2071, application AGENTS 2023 → 2011. Independent fidelity and coherence lenses were included in the two task reviews.

**Independent reviews.** Two fresh Codex `gpt-5.6-sol` high-reasoning reviews completed independently. Correctness/logic/edges/performance and document fidelity: PASS, no findings. Architecture/spec/types/coverage and document coherence: PASS, no findings. Both confirmed the removed snapshot field fails strict decoding, the no-steer body stays still, steer and lockout persist together, and no runtime or shipped-guide turn-state references remain. Review dispositions are in [finding-inventory.md](finding-inventory.md).

**G1–G6.** G1 is verified through session steer dispatch → coordinator reducer → domain integration, and through coordinator save/load of steer plus crossing lockout. G2/G4 are verified by strict rejection of the legacy field and reducer validation of malformed steer. G3 has no new runtime work; removal reduces idle-entity checks and state branches. G5 has no findings, with both reviews independent and ledger reconciliation clean. G6 maps each task bullet to `DirectLocomotion.test.ts`, `DirectLocomotionContract.test.ts`, `SimulationCoordinator/direct-locomotion.test.ts` and `PlaySessionControls.test.ts`. No reference-hardware measurement was made.

## 4.5 A third room, a loop door, props and a clerk

**Scope.** Added the Record Hall, chambers archway and yard postern waypoints, an ajar hall portal and closed yard-to-hall postern. Added six registered static clutter props and twelve registered static doorway jambs, with paired jambs framing all six portal sides and a clear crossing lane. Added the waypoint clerk with a matching visual and the third stage. Moved the yard threshold to `[4, 0, −5.8]`, aligned its hinged door at `[3.4, 0, −6.4]`, and split the north wall around the opening. The operative now turns at 12 rad/s; the NPCs retain 6 rad/s. Added an off-by-default lab collision-outline toggle using the same derived non-portal blockers and world origin as locomotion; its geometry and material resources follow the stage graph lease and roll back on failure. Updated pack, stage, application, interface and test guides plus the root shipped-pack summary. Exact yard origin/floor and opening geometry are recorded in D8/D10.

**Focused verification.** The first focused run exposed the longer waypoint route after moving the yard threshold; extending that route's deterministic frame budget made it pass. Latest focused run: `npx vitest run tests/unit/content/StarterHoldStage.test.ts tests/unit/interfaces/PlayInput.test.ts tests/unit/interfaces/CollisionFootprintOverlay.test.ts tests/unit/application/PlaySessionStage.test.ts` passed 4 files and 84 tests. It covers the three spaces, portals, character visuals/modes and speeds, registered clutter/jambs, per-room prop clearance, every portal's crossing geometry, wall opening, headless chamber/hall/postern routes, the overlay transform and failure rollback, toggle on/off gating and lab-only visibility. The page-input test covers turning the panel toggle off and rejecting changes when unpaused. `openspec validate 05d-locomotion-footprint --strict`, `npm run defects -- reconcile --check` (24 active, 58 resolved), and `git diff --check` pass. The final `npm run verify`, after the visibility-helper and failure-path updates, passed format, lint, typecheck and the architecture/unit suite.

**Browser pilot.** See [measurements.md](measurements.md) and the two current chambers captures under `evidence/`. Installed Chrome on the Intel Mac reached `ready`; the Playwright key sequence did not produce a steer or room change. The images document the normal-camera view only and are not a successful approach/crossing or readability acceptance. The HUD's 17.7–17.8 ms maximum and 383.3 ms peak occurred during automation; they are not controlled performance measurements. The exact Mac model could not be read, and no 60 FPS claim is made.

**Independent reviews.** Two fresh Codex `gpt-5.6-sol` high-reasoning reviews completed independently. L45A correctness/edges/performance and L45B architecture/spec/types/coverage/document coherence both confirmed the normal overlay transform, portal exclusion, registration, lab visibility path and resource-cache use. Accepted fixes: overlay-construction rollback and graph disposal on failure; explicit tests for partial lease rollback, toggle-off, and the lab-mode visibility predicate; corrected the pack's six clutter props plus twelve jambs; labelled design context as the proposal baseline; updated current counts and evidence wording. The owner reviewed the normal-camera capture and accepted the doorway cues. The automated key route still did not move or cross, and that limitation remains recorded.

**G1–G6.** G1 is verified headlessly for the authored portal states and room routes; the browser yard crossing remains unverified. G2 is verified for static prop identities and schema-validated stage shapes. G3 adds no per-frame simulation logic; no target performance measurement is available. G4 is verified for thresholds, wall split, blocker geometry and overlay-to-blocker match; the owner accepted doorway readability from the normal-camera capture. G5 has two independent reviews with dispositions above and checked defect reconciliation. G6 maps pack/stage invariants to `StarterHoldStage.test.ts`, routes and toggle behavior to `PlayInput.test.ts`, and overlay transforms/lease/visibility to `CollisionFootprintOverlay.test.ts`; manual yard crossing and prop/clerk feel checks remain unverified.

## 5.1 Closing evidence

**Scope.** Completed the 133-scenario matrix in [scenario-matrix.md](scenario-matrix.md), reconciled shipped locomotion with `DESIGN_NOTES.md` and dependent roadmap entries, and added the bounded direct-step contract to its delta spec. Delivery review uncovered two numerical hang risks; the closeout also fixes heading normalization and caps direct integration to one second when a direct body has steer or portal lockout. Domain README/AGENTS and API JSDoc describe the limit. These unplanned code fixes and document findings are dispositioned in [finding-inventory.md](finding-inventory.md). The main `starter-hold-embodied-slice` Purpose remains an explicit post-archive follow-up, as required by this task.

**Verification.** The final focused domain pair `npx vitest run tests/unit/domain/DirectLocomotion.test.ts tests/unit/domain/Kinematics.test.ts` passed 2 files / 40 tests. `InputState.test.ts` passed 27 tests. The logic reviewer reran four focused suites and passed 96 tests. Final `npm run verify` passed format, lint, typecheck and the architecture/unit test process. `openspec validate 05d-locomotion-footprint --strict`, `npm run defects -- reconcile --check` (24 active / 58 resolved), and `git diff --check` passed.

**Defect disposition.** `IN05D-CTXMENU-01` is the sole ledger item owned by this change. The context-menu release fix shipped in `d6a6a19`; its regression passed 27 tests, and the adversarial reviewer independently confirmed release, browser default behavior, late keyup handling and listener cleanup. The checked ledger transition to verified is recorded in its evidence JSON.

**Scenario coverage and manual limits.** The matrix enumerates every scenario in the four delta specs and maps it to named tests or the manual acceptance record. The browser key sequence did not steer the operative, so browser movement and portal crossing remain unverified. The owner accepted the normal-camera doorway cues and reported movement felt good; these are owner observations, not automated or hardware measurements. No target-machine performance measurement was obtained.

**Review gate.** All six independent delivery reviews are recorded in [delivery-reviews.md](delivery-reviews.md); findings and dispositions are in `finding-inventory.md`. The owner authorized currently available models after the repository-pinned `GPT-5.6-Sol` was unavailable. The adversarial review used `gpt-6.2-astra`; the other five used `gpt-6-luna`. `final-reviews.yaml` records the six dimensions against the immutable review report.

**Task checkpoint reviews.** Two additional independent task reviews passed: correctness/logic/edge cases/performance (`gpt-6-luna`, focused domain pair 40/40) and architecture/spec/types/coverage/document integrity (`gpt-6-luna`, no findings; confirmed the one-second contract, six-entry manifest, defect evidence and 133-scenario matrix).

**Archive follow-up.** After separate owner archive approval and successful archive, update the main `openspec/specs/starter-hold-embodied-slice` Purpose from two spaces to three rooms.

