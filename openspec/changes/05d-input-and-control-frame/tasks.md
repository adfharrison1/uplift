# Tasks

Use the default checkout. Each task is one green Conventional Commit. It touches at most three source or tooling files plus tests and the related section README/AGENTS. Five implementation tasks plus closing evidence make six. The change spans three runtime layers (application, content, interfaces), the cap, and leaves domain unchanged. Tasks run inward-out. Tasks 1.1 and 3.1 add modules whose observable consumer arrives in task 4.1, where G1 closes.

At every checkpoint:

- Run the named tests, `npm run verify` and `npm run defects -- reconcile --check`.
- Run the document-integrity procedure for that task's doc edits, folding its two lenses into the two task reviewer briefs.
- Obtain two independent task reviews. Before dispatch, read `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md` and use the list for the current framework.
- Record dispositions in `finding-inventory.md`.
- Inspect the scoped diff and pause for owner approval before commit.

## 1. Control frame and steer

- [x] 1.1 Control frame, steer and latch. **Commit:** `feat(application): add control frame, steer and latch`
  - **Files:**
    - Add `src/application/input/ControlFrame.ts` (design D1): `PlayAction`, `controlBasis`, `steerFromHeld` with the `left`/`right` turn, and `createSteerLatch` taking `{ stageId, yawDegrees } | null` and the current stage id.
    - Export it from `src/application/index.ts`.
  - **Tests (`tests/unit/application/ControlFrame.test.ts`):**
    - **Basis:** forward at yaw `0` is `(0, -1)` and right is `(1, 0)`; yaw `90` gives forward `(-1, 0)` and right `(0, -1)`.
    - **Steer:** a diagonal has length `1`; opposite keys cancel; left or right alone gives the turn and no steer; three keys; non-move actions are ignored.
    - **Latch:**
      - it holds through a yaw change;
      - it holds through a stage change while keys stay held;
      - it keeps the latch when a second key is added;
      - it clears when every move key is up;
      - it does not latch a yaw for a different stage, and latches the next current-stage yaw;
      - a null or non-finite yaw gives no steer and no latch.
  - **Docs:** update `src/application/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/application/ControlFrame.test.ts`, `npm run verify`.

## 2. Camera and session

- [x] 2.1 Camera placed by yaw, pitch and distance. **Commit:** `feat(application): place the camera by volume yaw, pitch and distance`
  - **Files:**
    - `RenderFrameBuilder.ts` (design D3):
      - a distance spring replaces the position springs;
      - `CAMERA_ZOOM_OUT_FACTOR` and `CAMERA_MIN_DISTANCE_METERS`;
      - a `zoomedOut` input;
      - reduced motion snaps pitch, yaw and distance;
      - modifiers move onto the real pitch, and the look-at shift is removed;
      - finite target and spring guards;
      - `controlYawDegrees` on `CameraRenderState`.
    - `starterHoldStages.ts` and `defaultStageContent.ts`: each volume's `yawDegrees` and `pitchDegrees` derived from its offset with `Math.atan2`.
  - **Tests (`RenderFrameBuilder.test.ts`, plus content tests):**
    - placement at yaw `0`, pitch `-30` and length `10`;
    - yaw `90`;
    - offset direction ignored;
    - Emergency and zenith burn on the real pitch, still looking at the target;
    - zoom distance once settled;
    - reduced-motion cut of the zoom and of a volume yaw change;
    - eased zoom without reduced motion;
    - control yaw during a blend;
    - a zero-length and a non-finite offset stay finite on that frame and the next;
    - every starter-hold and charnel volume lands on `focus + offset` within `0.001`.
    - Update the existing assertions that expected `focus + offset` from unrelated angles, or a look-at tilt. Check `StageInspectorDomMirror.test.ts` and the NDC projection and inspector-card tests.
  - **Docs:**
    - update `src/application/README.md` and `AGENTS.md`;
    - update `src/content/README.md` and `AGENTS.md`: volumes derive yaw and pitch from the offset, and only its length places the camera.
  - **Verify:** `npx vitest run tests/unit/application tests/unit/content tests/unit/interfaces/StageInspectorDomMirror.test.ts tests/unit/interfaces/ChiaroscuroStageRenderer.test.ts`, `npm run verify`.

- [x] 2.2 Zoom flag and camera focus override. **Commit:** `feat(application): add session zoom-out and camera focus override`
  - **Files:**
    - `PlaySession.ts` (design D4): `toggleZoomOut` and `isZoomedOut`, and `setCameraFocusOverride`, passed through `frame()`. The override is cleared on a resident-stage change.
  - **Tests (`PlaySessionControls.test.ts` and `PlaySessionStage.test.ts`):**
    - the zoom toggles;
    - the zoom survives pause, lab mode and a room change, and paused frames use it;
    - the override frames a point;
    - clearing it returns to the focus entity;
    - a room change clears it.
  - **Docs:** update `src/application/README.md` and `AGENTS.md`.
  - **Verify:** `npx vitest run tests/unit/application`, `npm run verify`.

## 3. Input state

- [x] 3.1 Input state, frame and wiring. **Commit:** `feat(interfaces): read keys by code into an input frame`
  - **Files:**
    - Add `src/interfaces/composition/inputState.ts` (design D2): `DEFAULT_ACTION_TABLE`, `createInputState` with `keyDown`, `keyUp`, `releaseAll` and `fold`, and `bindInputEvents` with an unbind function.
  - **Tests (`tests/unit/interfaces/InputState.test.ts`), for every player-input key scenario:**
    - **Mapping and holding:**
      - codes map by position;
      - a key is held until its `keyup`;
      - each down is one press;
      - repeats neither press nor revive;
      - a duplicate down is not a second press;
      - a down and up within one frame still counts;
      - unmapped codes are ignored;
      - two codes for one action;
      - frames are frozen values, and the table is frozen.
    - **Left alone:**
      - Ctrl, Meta and Alt chords are not actions and return `false`;
      - Meta releases all held keys;
      - composition is ignored;
      - editable targets are ignored and return `false`;
      - a mapped code on a button target returns `true`.
    - **Releases:**
      - `releaseAll` clears held keys and pending presses;
      - a `keyup` in an editable target still releases;
      - a late `keyup` after release does not stick.
    - **`bindInputEvents` with fake targets:**
      - `preventDefault` is called only on `true`;
      - `blur`, `pagehide`, hidden `visibilitychange` and editable `focusin` each release;
      - unbind removes every listener.
  - **Docs:** update `src/interfaces/README.md` and `AGENTS.md` (the input rules and the dev-HUD `Space` trade-off).
  - **Verify:** `npx vitest run tests/unit/interfaces/InputState.test.ts`, `npm run verify`.

## 4. Page wiring

- [x] 4.1 Play controls from the input frame. **Commit:** `feat(interfaces): drive play controls from the input frame`
  - **Files:**
    - `playInput.ts` (design D5):
      - replace `keyDown` with `applyInputFrame`;
      - free-cam at `FREE_CAM_SPEED_METERS_PER_SECOND` along the control basis, with `dt` capped at `0.25`;
      - the zoom toggle and the Space counter;
      - the latch stepped every frame, with output gated on `canDraw`, not paused and not in lab mode;
      - `formatInputReadout` and `createInputReadoutLine`;
      - the status reads `lab` in lab mode, and `onLabModeChange` reports each toggle (owner decision during the task).
    - `stageLabPanel.ts`: `clearSelection`, which drops the pick and its mirror highlight.
    - `browserMain.ts`:
      - call `bindInputEvents`;
      - fold at frame start;
      - call `applyInputFrame` with the previous render frame's stage and control yaw, `residency.stageId()`, `residency.canDraw()` and `dtSeconds`, before `stepCampaignFrame`;
      - write the input readout line.
  - **Tests (`PlayInput.test.ts`, replacing the `keyDown` cases):**
    - **Keys:**
      - a held `P` toggles pause once, and `F3` no longer pauses;
      - backtick toggles lab mode;
      - `Z` toggles the session zoom, including while paused;
      - Space presses are counted once each.
    - **Free-cam:**
      - one second of a held arrow moves `3` m along `-X` at yaw `0`, and entity positions are unchanged;
      - at yaw `90` it moves along that basis;
      - a `2` s frame moves at most `0.75` m;
      - it is ignored outside lab mode.
    - **Steer:**
      - it is empty while `canDraw` is false and becomes the latched forward when `canDraw` turns true;
      - a release and re-press during a hold re-latches to the new stage's yaw;
      - it is empty while paused or in lab mode;
      - the status reads `lab` in lab mode and `paused` after leaving it, leaving lab mode clears the pick, and `P` then unpauses;
      - a first press on a swap frame does not latch the previous stage's yaw;
      - no action ever sets or clears the focus override.
    - **Readout:**
      - it shows forward at yaw `0` as `steer 0.00, -1.00` and `yaw 0`;
      - it shows no steer when no keys are held, and a Space count of `2`;
      - the line is written only when the text changes and is not a live region.
  - **Manual evidence (reference Mac), recorded in `measurements.md` in this change:**
    - **At load:** the yard and chambers pictures are unchanged.
    - **Zoom:** `Z` shows the further-out view, and `Z` again returns. Record whether the body stays legible and whether walls or fog intrude, in each proving room.
    - **Steer and focus:**
      - holding `W` shows the forward steer;
      - switching tab or window while holding it clears the steer;
      - holding `W` and pressing Cmd clears the steer, and Cmd+Z does not toggle the zoom;
      - holding `W` through a room change keeps the steer's direction until release.
    - **HUD keyboard:** with a dev-HUD button focused, `Space` and `W` neither click it nor scroll, while `Enter` still activates it.
    - **Controls:** `P` pauses and unpauses, `F3` does nothing, and backtick and held free-cam arrows still work.
  - **Docs:** update `src/interfaces/README.md` and `AGENTS.md` (frame order, the input readout, the `P` pause key, free-cam speed and basis, lab offset edits change only distance).
  - **Verify:** `npx vitest run tests/unit/interfaces`, `npm run verify`, manual checks above.

## 5. Closing evidence

- [ ] 5.1 Closing evidence. **Commit:** `chore(input): close input and control frame evidence`
  - **Scope:**
    - Complete the G1–G6 scenario matrix: every spec scenario mapped to a named test or manual evidence, with its result.
    - Resolve the owned ledger defects with the checked commands:
      - S5-06 and S5-09 verified with evidence and an independent review;
      - S5-11 verified for the latch, zoom and seam, with a successor finding for the capture stack owned by `07-camera-directive-stack`.
    - Update `DESIGN_NOTES.md`:
      - "Input and walk": the input state, control frame, latch and zoom are shipped, and body movement stays planned;
      - Session and Proximity use and menus → Pause: record the owner decision (2026-12-01) that `P` is the pause key now and pauses at any time, even with menus open, while `Escape` still opens the pause menu only on an empty menu stack, keeping the earlier owner wording;
      - the camera and zoom disposition rows.
    - Update `openspec/roadmap.yaml`:
      - this row's `specs_modified` adds `player-input` and `encoded-visual-framework-and-render-frame`;
      - the `05d-locomotion-footprint` note: it dispatches the `applyInputFrame` result;
      - the `07-camera-directive-stack` scope names `setCameraFocusOverride`;
      - the `05e-modal-stack-use-and-menu` note: the input suppression mask.
    - Finalize `finding-inventory.md` and record unplanned fixes.
    - Obtain the six delivery reviews and write `final-reviews.yaml`.
  - **Verify:** `openspec validate 05d-input-and-control-frame --strict`, `npm run verify`, `npm run defects -- reconcile --check` with no open defect owned by this change, delivery review record, clean scoped diff.

## Workflow follow-up

- Present the completed artifacts for owner approval before apply.
- After delivery, obtain separate owner archive approval and run `npm run change:archive -- 05d-input-and-control-frame`.
