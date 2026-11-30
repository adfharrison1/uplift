# Finding inventory

Bootstrap G5 record for the proposal audits (see [proposal-reviews.md](proposal-reviews.md)). Every finding is a process or document finding against planning artifacts; no code exists yet, so none is a runtime defect and none enters the defect ledger. "Accepted" means the artifacts were revised; the fix reference is the artifact section. Duplicates across auditors share one disposition.

Bootstrap inventory checked at the proposal checkpoint. `npm run defects -- reconcile --check` is not applicable until code tasks begin.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| A1-01, A3-01 | major | Per-graph `Set` releases once per entry, while acquires count every call, so shared entries leak. | accepted | D5 leases (one reference per entry per lease, idempotent release); spec "Repeated use in one graph is released fully". |
| A1-02, A2-05, A3-14 | major | A build that throws leaks acquired refs, and the page retries it every frame. | accepted | D4 validate-first, D5 lease rollback, D8 build-failure latch; specs "A throwing build leaves the cache unchanged" and "A failing stage build is not retried every frame". |
| A1-03 | major | `compileAsync` never rejects; failures throw synchronously, and timeout plus late settlement could sweep twice. | accepted | D8 sync-throw guard, token invalidated on timeout, one report per swap; specs "A failed warm-up still draws" and "A late settlement after a timeout is ignored". |
| A1-04, A3-05 | major | Input and raycasts during the hold act on an undrawn graph; the 1000 ms hold allows blind walking and outlasts the 0.4 s hop lockout. | accepted | Hold cut to 400 ms; raycasts gated on `canDraw()`; frames still applied; roadmap note that 05d steer reads `canDraw()`; spec "Pointer raycasts do nothing while holding". |
| A1-05, A2-08, A3-03 | major | Plain-object lookup accepts `constructor` as a valid shape. | accepted | D1 `Object.hasOwn` and null-prototype library; spec "An inherited property name is a miss". |
| A1-06, A2-04 | major | The legacy `disposeSceneGraph(root)` destroys shared resources, and task 5 ships with `browserMain` still on it. | accepted | D5 `WeakMap` root-to-lease link makes the legacy call release, not destroy; spec "The legacy root dispose path does not destroy shared resources". |
| A1-07 | minor | Lazily built bodies miss the current desaturation. | accepted | D6 colour at acquire; spec "A body that first appears while desaturated matches the stage". |
| A1-08, A2-10, A3-08 | minor/major | The descendant highlight walk changes today's nearest-id rule; cone, stale ids and variant lifetime are unspecified. | accepted | D6 nearest-id rule, non-toon skip, stale-id no-op, variant entries; new highlight requirement and scenarios. |
| A1-09, A3-02 | minor/major | The material key ignores the theme; fixed-precision geometry keys can merge shapes. | accepted | D5 theme id in material key, exact `String(n)` dimensions; spec "A different theme does not reuse materials". |
| A1-10 | minor | The hitch rationale is overstated and unmeasured; light counts split programs; boot is not warmed. | accepted | Proposal Why reworded; task 1 baseline; D9 acceptance bar; boot warmed (spec "The boot stage is warmed too"). |
| A1-11, A2-10 | minor | The kept build scenario contradicts lazy bodies; tests that break are not listed. | accepted | Scenario now applies a frame; tasks 2, 4 and 6 list the files. |
| A1-12, A3-20 | nit | Offsets are unbounded; scale versus dimensions is unstated; tessellation is not shared. | accepted | Offset `[-200, 200]`, pre-scale wording, `SHAPE_RADIAL_SEGMENTS` and `SHAPE_ICOSAHEDRON_DETAIL` (new requirement). Minimum dimension: rejected, positive finite suffices. |
| A1-13 | nit | The stripped-text arch scan misses strings, and a two-id denylist is brittle. | accepted | Raw-text scan for every `STARTER_HOLD_SHAPES` key. |
| A2-01 | blocker | Task 2 breaks typecheck (optional surface) and exceeds the file cap. | accepted | Task 2 re-scoped with an interim `?? 'wood'` in the builder; content barrel moved to task 3. |
| A2-02 | major | Task 2's fixture list and Verify are incomplete; `makeStageBlueprint` has no props; `stageFor` hard-codes `wood`. | accepted | Task 2 names the files and drops the hard-coded surface. |
| A2-03 | major | Task 1 needs the private token schema. | accepted | Task 1 exports `IdentifierTokenSchema` (3 files). |
| A2-06 | major | The draw gate and tick-while-holding cannot be tested headless. | accepted | D8 `stepCampaignFrame` seam tested with fakes. |
| A2-07 | minor | Timeout, late settle, build throw, first boot, hold-time apply and status ownership have no scenarios. | accepted | Scenarios added to "Room change warms before drawing". |
| A2-09 | minor | The startup check's observable is unclear; interfaces README is missing from task 3. | accepted | D3 records the console exception as the accepted observable; task 3 updates the README. |
| A2-11 | minor | God-ray resources are outside the cache. | accepted | D5 routes god-rays; spec "God-ray resources are cached and released". |
| A2-12 | minor | D5's rejection rationale contradicts D8's deferred sweep. | accepted | D5 alternatives reworded. |
| A2-13, A3-21 | minor/nit | The roadmap row omits the renderer spec; the Session bullet would go stale; integrity procedure skipped. | accepted | D10 and task 7 roadmap and DESIGN_NOTES edits; integrity lenses folded into task reviews. |
| A2-14 | minor | Some scenarios have no named test; the inventory file is missing. | accepted | Task test lists expanded; this file created. The full G6 matrix is task 8. |
| A2-15 | nit | Task 7 sits at the cap and carries manual risk. | accepted | Noted; two source files plus docs. |
| A3-04 | major | The library is never schema-checked at launch. | accepted | D2 content parse plus D3 constructor parse; spec "An invalid library rejects the launch". |
| A3-06 | major | Light-count program variants and neighbour pre-warm are not addressed. | accepted (partial) | Round-trip `renderer.info.programs` evidence and revisit trigger added. Neighbour pre-warm deferred: the proving rooms share one program. |
| A3-07 | minor | No pass criterion for the hitch fix. | accepted | D9 acceptance: no new program on the return leg; longest frame no worse than baseline. |
| A3-09 | minor | Detached bodies stay indexed. | accepted | D7 removes and restores index entries; spec "A departing body is detached". |
| A3-10 | major | Descriptor dimensions are not the drawn extents for radial and icosahedron shapes. | accepted (partial) | The contract owns tessellation so extents are derivable. The extent helper is deferred to 05d, its only consumer (roadmap note). |
| A3-11 | major | One shape per kitbash id is a structural dead end; no variants. | accepted (owner decision, parts only); variants deferred | Owner chose multi-part entries now: `ShapeEntrySchema` `{ surface, parts }` with 1–16 parts (D1, D4; shape-descriptor "Shape entries hold one or more parts"; renderer "A multi-part prop draws one mesh per part"). State variants stay deferred to 05e, addable as an explicit entry field. |
| A3-12 | minor | No `blocksMovement` flag. | deferred | 05d owns blocking rules; additive later. Revisit in `05d-locomotion-footprint`. |
| A3-13 | minor | Surface semantics are muddled for footsteps. | accepted | Proposal Why says footsteps read the floor surface and prop surface serves doors and bumps. |
| A3-15 | minor | Warm-up status sits in fragile, non-live `data-play-status`. | accepted | Dedicated `data-stage-status` live region; spec "Stage status is a dedicated live region". |
| A3-16 | minor | A resize during the hold blanks the canvas. | accepted (documented) | Risks: bounded by the 400 ms hold. |
| A3-17 | minor | The cyan highlight conflicts with the readability rule. | rejected for this change | Dev-lab only; the move off cyan is owned by the readability work (05d/05e). Recorded in design non-goals. |
| A3-18 | nit | `userData` holds a Material reference. | accepted | D6 uses a `WeakMap<Mesh, Material>`. |
| A3-19 | minor | Library lifetime across a multi-epoch swap is undefined. | accepted | D3: shapes, stages and theme are replaced together; ids are unique per launch. |

## Task 1.1 reviews

Two independent task reviews, both run in Claude Code on `sonnet` (Claude list step 1, first run): T1A covered correctness, edges and performance; T1B covered architecture, spec, types, coverage and documentation integrity. Neither saw the other's report. The primary agent reproduced T1A-01 and T1A-02 with a throwaway probe before fixing them.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T1A-01 | minor | Zod's record parser silently drops an own `__proto__` key, so an invalid entry vanishes instead of rejecting. | accepted | `ShapeLibrarySchema` rejects an own `__proto__` key before the record parse; test "rejects an own __proto__ key instead of dropping it". |
| T1A-02 | minor | Library keys are trimmed, so `' crate '` and `crate` merge silently. | accepted | `ShapeKeySchema` requires untrimmed keys, then pipes to `IdentifierTokenSchema`; test "rejects padded keys instead of merging them". |
| T1A-03 | minor | The resolver returns the unfrozen library entry by reference. | rejected | The types are `readonly` throughout, and content deep-freezes its library (D2, task 2). A schema-level freeze adds nothing for compiled-in data. |
| T1A-04, T1B-04 | nit | Inherited-name checks are vacuous on the null-prototype library. | accepted | Resolver and `checkStageShapes` tests also run on a plain-object library, and the resolver test also covers `toString` and `__proto__`. |
| T1A-05, T1B-02 | nit/minor | No `-1` dimension, non-box ceiling, `-200` offset or `Infinity` offset assertions. | accepted | Added to the dimension and offset tests. |
| T1A-06 | nit | The two 200 m constants are equal. | no change | They bound different things and may diverge. |
| T1B-01 | minor | The AGENTS phrase "part variants" does not describe the code. | accepted | Reworded to "entry and part objects strict". |
| T1B-03 | nit | The `checkStageShapes` fixture uses an `as unknown as` cast. | no change | A full prop fixture adds noise; the function reads only `stageId`, `propId` and `kitbashId`. |
| T1B-05, T1A (noted) | nit | `entry === undefined` after `hasOwn` looks dead. | no change | Required by `noUncheckedIndexedAccess`. |

Defect ledger: none of these is a runtime defect in shipped code (all were fixed or rejected before commit), so nothing entered the ledger. `npm run defects -- reconcile --check` passed.

**Manual baseline moved (owner decision).** Task 1.1's manual baseline could not be captured. The page offers no room change, because waypoint and focus buttons list only the focus character's room, and it exposes no frame-time or `renderer.info.programs` readout. The baseline moves to a new dev-instrument task inserted before task 2. Task 1.1's code does not touch rendering, so a baseline taken before task 4 lands still measures pre-change behaviour.

## Task 1.2 reviews

Two independent task reviews, both run in Claude Code on `sonnet` (Claude list step 1, first run). T12A covered correctness, edges, performance and failure containment. T12B covered architecture, spec, types, coverage, documentation integrity and the planning revision `cfd3637`. Neither saw the other's report.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T12A-01, T12B-06 | minor/nit | `lastPublishMs` advanced only on changed text, so after an unchanged pass the window scan ran every frame. | accepted | `publish` advances the throttle on every pass; the throttle test also asserts a change 100 ms after an unchanged pass waits. |
| T12A-02 | minor | A resumed background tab records one multi-second interval that pins the window and peak. | accepted (documented) | Dev instrument with a reset command; the interfaces README says to reset the peak before each measured trip. |
| T12A-03 | nit | The first interval spans the boot gap. | no change | Reset clears the peak, and the window clears within `5` s. |
| T12A-04 | nit | Out-of-order timestamps leave a briefly stale window. | no change | rAF timestamps are monotonic. |
| T12A-05 | nit | The program count is sampled only on a throttle pass. | no change | The count is part of the text, so a change publishes on the next pass. |
| T12B-01 | minor | The `onFrame` readout wiring has no automated test. | accepted (manual) | Headless tests cannot run the WebGL loop. Run 1 was inconclusive. Owner run 2 on the reference Mac, recorded in `measurements.md`, observed the readout updating and resetting, hidden-page skipping, the program counts and the room-change line. |
| T12B-02 | minor | The MODIFIED copy silently amends the nearby-floor-click scenario. | accepted | Recorded in the proposal-reviews revision note. |
| T12B-03 | minor | The spec is silent on de-duplication. | accepted | "without duplicates" added to the waypoint-commands scenario. |
| T12B-04 | nit | AGENTS says the session clamps the interval. | accepted | Reworded to the raw interval, not `dtSeconds` after catch-up caps. |
| T12B-05 | nit | Row A1-10 still says "task 1 baseline". | no change | Historical disposition; the move is recorded above. |

Defect ledger: no runtime defect reached shipped code. `npm run defects -- reconcile --check` passed.

### Owner baseline run 1 (task 1.2, before commit)

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T12-OWN-01 | major | The first readout could not measure the acceptance bar. It counted hidden-page gaps as frames (`999.8` ms, `16616.2` ms). The live program count cannot show a release-and-recompile. It did not capture the swap frame. | accepted | The readout skips hidden-page gaps, counts created programs from program ids, and holds the last room change's work and next interval. D11, the play-shell "Dev frame readout" requirement and task 1.2 are updated. Run 1 is recorded as inconclusive in `measurements.md`. A fresh pair of task reviews covers the revised diff. |

### Task 1.2 re-review (revised readout)

A fresh pair of reviews ran on the revised diff, both in Claude Code on `sonnet` (Claude list step 1, first run). R12A covered correctness, edges, performance and containment. R12B covered architecture, spec, coverage, docs and evidence fidelity. Neither saw the other's report.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| R12A-01 | major | Focus-button swaps run `applyStage` outside the frame loop, so they are not timed. | rejected as a defect (documented) | D11 scopes timing to frame-detected swaps. Focus buttons list only characters in the focus room, so they cannot swap the stage in the proving slice. D11 now says so. |
| R12A-02 | minor | A skipped interval is wrongly taken as a pending room change's next frame. | accepted | A skip marks the pending next frame `NaN`, shown `n/a`. Test "marks the room change next frame unknown when that interval is skipped"; spec scenario amended. |
| R12A-03 | minor | `skipNext` on `visibilitychange` depends on event order. | accepted | The page skips any interval recorded while hidden or spanning a visibility change. |
| R12A-04 | nit | The program-read closure is allocated every frame. | accepted | Hoisted to `readPrograms`. |
| R12A-05 | nit | It publishes with no stage panel. | accepted | Publish runs only when the readout line exists. |
| R12A-06 | minor | A readout throw would skip `input.sync()`. | accepted | `input.sync()` runs before the readout. |
| R12B-01, R12B-02 | minor | The new page wiring has no automated test, and the T12B-01 row is stale. | accepted (manual) | Task 1.2 lists the wiring as manual-only; the T12B-01 row now points to run 2. |
| R12B-03 | minor | The run 1 record omits the implied reset, states an inference as fact, and gives no source for the CPU model. | accepted | `measurements.md` reworded; the CPU model is cited to `sysctl` on the host. |
| R12B-04 | minor | Docs do not say to reset before each trip. | accepted | The README, D11 and the task 1.2 evidence bullet say so. |
| R12B-05 | nit | The readout test used a stale format string. | accepted | Uses `formatFrameReadout`, and asserts `pre-line`. |
| R12B-06 | nit | No test joins `countPrograms` to the readout text. | accepted | The program-count test asserts `programs live 1 · created 2` through `publish`. |
| R12B-07 | nit | Boot might register as a room change. | no change | `PlaySession` resolves the boot stage before the first frame, so the first frame reports no release. Run 2 checks that the line starts at `none`. |

## Task 2.1 reviews

Two independent task reviews, both run in Claude Code on `sonnet` (Claude list step 1, first run). T2A covered correctness, edges, behaviour preservation and containment. T2B covered architecture, spec, coverage and documentation integrity. Neither saw the other's report.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T2A-01 | nit | The interim builder's hard-coded boxes duplicate `STARTER_HOLD_SHAPES`, and no test ties them. | no change | Task 4 replaces the interim builder with descriptor-driven geometry and its bounding-box test. |
| T2A-02 | nit | `crate_prop` has no starter-hold consumer. | no change | It is the non-portal proving shape, and the interim builder's crate fallback matches it; task 4 consumers and later content use it. |
| T2B-01 | minor | Docs imply the launch and renderer already read shapes. | accepted | Content README and AGENTS say the launch and renderer do not read the library yet; the schema comment points to `ShapeDescriptor.ts`. |
| T2B-02 | nit | The recipe's key rule is imprecise. | accepted | The AGENTS recipe states the token pattern and the no-whitespace rule. |
| T2B-03 | nit | The new scan asserts only the raw-text half of "Application stays free of shape tables". | no change | The existing layer-boundary architecture test asserts the import half. |
| T2B-04 | nit | Deep-freeze is sampled at one nested path. | no change | `deepFreeze` recurses through `Object.values`; the sample proves nesting. |

Defect ledger: no runtime defect reached shipped code. `npm run defects -- reconcile --check` passed.

## Task 3.1 reviews

Two independent task reviews, both run in Claude Code on `sonnet` (Claude list step 1, first run). T3A covered correctness, trust boundary and containment. T3B covered architecture, spec, coverage and documentation integrity. Neither saw the other's report.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T3A-01 | minor | The invalid-library error echoes unquoted, unbounded library keys and lists unbounded misses. | accepted | Keys are `JSON.stringify`-quoted and cut to `64` characters; both lists show at most `20` items plus "and N more". Tests "rejects … with a quoted, bounded key" (including a newline-forging key) and "bounds a long miss list". |
| T3A-02 | minor | The session validates the library but keeps no parsed copy, so a later mutation or a prototype-bearing object is unchecked. | rejected | Launch content is compiled-in and deep-frozen (D2). The renderer (task 4) resolves through the same `Object.hasOwn` resolver and throws on a miss, so a retained copy adds an API without closing a reachable gap. |
| T3A-03, T3B-04 | minor/nit | "World unchanged" holds trivially, and nothing pins the check-before-floor ordering. | accepted | Test "checks shapes before the stage floor": the same launch fails the floor check with a valid library and fails the shape check without one. |
| T3A-04 | nit | Root, `__proto__` and bad-key library failures are not exercised through `PlaySession`. | accepted | `it.each` over a null library, an own `__proto__` key and a non-token key, with exact messages. |
| T3A-05 | nit | `toMatchObject` on the door's parts. | no change | Array matching is length-exact, so the single part is pinned. |
| T3B-01 | minor | "Blank page" is inaccurate; the shell and canvas mount first. | accepted | The interfaces README says the exception comes after the shell and canvas mount and before the first frame. |
| T3B-02 | minor | The application README's payload list omits `STARTER_HOLD_SHAPES`. | accepted | Added. |
| T3B-03 | minor | The tests guides do not mention `makeShapeLibrary`. | accepted | `tests/README.md` and `tests/AGENTS.md` item 9 describe it. |
| T3B-05 | nit | try/catch plus `toContain` would pass an empty message on no throw. | accepted | `thrownMessage` fails when nothing is thrown, and the message prefix is asserted. |
| T3B-06 | nit | `'(library)'` fallback for root-level issues. | no change | Intended; now covered by the null-library case. |

Defect ledger: no runtime defect reached shipped code. `npm run defects -- reconcile --check` passed.

## Task 4.1 reviews

Two independent task reviews, both run in Claude Code on `sonnet` (Claude list step 1, first run). T4A covered correctness, edges, behaviour preservation and containment. T4B covered architecture, spec, coverage and documentation integrity. Neither saw the other's report.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T4A-01 | nit | Picture preservation is argued from the shape data, not asserted against `STARTER_HOLD_SHAPES`. | accepted | Test "draws the proving door and crate as the boxes they were before shapes existed" pins both boxes, offsets and the wood colour. |
| T4A-02 | nit | Same-surface parts share one material, which might be disposed once per mesh. | no change | `disposeSceneGraph` dedupes geometries and materials through sets; task 5 moves ownership into the counted cache. |
| T4B-01 | minor | `tests/README.md` does not list the new test file. | accepted | The interfaces bullet names descriptor-drawn props and `StagePropShapes.test.ts`. |
| T4B-02 | nit | The icosahedron tessellation might not be asserted. | no change | The test asserts `detail: SHAPE_ICOSAHEDRON_DETAIL`. |
| T4B-03 | nit | `buildShapePartGeometry` is not re-exported from the interfaces barrel. | no change | The module export is enough for its consumers; a barrel edit would add a fourth source file to the task. |

Defect ledger: no runtime defect reached shipped code. `npm run defects -- reconcile --check` passed.

## Task 5.1 reviews

Two independent task reviews, both run in Claude Code on `sonnet` (Claude list step 1, first run). T5A covered counting, rollback, highlight, leaks, behaviour preservation and containment. T5B covered architecture, spec, coverage and documentation integrity. Neither saw the other's report.

Implementation note: the lease gained `rollback()`. D5 says a failed build calls `releaseAll()`, but the spec requires a throwing build to leave entry counts unchanged, so `rollback()` also disposes the entries that build created when nothing else holds them.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T5A-01, T5B-01 | minor | A frame applied after disposal re-acquires highlight variants on a released lease, which a shared cache never sweeps. | accepted | A released lease throws on `geometry`/`material` and `highlightVariant` returns its base; a disposed graph ignores frames. Test "ignores frames after disposal and refuses acquires on a released lease". |
| T5A-02, T5B-05 | minor/nit | Desaturation is tracked per graph but colour lives on shared materials. | accepted | Owner asked to close it. The cache records each material's applied desaturation and a colour version; a graph re-checks when its value or the version changes and recolours only materials showing another value. Test "keeps shared material colour right for two graphs on one cache, and settles when they agree". |
| T5A-03, T5B-04 | minor/nit | The graph link is by object identity, and a sub-root falls to the legacy traversal, which would dispose cache-held resources. | accepted | Owner asked to close it. Caches mark every resource they build and the plain traversal skips them; frames look the graph up by `stageRoot`, so a copied `BuiltStageScene` works. Test "never destroys cache resources through a sub-root, and reaches the graph through a copy". |
| T5A-04 | nit | Material keys assume a theme id fixes its colours. | accepted | Stated on `leaseToonMaterial`. |
| T5A-05 | nit | The god-ray cone key is hand-written. | no change | It is the only open cone and its key cannot collide with `cone\|…`. |
| T5A-06 | nit | Variants stay held until the graph is disposed. | no change | Bounded at two per base material and released with the graph. |
| T5B-02 | minor | The rollback test asserts `size()` but not reference counts directly. | no change | Releasing the resident graph and sweeping to an empty cache fails if the rollback leaked any reference. |
| T5B-03 | minor | The cache is not exported from `src/interfaces/index.ts`. | no change | Composition imports `three/` modules directly; a barrel edit would make a fourth source file. |
| T5B-06 | nit | AGENTS does not say highlight variants are cached. | accepted | AGENTS calls `highlightVariant` a cached entry. |

Defect ledger: no runtime defect reached shipped code. `npm run defects -- reconcile --check` passed.

## Task 6.1 reviews

Two independent task reviews, both run in Claude Code on `sonnet` (Claude list step 1, first run). T6A covered correctness, edges, page behaviour and containment. T6B covered architecture, spec, coverage, documentation integrity and the owner-requested `design.md` D5/D6 update for what task 5.1 shipped. Neither saw the other's report.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T6A-01, T6B-02 | minor | Selected-on-attach and the detach-then-clear-then-return highlight paths are untested. | accepted | Tests "highlights a body that attaches while selected" and "restores the highlight on a detached body when the selection clears, and re-highlights on return". |
| T6A-02 | minor | No test for a body id shared with a stage entry, or for a released graph. | accepted | Tests "never overwrites or deletes a stage entry that shares a body id" and "builds no body for a released graph". |
| T6A-03 | minor | Two bodies sharing an id leave the survivor unindexed after the first detaches. | accepted | `reseedIndexEntry` points a freed id at another attached body carrying it. Body ids are `npc.<characterId>.part.<slot>`, so the case needs a malformed visual and has no natural test. |
| T6A-04 | minor | A throwing body build is retried every frame and piles acquisitions on the lease. | accepted | `failedBodies` records it once; references already acquired stay on the graph's lease until disposal. Test "fails a throwing body build once and keeps drawing the rest of the stage". |
| T6A-05, T6B-04 | nit/minor | A released graph now also skips prop poses. | accepted (documented) | D7 and the interfaces README say a released graph applies only camera, fog and god-ray visibility. |
| T6A-06, T6B-01 | nit | The renderer no longer checks the pose space, and the inspector-card space guard is dead. | accepted | `syncBodies` skips a pose outside `activeSpaceId`; the dead guard is removed. |
| T6A-07 | nit | Lineage-only visuals pose but draw no body. | accepted | Comment in `syncBodies`; matches "Bodies require a matching visual". |
| T6B-03 | minor | No evidence that `save-codec.test.ts` was checked. | accepted | Checked: it reads `char_alpha`, which is in the drawn stage's space, and passes unchanged in `npm run verify`. |
| T6B-05 | nit | The portal-entry scenario is covered inside the door-swap test. | no change | Noted in this evidence; the door-swap test asserts the walker's stage-local pose. |

Defect ledger: no runtime defect reached shipped code. `npm run defects -- reconcile --check` passed.

## Task 7.1 reviews

Two independent task reviews, both run in Claude Code on `sonnet` (Claude list step 1, first run). T7A covered the residency state machine, the frame step, page wiring, resource safety and containment. T7B covered architecture, spec, coverage and documentation integrity. Neither saw the other's report.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T7B-01 | major | The raycast-inert test used its own lambda, not the page's gate. | accepted | `drawableGraph(residency)` is exported, used by the page's three raycast closures, and tested directly. |
| T7A-01, T7B-02 | minor | The interval before a swap (or after a focus-button swap) counted toward the hold, so a hitch or hidden tab could time out at once. | accepted | Residency ignores the first `advance` after any swap. Tests: the timeout test's first advance, and "never charges the interval before a swap to the hold, in the frame step or after a focus swap". |
| T7A-02, T7B-04 | minor | A throwing `release` left a half-released resident; port throw rules were undocumented. | accepted | `swap` drops the graph before `release`; the options comment and D8 say `build`/`warm` failures are contained and `release`/`sweep`/`report` must not throw. Test "drops the graph even when release throws". |
| T7A-03 | minor | A throwing sweep in the settle callback would skip the failure report. | accepted | `settle` reports before sweeping. |
| T7A-04 | nit | The stage status was never cleared. | accepted | A new swap calls `report(null)`, which clears the region. Test "clears the stage status when a new swap starts". |
| T7A-05 | nit | `roomChangeWorkMs` misses the first real draw after a held swap. | accepted (documented) | The interfaces README says the peak, not the room-change line, shows that draw; the line keeps the task 1.2 baseline's scope. |
| T7B-03 | minor | AGENTS said "frames that release a stage". | accepted | AGENTS says frames that swap the resident stage, timing swap, apply and any draw, not the tick. |
| T7B-05 | nit | `roomChangeWorkMs` null path untested. | accepted | The swap-frame test asserts `null` without a clock; the latch test asserts the timed value. |
| T7B-06 | nit | `DESIGN_NOTES.md` also flips the `validateLaunch` interim-check and minimal-audio `surface` lines to shipped. | accepted | Both are accurate (the loader check shipped with task 3.1 and the descriptor carries `surface`); raised to the owner in the approval package. |

Defect ledger: no runtime defect reached shipped code. `npm run defects -- reconcile --check` passed.

## Owner decisions during apply

| ID | Decision | Recorded in |
| --- | --- | --- |
| O-01 | Insert task 1.2, the dev room-change instrument, as a ninth task. | `tasks.md`, design D11, `proposal-reviews.md` revision note |
| O-02 | Add the trip-peak rule to D9 acceptance (`680bd65`). | design D9, `measurements.md` run 2 |
| O-03 | Close T5A-02 and T5A-03 in code rather than by documentation. | Task 5.1 rows above, design D5/D6 |
| O-04 | Bring design D5–D7 up to date in task 6.1. | Task 6.1 commit, design D5–D7 |
| O-05 | Collect task 7.1 browser readings before its commit. | `measurements.md` run 3 |
| O-06 | Reword the D9 next-frame acceptance to "within one display refresh of baseline". | design D9, `measurements.md` run 3 acceptance table |

## Delivery reviews (task 8.1)

Six independent delivery reviews, all run in Claude Code on `sonnet` (Claude list step 1, first run), in one wave. Each had its own brief and none saw another's report. Full reports and per-reviewer dispositions are in `delivery-reviews.md`. All six returned "passed".

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| D1-01 | minor | A failed build left the previous room drawn on the canvas. | accepted | `stepCampaignFrame` takes `clear` and calls it while no graph is resident; the page passes `renderer.clear()`. Test "clears the canvas instead of leaving the old room drawn after a failed build". |
| D1-02 | minor | A timeout status stays after the stage draws. | accepted (documented) | Interfaces README: a code stays until the next swap. The spec asks for one status per swap. |
| D1-03 | nit | A throw from `report`/`sweep` inside the settle callback would be an unhandled rejection. | no change | Ports must not throw (options comment, D8); the state is already `ready`. |
| D1-04, D5-02a | nit/low | The focus-change catch labels any throw `stage_build_failed`. | no change | Build failures are contained in `swap`; only a port-contract violation reaches the catch, and D8 asks for status text over an escaped pointer-handler exception. |
| D1-05, D5-02b | nit/low | The renderer reads the raw library, not the session's parsed copy. | no change | Launch libraries are deep-frozen content (content AGENTS recipe); a mutated library fails the renderer's own `resolvePropShape` and is contained as `stage_build_failed`. |
| D1-06 | nit | Miss-list ids were echoed unquoted and unbounded. | accepted | `launchErrorId` keeps plain ids as authored and JSON-quotes and bounds anything else. Test "quotes and bounds an unparsed id in the miss list". |
| D2-01, D2-02 | minor/nit | `tests/README.md` and `AGENTS.md` missed new suites and overstated the boundary scan. | accepted | Both guides updated. |
| D3-01 | med | Run 3 swap work is not like for like with the baseline. | accepted | `measurements.md` run 3, its acceptance table and the G3 row say the first render moved to a later frame bounded by the trip peak. |
| D3-02, D3-03, D6-09 | med/low/nit | The hold is unmeasured; the sample is one same-program trip; the first change read `none`; the baseline 50 ms cause is unconfirmed. | accepted (documented) | Limits recorded in `measurements.md` run 3 and the G3 row. |
| D3-04, D3-05 | low | "No allocation" and "cost nothing" overstate. | accepted | D6 and G3 say no material construction, recolour or tree walk; the builder comment is reworded. |
| D3-06 | low | Bodies are never evicted; draw calls are unmerged. | accepted (documented) | G3 revisit note; pooling owned by `cm-presence-render-crowd`. |
| D3-07, D5-03 | info | Lazily built bodies and variants are outside the warm-up set. | accepted | D8 alternatives paragraph notes they share the toon program today and when that would stop holding. |
| D4-01, D4-02 | minor | No test drew through the frame step after settling, or pinned release-before-build. | accepted | Tests "draws through the frame step once the warm-up settles, applying before rendering" and "releases the old graph before building the next". |
| D4-03 | nit | `setTimeout` flush. | accepted | Microtask flush. |
| D4-04 | nit | A body-failure test name overstated it. | accepted | Renamed; asserts the camera and stage index still update. |
| D4-05 | nit | The stale-id assertion was weak. | accepted | Every toon mesh's emissive is asserted black. |
| D4-06 | nit | No shared-cache god-ray swap. | accepted | The swap test's stages carry god-rays. |
| D5-01 | low | The created program count is a lower bound. | accepted (documented) | Interfaces README. Run 3's flat count is consistent with no recompile but cannot rule out one torn down within `250` ms. |
| D6-01 | minor | `DESIGN_NOTES.md` still describes a single-part descriptor. | accepted | The bullet keeps the owner wording and adds the shipped `{ surface, parts }` form. |
| D6-02 | minor | Deferred footprint details, `blocksMovement` and state variants were missing downstream. | accepted | `05d-locomotion-footprint` and `05e-settings-model` roadmap notes. |
| D6-03 | minor | The lab-JSON and loader integration was missing downstream. | accepted | `pre-05b-pack-source-of-truth` and `pre-05b-launch-validation` roadmap scopes. |
| D6-04, D6-05 | nit | Crowd pooling and the neighbour pre-warm trigger were missing downstream. | accepted | `cm-presence-render-crowd` scope and the `DESIGN_NOTES.md` residency bullet. |
| D6-06 | minor | Owner D9 decisions lacked inventory rows. | accepted | "Owner decisions during apply" above. |
| D6-07, D6-08 | nit | `tasks.md` task-count wording and task 1.2 bullet nesting. | accepted | Both fixed. `proposal-reviews.md` keeps its wording as the approval-time record. |

Defect ledger: no runtime defect reached shipped code. `npm run defects -- reconcile --check` passed.

## Archive correction

| ID | Decision | Recorded in |
| --- | --- | --- |
| O-07 | The first archive run stopped because ledger defect S5-02 ("Frame and stage-build work scales with the whole cast", major) was owned by this change and open; the closing package had wrongly stated that no ledger defect was owned. The owner chose to reassign rather than verify it: tasks 6.1 and 7.1 shipped a partial fix, while the per-frame sort of every entity id remains and crowd-scale cost was not re-measured. S5-02 now belongs to `cm-presence-render-crowd`. | `openspec/defect-ledger.yaml` (S5-02 revision 3, ledger revision 262), `closing-evidence.md` G5 |
| O-08 | S5-05 ("Renderer-owned shape literals and closed vocabulary", major) was also owned and open. Props now draw from the content shape library; wall motif, headgear, cloak, held-prop and drone-disguise shapes remain renderer switches (a declared non-goal). The owner chose to reassign it to `pre-05b-pack-source-of-truth`, whose scope makes kitbash recipes data. | `openspec/defect-ledger.yaml` (S5-05 revision 4, ledger revision 263) |
| O-09 | S5-07 ("Per-part geometry/material allocation and caching", minor) was also owned and open. The owner chose to verify the caching half here, after an independent review, and split the Tier-3 draw-call merge into successor S5-07-merge, owned by `cm-presence-render-crowd`. | `s5-07-review.md`, `openspec/defect-ledger.yaml` |
