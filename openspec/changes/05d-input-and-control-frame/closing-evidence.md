# Closing evidence (task 5.1)

Change `05d-input-and-control-frame`: control frame and steer latch, a camera placed by volume yaw, pitch and distance, the session zoom-out and focus override, a code-keyed input state, and play controls driven from one input frame per animation frame. This report is the task evidence for the closing checkpoint. The other records are:

- scenario coverage: `closing-scenario-matrix.md`;
- task, delivery and defect review dispositions: `finding-inventory.md`;
- manual checks: `measurements.md`;
- ledger defect verification: `defect-review.md`;
- delivery reviews: `delivery-reviews.md` and `final-reviews.yaml`.

## Scope and commits

| Task | Commit | Subject |
| --- | --- | --- |
| (plan) | `ced9d38` | docs(openspec): propose 05d-input-and-control-frame |
| 1.1 | `e55c01f` | feat(application): add control frame, steer and latch |
| 2.1 | `ad7467e` | feat(application): place the camera by volume yaw, pitch and distance |
| 2.2 | `1bd5934` | feat(application): add session zoom-out and camera focus override |
| 3.1 | `c5c68e4` | feat(interfaces): read keys by code into an input frame |
| 4.1 | `bd47ab8` | feat(interfaces): drive play controls from the input frame |

Each task touched at most three source files plus tests and docs. Each had two independent task reviews on `sonnet` (Claude list step 1) before the owner approved its commit, and task 4.1 also had a delta review of the owner's option 2. Runtime layers: application, content and interfaces (the cap). Domain is unchanged.

## Commands at the closing checkpoint

| Command | Outcome |
| --- | --- |
| `openspec validate 05d-input-and-control-frame --strict` | valid |
| `npm run verify` | format, lint, typecheck and test PASS |
| `npm run defects -- reconcile --check` | `{"ok":true,"active":27,"resolved":55}` after the transitions (ledger revision 275) |
| `npm run apply:checkpoint -- 05d-input-and-control-frame 5.1` | required subject `chore(input): close input and control frame evidence` |

## G1–G6

| Gate | Status | Record |
| --- | --- | --- |
| G1 Consumer trace | verified | **Keys:** a browser `keydown` or `keyup` goes to `bindInputEvents`, then `createInputState`, then `fold()` at the start of each animation frame in `browserMain`. From there `applyInputFrame` drives the observable results: `PlaySession.setPaused` / `setLabMode` and the `data-play-status` text; `toggleZoomOut`, then `RenderFrameBuilder` `zoomedOut`, then the drawn camera distance; `setFreeCamOffset`, then the de-anchored camera; and the steer, which reaches the `data-dev-readout="input"` text (PI, IS, PSC, manual run 1). **Camera:** the volume yaw, pitch and offset length go through `RenderFrameBuilder` to `CameraRenderState.position` and `lookAt`, then to `applyRenderFrameToScene`, which drives the Three.js camera (RFB, SH, manual load pictures). **Control yaw:** `CameraRenderState.controlYawDegrees` is held as the previous frame's `control`, then `applyInputFrame` and `createSteerLatch`, and reaches the readout. **Seam:** `setCameraFocusOverride` reaches `focusPositionOverride` and the camera's look-at (PSC, PSS). It has no runtime caller by design; `07-camera-directive-stack` owns the caller. The steer reaches no body by design; `05d-locomotion-footprint` dispatches it (owner decision O-01). |
| G2 Trust boundary | verified | Key events are untrusted browser input. Only `code`, `repeat`, the modifier flags, `isComposing` and `target` are read, through duck typing (`Reflect.get`) with missing fields read as unset (IS). Codes are looked up in a `Map` built from the frozen table, so `toString` and `constructor` are misses (IS). Editable targets and Ctrl, Meta and Alt chords are never prevented. Camera volume angles and offsets come from validated content, and non-finite values fall back to finite ones (RFB). There is no new HTTP route, storage or path. |
| G3 Hot-path cost | verified with limits | Per animation frame the page folds the input, which allocates about five small objects (a held set and its sealed copy, the sealed pressed set, a new pending set and the frame). It applies the input (a few branches and one latch step) and formats one short readout string; the DOM write happens only when the text changes. Nothing added per frame scales with entities or props. The camera now runs one distance spring in place of three position springs, plus some trigonometry. On the reference Mac the frame readout showed a frame max of `17.7`–`17.8` ms over 5 s in both rooms, which is consistent with vsync-bound 60 FPS, and room-change work of `2.9` ms (run 1 readouts A–C). Limits: this is not an A/B measurement. There is no frame-time baseline from before the change, readings were taken with no key held, and the `166.7` ms peak in readout A is the load-time warm-up. Per-frame allocations are small but not zero (T3A-01, T4A-03, D3-01). |
| G4 Failure containment | verified | A lost key cannot leave an action held: `blur`, `pagehide`, a hidden page, an editable focus and Meta all release every key and drop pending presses, and a late `keyup` does not stick (IS; manual tab switch and Cmd rows). A kept frame's sets throw on mutation (IS). Non-finite camera inputs fall back to finite values and the placed pitch is clamped to `±89°` (RFB). Free-cam time is capped at `0.25` s and non-finite or negative times give no movement (PI). A stale-stage or non-finite yaw is never latched (CF, PI). The frame loop still re-arms after a throw (`startCampaignFrameLoop`, unchanged). Limits: the release paths are the listed ones, so a `keyup` swallowed without a blur (for example by a macOS context menu) is logged for the locomotion change (D1-03). A key tapped down and up within one frame presses but never holds, and two taps of one action in one frame count once (D1-04). |
| G5 Defect reconciliation | verified | Every task review, delta review and manual finding has a disposition in `finding-inventory.md`, as does every owner decision made during apply (O-04). The owned ledger defects S5-06, S5-09 and S5-11 are verified with evidence through the checked commands, after an independent review in `defect-review.md`. The capture-stack half of S5-11 is split into the successor finding S5-11-capture, owned by `07-camera-directive-stack`. Delivery finding D1-03 is logged as IN05D-CTXMENU-01, owned by `05d-locomotion-footprint`. `npm run defects -- reconcile --check` shows no open defect owned by this change. |
| G6 Scenario traceability | verified with limits | All 82 delta scenarios map to a named test or to manual run 1 in `closing-scenario-matrix.md`, and all PASS. Limits are listed there: `bootCampaignPage` has no Vitest boot test, and real key delivery is evidenced manually. |

## Unplanned fixes and plan changes

Recorded here so the closing task owns them. Each is also in `finding-inventory.md` or in the commit that carried it.

- **Task 1.1:** a turn is reported with no latched yaw; the docs no longer overclaim unshipped behaviour (T1A, T1B).
- **Task 2.1:**
  - the placed pitch is clamped to `±89°`;
  - every camera spring is finite-guarded;
  - non-finite volume angles fall back to finite values;
  - one shared content helper, `cameraAnglesFor`, derives authored angles;
  - the root README says "volume-framed tracking camera" (T2A, T2B).
- **Task 3.1:** frame sets are a sealed `FrozenActionSet`, because `Object.freeze` does not stop a `Set` changing; a test drives accessor-backed events (T3A-01, T3A-02).
- **Task 4.1:**
  - free-cam diagonals are normalised (found by the stalled-frame test);
  - `P` in lab mode reports the state the session kept (T4A-01);
  - owner decision O-04 after the manual run (T4M-01): the status reads `lab`, and leaving lab mode clears the pick through a new `StageLabPanel.clearSelection`. Design D5, the play-shell delta and task 4.1 were updated, and the task touched three source files.
- **Task 5.1:** the `F3` wording deferred from task 4.1 is replaced in source comments (`RenderFrameBuilder.ts`, `src/interfaces/index.ts`, `StageInspectorDomMirror.ts`), in two test names, and in `DESIGN_NOTES.md` where it described the shipped pause and lab keys (Session, Pause). Two kinds of `F3` reference stay for the owner to revisit, to keep owner wording and heading anchors: the historical "F3 labs" and "F3 inspector" names for the shipped lab, and planned features that name an `F3` lab or inspector (Pacing, Sound Lab, debug-pause audio).
