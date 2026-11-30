# Closing evidence (task 8.1)

Change `pre-05d-renderer-shape`: shape descriptor, counted stage resources, resident-space bodies and the warm room change. This report is the task evidence for the closing checkpoint. Scenario coverage is in `closing-scenario-matrix.md`, task and delivery review dispositions in `finding-inventory.md`, and manual measurements in `measurements.md`.

## Scope and commits

| Task | Commit | Subject |
| --- | --- | --- |
| 1.1 | `b39e52e` | feat(application): add shape descriptor and prop resolver |
| (plan) | `cfd3637` | docs(openspec): add dev room-change instrument task |
| 1.2 | `e4ee43b` | feat(interfaces): add dev room-change controls and frame readout |
| (plan) | `680bd65` | docs(openspec): add trip peak to acceptance |
| 2.1 | `062be24` | feat(content): require prop shape ids and add proving shapes |
| 3.1 | `5db592e` | feat(application): check launch shapes before play |
| 4.1 | `654bce6` | feat(interfaces): draw stage props from shape descriptors |
| 5.1 | `1c383ba` | feat(interfaces): share stage resources through counted leases |
| 6.1 | `7b1c82c` | feat(interfaces): build bodies only for resident poses |
| 7.1 | `0d1473c` | feat(interfaces): warm resident stages before drawing |

Each task touched at most three source or tooling files plus tests and docs, and had two independent task reviews on `sonnet` (Claude list step 1) before the owner approved its commit. Runtime layers: application, content and interfaces (the cap). Domain is unchanged.

## Commands at the closing checkpoint

| Command | Outcome |
| --- | --- |
| `npx openspec validate pre-05d-renderer-shape --strict` | valid |
| `npm run verify` | format, lint, typecheck and test PASS |
| `npm run defects -- reconcile --check` | `{"ok":true,"active":25,"resolved":54}` |
| `npm run apply:checkpoint -- pre-05d-renderer-shape 8.1` | required subject `chore(renderer): close renderer shape evidence` |

## G1–G6

| Gate | Status | Record |
| --- | --- | --- |
| G1 Consumer trace | verified | Shapes: `browserMain` startup → `CampaignLaunch.shapes` → `PlaySession` constructor (`assertLaunchShapes`, thrown launch error) and `buildStageSceneGraph` → prop meshes in `stageRoot` (SPS, PSS). Cache: `browserMain` → `createStageResidency` build/release/sweep → GPU `dispose` events (SRC). Poses: `PlaySession.frame` → `RenderFrameBuilder` filter → `applyRenderFrameToScene` → body attach and detach in `stageRoot` (RFB, PDB). Residency: animation frame → `stepCampaignFrame` → `render` call or `data-stage-status` text (SR), and on the reference Mac the drawn page (run 3). |
| G2 Trust boundary | verified | Shapes and stages are compiled-in content, but the launch parses the library through `ShapeLibrarySchema` (strict objects, bounded dimensions and offsets, token keys, own `__proto__` rejected, null-prototype copy) and the resolver uses `Object.hasOwn`, so prototype names are misses (SD, PSS). Launch errors quote ids, cut to `64` characters, and list at most `20` items. No new HTTP route; no paths in errors. |
| G3 Hot-path cost | verified with limits | Per frame: no material construction, recolour or tree walk on an unchanged frame (SRC unchanged-frame test spies `setHSL`, `traverse`, `Material.clone`); body work is O(poses) map lookups; highlight and recolour run only on change. Per prop at most `16` part meshes. Per room change: one build from cached resources and one `compileAsync`. Small per-frame objects remain (frame copies, the outcome object, map iterators; `RenderFrameBuilder` still sorts all entity ids, parked S3-16). Measured on the reference Mac (run 3): trip peak `17.8` ms (baseline `50.0`), created programs flat at `1` over A→B→A (baseline 1 → 2 → 3), next frame `16.7` ms (one display refresh; D9 reworded by owner decision), swap-frame work `1.0` ms (baseline `12.5`, not like for like: a held swap frame no longer draws, so the first render moved into a later frame bounded by the trip peak). Limits: the hold duration is unmeasured; one A→B→A trip between two same-program rooms; the first room change read `none` and is unexplained; the baseline's 50 ms frame has an unconfirmed cause. Revisit at scale: `syncBodies` is O(poses + bodies) and keeps detached bodies (pooling owned by `cm-presence-render-crowd`); draw calls scale as props × parts with no merging. |
| G4 Failure containment | verified | Launch shape errors throw before `WorldState` changes (PSS). A throwing stage build rolls back its lease (SRC) and leaves residency `failed`, reported once and not retried for that stage (SR). A warm-up that rejects, throws synchronously or times out still draws with one status line (SR). A superseded or late warm-up is ignored. A throwing body build fails once per graph (PDB). A throwing `release` cannot leave a half-released resident (SR). Known limit: a `compileAsync` poll after context loss cannot be cancelled and ends when its materials are swept (D9). |
| G5 Defect reconciliation | verified | Every task and delivery finding, and every owner decision made during apply, has a disposition in `finding-inventory.md`; the six delivery reviews (all passed) are in `delivery-reviews.md` and `final-reviews.yaml`. No runtime defect reached shipped code. Correction at archive: the ledger assigned S5-02 ("Frame and stage-build work scales with the whole cast", root-and-branch review) to this change, which the closing package missed. Tasks 6.1 and 7.1 fix most of it (poses only for the drawn space, bodies only for present poses, no per-frame stage traversal, room changes from a shared cache), but `RenderFrameBuilder` still sorts every entity id per frame and crowd-scale cost was not re-measured. By owner decision S5-02 was reassigned to `cm-presence-render-crowd` with that partial fix recorded (ledger revision 262). The change also owned S5-05 (renderer-owned shape literals: the props half shipped; motif and character kitbash literals remain, a declared non-goal), reassigned to `pre-05b-pack-source-of-truth` (ledger revision 263), and S5-07 (per-part allocation: the caching half verified by an independent review in `s5-07-review.md`, the draw-call merge split into S5-07-merge owned by `cm-presence-render-crowd`). `npm run defects -- reconcile --check` passes. |
| G6 Scenario traceability | verified with limits | All 108 delta scenarios map to a named test or manual run 3 in `closing-scenario-matrix.md`, all PASS. Limits stated there: `compileAsync` and real WebGL draws are evidenced manually; `bootCampaignPage` wiring has no Vitest boot test. |

## Delivery review fixes

The six delivery reviews passed. Their accepted findings were fixed in this task: canvas clear while no graph is resident; bounded ids in the launch miss list; four test additions and three test tightenings in `StageResidency.test.ts`, `StageResourceCache.test.ts` and `PoseDrivenBodies.test.ts`; evidence wording corrected for run 3 (swap work not like for like, hold unmeasured, same-program sample); `tests/` guides; `DESIGN_NOTES.md` and roadmap downstream notes; `tasks.md` wording and nesting.

These fixes touch four source files (`PlaySession.ts`, `stageResidency.ts`, `browserMain.ts`, and a one-line comment in `RenderFrameBuilder.ts`), one over the three-file cap; the owner approved the commit with that exception recorded.

## Unplanned fixes and plan changes

Recorded here so the closing task owns them; each is also in `finding-inventory.md` or the commit that carried it.

- **Task 1.2 inserted** (owner decision): the dev page could not trigger a room change, so a dev room-change instrument and frame readout were added before the baseline.
- **Readout revised after run 1**: hidden-page gaps skipped, created program count, room-change timing.
- **D9 trip-peak rule added** (owner decision, `680bd65`).
- **Task 5.1**: lease `rollback()` (the spec requires a throwing build to leave counts unchanged); shared material colour tracked on the cache and plain-root disposal skipping cache resources (owner asked to close T5A-02 and T5A-03 rather than document them).
- **Task 6.1**: `design.md` D5–D7 brought up to date with what shipped (owner request); body build failure latch, index re-seed, defensive space skip.
- **Task 7.1**: first hold advance after a swap ignored; `drawableGraph` exported; status cleared on swap; release made exception-safe; D9 next-frame acceptance reworded to "within one display refresh of baseline" (owner decision, run 3).
- **Docs**: `DESIGN_NOTES.md` also marks the interim launch check and the descriptor's `surface` shipped (raised to the owner in the 7.1 package).
