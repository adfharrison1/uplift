# Proposal

## Why

Direct floor locomotion (`05d-locomotion-footprint`) needs three things this change provides:

- **Held keys it can trust.** Input today is a stateless `keydown` handler on `event.key`: there is no `keyup`, no reset when the window loses focus, and nothing stops Space from re-clicking a focused dev-HUD button (S5-09).
- **A camera whose fields mean what they say.** The camera volume's `pitchDegrees` and `yawDegrees` are smoothed by springs but never reach the view: the camera sits at `focus + offset` and looks at the focus (S5-06). "W is into the picture" needs that yaw.
- **A stable meaning for W.** Nothing holds the walking direction steady when the camera blends to another volume mid-walk, there is no zoom-out, and the camera has no hand-back point for later world-event captures (S5-11).

`DESIGN_NOTES.md` (Direct floor locomotion → Input and walk) assigns these to this change, and the roadmap orders it directly after the archived `pre-05d-renderer-shape` and before `05d-locomotion-footprint`. By owner decision, this change turns WASD into a latched steer direction and shows it in the dev HUD; `05d-locomotion-footprint` feeds that same steer to the body. The single zoom-out is a toggle on `Z` (owner decision).

## What Changes

- **Input state and input frame (new).** A page-level input state records keys by `event.code` on `keydown` and `keyup`.
  - It ignores auto-repeat for presses, modifier chords (Ctrl, Cmd, Alt), IME composition and keys typed into an editable element. Browser and OS shortcuts are never blocked.
  - It releases everything on window `blur`, page hide, focus moving into a text field, and Cmd going down (macOS withholds key-ups while Cmd is held).
  - Each animation frame folds it into one input frame: the actions held and the actions pressed since the last frame.
  - A data table maps codes to actions: `KeyW`/`KeyA`/`KeyS`/`KeyD` move, `Space` use, `KeyZ` zoom, `KeyP` pause, `Backquote` lab, and the arrow keys free-cam.
  - `Space` and the move keys no longer activate a focused dev-HUD button; `Enter` still does.
- **Control frame and steer (new).** A pure application module turns a yaw into a ground-plane basis (W into the picture, D to the right) and the held move actions into a steer: the normalised sum of held directions, so diagonals keep full speed, or a turn-in-place sign when only `A` or `D` is held. The basis is latched when a move key goes down and kept until every move key is up, so a volume or room change mid-walk does not turn the held direction. A yaw from a stage that is no longer resident is never latched. Steer is reported only while the resident stage can draw (`canDraw()`) and the game is neither paused nor in lab mode.
- **Dev input readout (new, dev HUD only).** A text line in the stage panel shows the current steer, the latched yaw, the turn sign, the zoom state and a count of Space presses. It is the consumer of the steer until `05d-locomotion-footprint` moves the body with it.
- **Camera placed by yaw, pitch and distance (modified).** The camera sits at the focus plus the direction given by the volume's yaw and pitch, at a distance equal to the length of the volume's `offset`, and looks at the focus. Emergency and burn pitch modifiers tilt that pitch. Reduced motion cuts yaw, pitch and distance changes instead of swinging. Every authored volume (proving and charnel) derives its yaw and pitch from its own offset, so no picture changes. Each render frame exposes the active volume's target yaw for the control frame.
- **Single zoom-out (new).** `Z` toggles one further-out view: the distance grows by a fixed factor while yaw and pitch stay the same. The change eases with the camera springs, and cuts at once under reduced motion.
- **Return-to-player seam (new).** `PlaySession` can set a stage-local camera focus override and clear it; clearing it, or a room change, returns the view to the focus entity. Nothing in this change sets it; `07-camera-directive-stack` builds the capture stack on it.
- **Existing keys move onto the input frame (modified).** Pause moves from `F3` to `P` (owner decision; when the pause menu lands, `P` opens it at any time and `Escape` only on an empty menu stack). Pause, backtick and free-cam are read from the input frame. Free-cam moves while an arrow key is held, at a fixed speed in the camera's own directions, instead of one world-axis step per repeated `keydown`.

## Capabilities

### New Capabilities

- `player-input`: the input state and input frame (code-based action table, repeat, editable-target, blur and visibility rules), the control-frame basis, the steer and turn derived from held move actions, and the latch.

### Modified Capabilities

- `play-shell`: play input reads the input frame (pause, lab, free-cam, zoom, Space); steer is gated on `canDraw()`; a dev input readout; the zoom state and the camera focus override on `PlaySession`.
- `encoded-visual-framework-and-render-frame`: the tracking camera is placed by the volume's yaw, pitch and distance, honours the zoom-out factor, exposes the control yaw, and applies modifiers to the real pitch.

## Impact

- **Layers:** application (control-frame module, `RenderFrameBuilder` camera, `PlaySession` zoom and focus override), interfaces (input state, play input, page wiring), content (authored camera angles). Domain is unchanged. That is three runtime layers, the cap.
- **Code:** a new `src/application/input/` module; `src/application/rendering/RenderFrameBuilder.ts`; `src/application/shell/PlaySession.ts`; `src/content/scene/starterHoldStages.ts` and `defaultStageContent.ts`; a new `src/interfaces/composition/inputState.ts`; `playInput.ts` and `browserMain.ts`; their tests.
- **Ledger defects owned:** S5-06 (fixed by the camera placement), S5-09 (fixed by the input state and frame), S5-11 (the latch, zoom and seam here; the capture stack is split to `07-camera-directive-stack` at delivery).
- **Dependencies:** depends on archived `pre-05d-renderer-shape` (`canDraw()`). No new package; read versions from `package.json` and the Node pin from `.nvmrc`.
- **Downstream:** `05d-locomotion-footprint` dispatches the steer and turn to a direct-mode body and owns its movement, facing and collision. `07-camera-directive-stack` builds capture and return on the focus override. Settings (`05e-settings-model`) may later make the zoom or the move keys configurable; the action table is data so remapping needs no new mechanism.
- **Offline:** runtime and tests use no external API keys or cloud inference. Tests run headless, without WebGL or a DOM: the input state takes plain event-shaped objects and the camera math is pure.
- **Docs:** README and AGENTS for application, interfaces and content; `DESIGN_NOTES.md` status for Direct floor locomotion → Input and walk and the zoom disposition rows; roadmap notes for the two downstream changes.

## Non-goals

- Moving the body: `set_direct_steer`, `locomotionMode`, the direct branch of `stepKinematics`, facing, collision, footprints and portal hop (`05d-locomotion-footprint`).
- Space-to-use, menus, Escape and the pause menu (Proximity use and menus).
- The capture and return directive stack, captures from world events and their rules (`07-camera-directive-stack`).
- Key remapping UI, gamepads, touch, or a hold-to-zoom option (Settings, later).
- Menu input consumption and suppressing a held key until release (`05e-modal-stack-use-and-menu`).
- Changing the camera volume schema; `offset` keeps its shape and only its length is read.
