# Design

## Context

- **Input today.** `browserMain.ts` registers one `keydown` listener and calls `playInput.keyDown(event.key, event.repeat)`.
  - That handler toggles pause on `F3` and lab mode on backtick (normalising `Backquote`).
  - In lab mode it steps `freeCamOffset` by `0.5` m per arrow `keydown`, repeats included, along world X and Z.
  - There is no `keyup`, `blur` or visibility handling, no modifier or composition guard, and no guard for keys typed into a field.
  - Dev-HUD buttons keep focus after a click, so the browser's own Space activation re-clicks them.
- **Camera today.** `RenderFrameBuilder.buildFrame` selects the active `CameraVolumeBlueprint` (`selectActiveCameraVolume`). It then springs a position toward `focus + volume.offset` and a look-at toward the focus.
  - It also springs `pitchDegrees` and `yawDegrees` and reports them, but nothing places the camera with them; the renderer only reads `position` and `lookAt`.
  - Emergency and burn modifiers shift the look-at point vertically (`pitchTiltDeltaY`).
  - Reduced motion only zeroes those modifiers.
- **Authored volumes.** None of these agree with the offset today:
  - **Starter-hold stages:** one volume each, `offset [0, 6, 8]`, pitch unset (schema default `-28`), yaw unset (`0`).
  - **Charnel default stage:** `vol_charnel_main` has `offset [0, 8.5, 10.5]` with pitch `-32` and yaw `0`. `vol_charnel_alcove` has `offset [-2, 4.8, 5.8]` with pitch `-24` and yaw `-18`.
  - **Test fixtures:** they author other combinations, for example yaw `±170`.
  - **Lab inspector:** it edits `offset`, `pitchDegrees` and `yawDegrees` independently (`StageInspectorDomMirror.ts`).
- **Seams that exist.**
  - `BuildRenderFrameInput.focusPositionOverride` replaces the framed point; `PlaySession` never sets it.
  - `PlaySession.frame` returns `renderFrame: null` when no stage is resident.
  - The archived residency module exposes `canDraw()`.
  - `computeFrameDeltaSeconds` floors the wall-clock delta at `0` but does not cap it.

## Goals / Non-Goals

**Goals:**

- Held-key input that survives focus loss, Cmd chords, repeats, composition and text fields, and is described by a data table.
- A pure control frame and steer that `05d-locomotion-footprint` can dispatch without re-deriving anything, and a visible consumer for it now.
- Volume yaw and pitch that really place the camera, without changing any authored picture.
- One zoom-out and a return-to-player seam.

**Non-Goals:** see the proposal. In particular, no body moves in this change, the camera volume schema keeps its shape, and menus and their input suppression are later work.

## Decisions

### D1. The action vocabulary and control-frame math live in application

`src/application/input/ControlFrame.ts` is pure TypeScript with no DOM. It exports:

- **`PlayAction`:** `'forward' | 'back' | 'left' | 'right' | 'use' | 'zoom' | 'pause' | 'lab' | 'free_cam_left' | 'free_cam_right' | 'free_cam_forward' | 'free_cam_back'`.
- **`controlBasis(yawDegrees)`:** unit ground-plane vectors `forward = (-sin θ, -cos θ)` and `right = (cos θ, -sin θ)` in stage `(x, z)`.
  - At yaw `0`, forward is `-Z`, into the picture, and right is `+X`.
  - At yaw `90`, the camera sits on `+X` (D3), forward is `-X` and right is `-Z`, which is still screen right.
  - The same basis serves steer and free-cam.
- **`steerFromHeld(held, basis)`:** sums `forward`, `-forward`, `right` and `-right` for the held move actions and normalises.
  - A zero sum gives no steer.
  - With no forward or back held and exactly one of left or right, it returns no steer and `turn: 'left' | 'right'`. That matches the owner rule that A and D alone turn in place.
  - Naming the side, rather than a sign, leaves the body's yaw convention to the locomotion change.
- **`createSteerLatch()`:** a small state object with `step(held, control)`, where `control` is `{ stageId, yawDegrees } | null`.
  - It latches `control.yawDegrees` when a move action is held, nothing is latched, `control` is not null, its yaw is finite, and its `stageId` equals the `currentStageId` passed with it. A stale yaw from the previous stage, or a missing one, leaves the latch empty for that step.
  - While any move action stays held, it keeps the latched yaw, across volume and room changes. Fixed-camera games keep the held direction through a camera cut, so walking through a door does not walk you back.
  - When no move action is held, it clears.
  - It returns `{ steer, turn, latchedYawDegrees }`, with `steer` either `null` or a unit `[x, z]` pair.

Application owns this module because the next change dispatches the steer from `PlaySession` into the domain, and the vocabulary must not depend on the DOM. Content ids never appear here.

*Alternatives.* Putting the math in `interfaces/composition` would force the locomotion change to move it inward later. Deriving W from the camera's spring yaw rather than the volume's target yaw would make W drift during a blend; D3 exposes the target yaw instead. Clearing the latch on a room change would make a held W reverse at every doorway whose rooms face differently.

### D2. The input state is an interfaces module with a code table and testable wiring

`src/interfaces/composition/inputState.ts` exports:

- **`DEFAULT_ACTION_TABLE`:** a frozen `Record<string, PlayAction>` keyed by `KeyboardEvent.code`. It covers `KeyW`, `KeyA`, `KeyS`, `KeyD`, `Space`, `KeyZ`, `KeyP`, `Backquote`, `ArrowLeft`, `ArrowRight`, `ArrowUp` and `ArrowDown`.
- **`createInputState(table = DEFAULT_ACTION_TABLE)`**, with these methods:
  - **`keyDown(event)`** takes a plain object `{ code, repeat, ctrlKey, metaKey, altKey, isComposing, target }`. It returns whether the page should prevent the default.
  - **`keyUp(event)`** releases the code wherever the focus is, and returns whether to prevent the default (by the same rule, ignoring `repeat`).
  - **`releaseAll()`** clears held codes and pending presses.
  - **`fold()`** returns a new frozen `InputFrame { held, pressed }` of frozen sets and clears pending presses. Frames are values: a kept frame never changes. Allocating two small sets per frame is negligible.
- **`bindInputEvents(state, { window, document })`** registers the listeners on event-target-shaped objects and calls `preventDefault()` when `keyDown` or `keyUp` returns `true`:
  - `keydown` and `keyup`;
  - `blur` and `pagehide`, which call `releaseAll`;
  - `visibilitychange` while hidden, which calls `releaseAll`;
  - `focusin` on an editable target, which calls `releaseAll`.

  It returns an unbind function. Tests drive it with fake targets, so the page wiring is covered headlessly.

`keyDown` rules, in order:

1. If `isComposing` is set, ignore the event and return `false`.
2. If `metaKey` is set, call `releaseAll()`, ignore the event and return `false`. On macOS a non-modifier key's `keyup` is withheld while Cmd is down, so this prevents a stuck key. If only `ctrlKey` or `altKey` is set, ignore the event and return `false`. Browser and OS shortcuts (Cmd+Z, Cmd+S, Cmd+W, Ctrl+Space, VoiceOver chords) are therefore never prevented or treated as actions.
3. If the target is editable, ignore the event and return `false`. Editable means a `tagName` of `INPUT`, `TEXTAREA` or `SELECT`, or `isContentEditable` true, duck-typed.
4. If the code is unmapped, return `false`.
5. If `repeat` is set, return `true` and change nothing. A repeat never presses and never revives a released code.
6. If the code is already held, return `true` and change nothing. A duplicate down is not a second press.
7. Otherwise, mark the code held, add its action to the pending presses, and return `true`.

Held state is tracked per code, and an action is held while any of its codes is held. That is what lets a later remap bind two keys to one action. A down and up within one frame keeps the pending press.

**Dev-HUD trade-off.** Preventing the default for mapped keys on non-editable targets stops Space activating a focused dev-HUD button and stops Space and the arrows scrolling. `Enter` and `Tab` are unmapped, so HUD buttons stay keyboard operable through `Enter`, which keeps WCAG 2.1.1. This is recorded in the interfaces AGENTS.

**Menus later.** Menus will need to consume presses and suppress a held key until it is released. The input state gains that when the first menu lands (`05e-modal-stack-use-and-menu`), as a suppression mask on the input state, not a change to the frame shape.

### D3. The camera is placed by yaw, pitch and distance

In `buildFrame`, the springs become look-at `(x, y, z)`, `pitch`, `yaw`, `distance` and `fov`. The position springs are removed.

Each frame:

- **Distance target:** `|volume.offset|` when that is finite and at least `CAMERA_MIN_DISTANCE_METERS = 0.5`, otherwise the minimum. When zoomed out it is multiplied by `CAMERA_ZOOM_OUT_FACTOR = 1.6`. Both are exported application constants, and the factor is playtest-tunable.
- **Pitch target:** `volume.pitchDegrees + pitchOffsetDegrees` (Emergency `-2.0`, burn `-1.5`). The look-at shift `pitchTiltDeltaY` is removed, because the real pitch now moves the camera.
- **Reduced motion:** the modifiers are still zeroed, and the pitch, yaw and distance springs take their targets at once. Volume changes and the zoom therefore cut instead of swinging. Without reduced motion, all ease.
- **Position:** `lookAt + distance × (cos p · sin y, -sin p, cos p · cos y)` from the smoothed values.
- **Spring guard:** a spring whose value is not finite is reset to its target before use, so one bad frame cannot poison later frames.
- **`controlYawDegrees`:** a new field on `CameraRenderState`, set to the active volume's target `yawDegrees` normalised to `(-180, 180]`. A blend never drifts W.
- **Free-cam:** `freeCamOffset` is still added to both position and look-at.

**Authored pictures are preserved.** Each authored volume's yaw and pitch are set from its own offset, so the settled camera lands on `focus + offset` exactly as today:

```
yaw   = atan2(x, z) in degrees
pitch = -atan2(y, hypot(x, z)) in degrees
```

- The starter-hold volume becomes yaw `0` and pitch `≈ -36.87`.
- `vol_charnel_main` becomes yaw `0` and pitch `≈ -38.99`.
- `vol_charnel_alcove` becomes yaw `≈ -19.03` and pitch `≈ -38.04`.

Content computes these from the offset with an inline `Math.atan2`, so there are no magic numbers and the two stay in sync when an offset is edited in source. Test fixtures that assert camera positions are updated to the new rule.

**Lab edits.** Editing a volume's `offset` in the stage lab changes only the distance; yaw and pitch now steer the view. The interfaces README and AGENTS say so.

*Alternatives.*

- Keeping `offset` as the position and using yaw only for the control frame would leave pitch dead (S5-06) and let the two disagree.
- Interpreting `offset` as a vector in the yaw frame would keep the schema's meaning ambiguous.
- A schema refinement forcing agreement would reject saved lab JSON.

Reading only the offset's length makes yaw, pitch and distance three independent knobs.

### D4. `PlaySession` owns the zoom flag and the focus override

- `toggleZoomOut()` and `isZoomedOut()` hold the zoom flag. It is session state, so it survives room changes, pause and lab mode. `frame()` passes `zoomedOut` to `buildFrame`.
- `setCameraFocusOverride(point | null)` stores a stage-local point and passes it as `focusPositionOverride`. `null` clears it. A resident-stage change also clears it, so a capture never frames a stale point in another room.
- Input never calls `setCameraFocusOverride`. It is the return-to-player seam. `07-camera-directive-stack` will wrap it in a directive object that carries its own framing and return blend, not reuse a bare point.

### D5. Play input consumes the input frame; the page wires it

`playInput.ts` replaces `keyDown` with `applyInputFrame(frame, context)`. The context is `{ control: { stageId, yawDegrees } | null, currentStageId, canDraw, dtSeconds }`. The function does the following:

- `pressed.has('pause')` toggles pause, and `pressed.has('lab')` toggles lab mode. By owner decision during task 4.1, the play status reads `lab` while lab mode is on, `paused` while only the freeze bit is held, including after leaving lab mode until `P` is pressed, and `ready` otherwise. Leaving lab mode also clears the lab's pick and its highlight through `onLabModeChange`, so the picture shows that lab mode has ended. By owner decision the pause key is `KeyP`; `F3` no longer pauses. When the pause menu lands, `P` opens it at any time, even with other menus open, and `Escape` opens it only on an empty menu stack.
- While lab mode is on, the held `free_cam_*` actions move `freeCamOffset` by `FREE_CAM_SPEED_METERS_PER_SECOND = 3` × `min(dtSeconds, 0.25)`. The movement follows `controlBasis` of the current control yaw, or of yaw `0` when there is none.
- `pressed.has('zoom')` calls `session.toggleZoomOut()`, whether or not the game is paused.
- `pressed.has('use')` increments a Space counter.
- The latch steps every frame. The reported steer and turn are empty unless `canDraw` is true and the session is neither paused nor in lab mode, so a release and re-press during a warm-up re-latches correctly.
- It returns `{ steer, turn, latchedYawDegrees }` for `05d-locomotion-footprint` and keeps it for the readout.

`formatInputReadout` renders:

- the steer, as `steer x, z` to two decimals, or `steer none`;
- `yaw N` or `yaw none`;
- `turn left|right|none`;
- `zoom out|normal`;
- `use N`.

`createInputReadoutLine(panel)` makes a `p[data-dev-readout="input"]`, which is not a live region, and returns a setter that writes only when the text changes.

`browserMain.ts` does the following:

- calls `bindInputEvents` once;
- at the start of each animation frame, folds the input state;
- calls `applyInputFrame` with:
  - the previous render frame's `{ stageId, controlYawDegrees }`, or `null`;
  - `residency.stageId()` as the current stage;
  - `residency.canDraw()`;
  - the frame's `dtSeconds`;
- runs `stepCampaignFrame`;
- updates the readout.

Input changes made this frame (pause, zoom) therefore affect this frame's tick and render. The existing `visibilitychange` listener for the frame readout stays separate, and the input state registers its own.

### D6. Layer placement and G1–G4

| Module | Layer | Entry point → consumer → observable result |
| --- | --- | --- |
| `ControlFrame.ts` | application | `applyInputFrame` → steer latch → dev input readout text (later, the locomotion dispatch) |
| `inputState.ts` | interfaces/composition | window and document events via `bindInputEvents` → `fold()` → `applyInputFrame` → pause, lab, free-cam, zoom and readout |
| `RenderFrameBuilder` camera | application | `PlaySession.frame` → `buildFrame` → `applyRenderFrameToScene` camera transform → drawn view |
| `PlaySession` zoom and override | application | `applyInputFrame` (zoom) or a test (override) → `buildFrame` → camera distance and look-at |
| Content volume angles | content | launch → active volume → camera position equal to today's |

Tasks 1.1 and 3.1 add modules whose observable consumer arrives in task 4.1; G1 closes there.

**G2 trust boundary.** Keyboard events are local user input. Unmapped codes, modifier chords, composition and editable targets are excluded. Nothing from an event reaches the domain in this change. There is no new HTTP route or persistence.

**G3 hot path.** Per frame:

- one `fold()` (two small frozen sets);
- one latch step (a few multiplies and one `Math.hypot`);
- one readout format, written only on change.

The camera replaces three position springs with one distance spring plus one trig evaluation. No per-frame allocation is added to `applyRenderFrameToScene`.

**G4 failure containment.**

- **Lost key-ups:** covered by `blur`, `pagehide`, visibility, editable `focusin` and Meta.
- **Exceptions:** a throw in `applyInputFrame` lands in the existing recoverable frame-error path, and the next frame re-folds.
- **Bad camera values:** degenerate offsets fall back to the minimum distance, and non-finite spring state resets.
- **Large deltas:** free-cam `dt` is capped.

**Verification.** Vitest drives the input state and its wiring with plain objects, and the camera with `buildFrame`, with no DOM or WebGL. Manual evidence on the reference Mac covers the authored pictures, the zoom view and legibility, focus and Cmd chords, and HUD keyboard behaviour (task 4.1).

### D7. Docs placement

- **Application README and AGENTS:** the control-frame module, the camera placement rule and its constants, the zoom and override API.
- **Interfaces README and AGENTS:** the input state, its rules and wiring, the dev-HUD trade-off, the frame order, the input readout, free-cam speed and basis, and the fact that lab offset edits change only distance.
- **Content README and AGENTS:** volumes derive yaw and pitch from their offset; only the offset's length places the camera.
- **`DESIGN_NOTES.md`:**
  - The "Input and walk" bullets gain shipped markers for the input state, control frame, latch and zoom. Body movement stays planned.
  - The two camera and zoom disposition rows are updated.
- **Roadmap:**
  - This row's `specs_modified` gains `player-input` and `encoded-visual-framework-and-render-frame`.
  - The `05d-locomotion-footprint` note records that it dispatches the `applyInputFrame` result.
  - The `07-camera-directive-stack` scope names `setCameraFocusOverride` as the seam.
  - The `05e-modal-stack-use-and-menu` row notes the input suppression mask.

## Risks / Trade-offs

- **Content camera edits.** The charnel volumes' authored pitch values are replaced by angles derived from their offsets. The picture is unchanged and the numbers now mean something.
- **Free-cam feel.** Moving at `3` m/s while held, in the camera's directions, replaces one `0.5` m world-axis step per OS repeat. It no longer depends on OS repeat settings.
- **Space on HUD buttons.** Keyboard users activate dev-HUD buttons with `Enter`, not `Space`. This is a dev surface, and the trade-off is recorded.
- **Layouts and labels.** Codes give QWERTY positions on every layout, so an AZERTY player uses the keys in the WASD positions. That is intended. Key labels for a future help screen should come from `navigator.keyboard.getLayoutMap()` where it exists (Chromium) and fall back to position names elsewhere. Remapping belongs to `05e-settings-model`.
- **Zoom amount.** At `1.6×` the proving camera sits about `16` m out, beyond the `12` by `10` m room's walls and further into fog. Task 4.1's manual evidence checks legibility, and the factor stays tunable.
- **Readout lag.** The control yaw is the previous frame's, one frame behind, and a stale-stage yaw is never latched. That is acceptable for a dev aid, and the locomotion change dispatches from the same values.
- **No body movement yet.** The steer has only a readout consumer until `05d-locomotion-footprint`. That is the owner's chosen split.

## Migration Plan

No stored data changes, and the volume schema is unchanged.

- `keyDown` on `PlayInputController` is removed. Its only callers are `browserMain.ts` and `PlayInput.test.ts`, both updated in task 4.1.
- Saved lab stage JSON keeps loading. Its camera now honours its own yaw and pitch.

## Open Questions

None. The owner settled the WASD split and the zoom key and mode before drafting. The audit-driven choices are recorded in `proposal-reviews.md`:
- the latch persists across room changes;
- reduced motion cuts camera angle changes;
- authored angles are derived from offsets.
