# Ledger defect verification review (task 5.1)

These are ledger defects S5-06 (minor), S5-09 (major) and S5-11 (major), from the 2026-11-08 root-and-branch review. All three are owned by `05d-input-and-control-frame`.

- **Fix commits:**
  - `e55c01f`: control frame, steer and latch;
  - `ad7467e`: camera placed by volume yaw, pitch and distance;
  - `1bd5934`: session zoom-out and `setCameraFocusOverride`;
  - `c5c68e4`: code-keyed input state;
  - `bd47ab8`: play controls from the input frame, and page wiring.
- **Reviewer:** `claude-sonnet-defect-verification`, Claude Code on `sonnet` (Claude list step 1, first run). Independent and read-only.
- **Brief:** for each defect, state what the fix does and whether the claim still holds. List every part of the recommendation that was not done, and say whether it matters for the claim. For S5-11, verify the latch, the zoom and the seam only, and confirm the capture and return stack is absent.
- **Test run:** `npx vitest run` over these seven files: `ControlFrame.test.ts`, `RenderFrameBuilder.test.ts`, `PlaySessionControls.test.ts`, `PlaySessionStage.test.ts`, `StarterHoldStage.test.ts`, `InputState.test.ts` and `PlayInput.test.ts`. 7 files passed, 133 of 133 tests passed.
- **Manual evidence:** run 1 in `measurements.md` (owner, reference Mac, 2026-12-01), including its re-check.

## S5-06 — camera volume pitch and yaw were dead fields

- **Fix:** `RenderFrameBuilder` takes the target pitch and yaw from the active volume and the distance from the offset length (floored at `0.5` m, `× 1.6` when zoomed out). It places the camera at `distance × (cos p · sin y, −sin p, cos p · cos y)` from the look-at, and clamps pitch to `±89°`. The renderer applies the resulting position and look-at (`ChiaroscuroStageRenderer.ts`, `applyRenderFrameToScene`), so the sprung fields now reach the view. Authored angles are derived from each offset, so the pictures are unchanged.
- **Claim:** no longer holds. Nothing in the recommendation is outstanding. The offset's direction is ignored by design, and only its length is read.
- **Verdict:** verified.

## S5-09 — stateless `event.key` input and an unmanaged focus seam

- **Fix:** `inputState.ts` reads keys by `event.code` through a data action table (`DEFAULT_ACTION_TABLE`). A held-code set folds once per animation frame into frozen `held` and `pressed` sets. `keyUp` always releases.
  - **Releases:** window `blur`, `pagehide`, a hidden page, an editable `focusin` and Meta each release every key and drop pending presses.
  - **Left alone:** Ctrl, Alt, IME composition and editable targets.
  - **`preventDefault`:** called on bound keys only.
  - **Consumer:** `playInput.applyInputFrame` runs once per frame from `browserMain`.
- **Claim:** no longer holds. The input now has `keyup`, a held set, blur and visibility resets, `event.code` and an action layer.
- **Not done, and not needed for the claim:**
  - Dev-HUD buttons are not blurred on click and the canvas is not the default focus. `preventDefault` on bound keys stops `Space` and `W` clicking a focused button, and `Enter` still works; the owner confirmed both in run 1.
  - The table is fixed at startup; there is no runtime rebinding UI.
  - There are no "consumed" flags: `pressed` is edge-triggered and cleared on fold. Menu consumption belongs to the input suppression mask planned for `05e-modal-stack-use-and-menu`.
- **Note:** the steer is computed and shown in the dev readout, but no body consumes it yet. That is by design: `05d-locomotion-footprint` dispatches it (owner decision O-01).
- **Verdict:** verified. The unimplemented parts of the recommendation are outside the defect's claim.

## S5-11 — camera capture, zoom and the control-frame latch

- **Latch:** `createSteerLatch` latches the current stage's control yaw when the first move key goes down, and keeps it until every move key is up, across blends and room changes. It uses `controlYawDegrees`, the target volume yaw, which does not drift during a blend. Mid-walk remapping is fixed.
- **Zoom:** a single session flag (`toggleZoomOut`, `isZoomedOut`) survives room changes, pause and lab mode. `RenderFrameBuilder` applies it as `× 1.6` distance, and `Z` toggles it. The owner checked it in both rooms.
- **Seam:** `PlaySession.setCameraFocusOverride` passes a stage-local point as `focusPositionOverride`. `null` returns the camera to the player, and a resident-stage change clears it. It has no runtime caller yet; it is a seam only.
- **Absent:** there is no capture or return directive stack in `PlaySession` or `RenderFrameBuilder`.
- **Verdict:** verified for the latch, the zoom and the seam. The capture and return directive stack remains and is split into successor S5-11-capture, owned by `07-camera-directive-stack`.
