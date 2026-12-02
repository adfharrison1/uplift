# player-input Specification

## Purpose

TBD - created by archiving change 05d-input-and-control-frame. Update Purpose after archive.

## Requirements

### Requirement: Keys are read by physical code into one input frame per animation frame

The page SHALL record key state by physical key code, not by the character a layout produces. Each animation frame SHALL fold that state into one input frame holding the actions currently held and the actions pressed since the previous frame. A code-to-action table SHALL define the mapping as data. An action SHALL be held while any code bound to it is held.

#### Scenario: The move keys map by position, not by character

- **WHEN** keys with codes `KeyW`, `KeyA`, `KeyS` and `KeyD` go down, whatever characters the layout gives them
- **THEN** the next input frame SHALL hold the forward, left, back and right move actions

#### Scenario: A held key is held until it comes up

- **WHEN** `KeyW` goes down and no `keyup` arrives for three animation frames
- **THEN** each of those three input frames SHALL hold forward, and the frame after its `keyup` SHALL NOT

#### Scenario: A press is reported once

- **WHEN** `Space` goes down and stays down across three animation frames
- **THEN** only the first of those input frames SHALL report use as pressed

#### Scenario: Auto-repeat is not a new press and does not revive a key

- **WHEN** a held key produces repeated `keydown` events marked as repeats, or a repeat-marked `keydown` arrives for a key that is not held
- **THEN** no input frame SHALL report a new press, and a repeat for a key that is not held SHALL NOT make it held

#### Scenario: A second keydown for a held key is not a new press

- **WHEN** a key is held and another non-repeat `keydown` for the same code arrives without a `keyup` between them
- **THEN** no input frame SHALL report a second press

#### Scenario: A press and release within one frame still counts

- **WHEN** `KeyZ` goes down and comes up again before the next animation frame
- **THEN** the next input frame SHALL report zoom as pressed and SHALL NOT hold it

#### Scenario: An unmapped key is ignored

- **WHEN** a key whose code is not in the action table goes down
- **THEN** no input frame SHALL contain an action for it

#### Scenario: Frames are independent values

- **WHEN** a consumer keeps an input frame and later frames are folded
- **THEN** the kept frame's held and pressed sets SHALL NOT change

### Requirement: Shortcuts, text entry and composition are left alone

A `keydown` that carries Ctrl, Meta or Alt, or that is part of an IME composition, SHALL NOT hold or press an action and SHALL NOT be prevented. A key typed into an editable element SHALL NOT hold or press an action. Mapped keys outside those cases SHALL be prevented from their default browser behaviour.

#### Scenario: A browser shortcut is not an action

- **WHEN** `KeyZ` goes down with Meta or Ctrl held
- **THEN** no input frame SHALL report zoom, and the event's default behaviour SHALL NOT be prevented

#### Scenario: Composition input is ignored

- **WHEN** a `keydown` for `KeyW` is part of an IME composition
- **THEN** no input frame SHALL hold forward

#### Scenario: Typing into a text field drives nothing

- **WHEN** keys go down while an editable element such as a text input has keyboard focus
- **THEN** no input frame SHALL hold or report an action for them, and their default behaviour SHALL NOT be prevented

#### Scenario: A mapped key on the page is prevented

- **WHEN** `Space` goes down while the canvas or a dev-HUD button has keyboard focus
- **THEN** its default behaviour SHALL be prevented, so the page does not scroll and the button is not activated by `Space`

### Requirement: Lost keys cannot leave the player walking

The input state SHALL release every held key and drop every pending press when the window loses focus, when the page is hidden or unloaded, when an editable element gains focus, when Meta goes down, and when a context menu opens. A `keyup` SHALL release its key wherever the focus is.

#### Scenario: Losing window focus releases held keys

- **WHEN** `KeyW` is held and the window loses focus before its `keyup` arrives
- **THEN** the next input frame SHALL hold no actions and SHALL report no presses

#### Scenario: Hiding the page releases held keys

- **WHEN** `KeyD` is held and the page becomes hidden
- **THEN** the next input frame SHALL hold no actions

#### Scenario: A press just before focus loss is dropped

- **WHEN** `Space` goes down and the window loses focus before the next animation frame
- **THEN** the next input frame SHALL report no presses

#### Scenario: Focusing a text field releases held keys

- **WHEN** `KeyW` is held and an editable element gains focus
- **THEN** the next input frame SHALL hold no actions

#### Scenario: A release inside a text field still releases

- **WHEN** `KeyW` is held, an editable element has focus, and the `keyup` for `KeyW` arrives there
- **THEN** no later input frame SHALL hold forward

#### Scenario: Meta releases held keys

- **WHEN** `KeyW` is held and Meta goes down
- **THEN** the next input frame SHALL hold no actions, so a `keyup` the platform withholds while Meta is down cannot leave forward held

#### Scenario: A key released after focus returns does not stick

- **WHEN** `KeyW` is held, the window loses focus, and the `keyup` arrives after focus returns
- **THEN** no input frame after the focus loss SHALL hold forward

#### Scenario: A context menu releases held keys

- **WHEN** `KeyW` is held and a context menu opens, for example on a Ctrl-click, before its `keyup` arrives
- **THEN** the next input frame SHALL hold no actions, and the context menu SHALL NOT be prevented

### Requirement: The control frame is latched while a move key is held

When a move key is held and no yaw is latched, the first available control yaw for the current stage SHALL be latched. While any move key stays held, the steer SHALL use the latched yaw even if the control yaw changes, including across a room change. When every move key is up, the latch SHALL clear. A yaw reported for a stage other than the current one SHALL NOT be latched.

#### Scenario: A volume change mid-walk does not turn the held direction

- **WHEN** forward is held at control yaw `0` and the camera's control yaw then becomes `45` while forward stays held
- **THEN** the steer SHALL stay the zero-yaw forward vector

#### Scenario: A room change mid-walk keeps the held direction

- **WHEN** forward is held at control yaw `0` and the resident stage changes to one whose control yaw is `90` while forward stays held
- **THEN** the steer SHALL stay the zero-yaw forward vector until every move key is released

#### Scenario: Releasing every move key takes the new yaw

- **WHEN** forward is released, every move key is up, and forward is then held again at control yaw `45`
- **THEN** the steer SHALL be the forward vector at yaw `45`

#### Scenario: Changing keys while one stays held keeps the latch

- **WHEN** forward is held at yaw `0`, the yaw becomes `45`, and right is added while forward stays held
- **THEN** the steer SHALL be the forward-right diagonal of the yaw-`0` basis

#### Scenario: A stale yaw is not latched

- **WHEN** forward goes down on the frame the resident stage changes, and the only control yaw available was reported for the previous stage
- **THEN** no yaw SHALL be latched on that frame, and the first control yaw reported for the new stage SHALL be latched

### Requirement: Steer is the compass sum of held directions in a control frame

A control frame SHALL be a ground-plane basis derived from a yaw in degrees: forward points into the picture and right points to the screen's right. The steer SHALL be the sum of the held move directions in that basis, normalised to unit length, so `W`, `S`, `A` and `D` and each adjacent pair give eight compass directions on the screen. Left or right held alone SHALL steer toward that side of the screen. The input SHALL NOT produce a turn in place.

#### Scenario: Forward at zero yaw points into the picture

- **WHEN** only forward is held and the control yaw is `0`
- **THEN** the steer SHALL be the unit vector pointing from the camera's side of the stage toward the far side, which is `-Z` in stage space

#### Scenario: Left or right alone steers sideways on the screen

- **WHEN** only right is held and the control yaw is `0`
- **THEN** the steer SHALL be `[1, 0]`, toward the screen's right; with only left held it SHALL be `[-1, 0]`

#### Scenario: Back alone steers toward the camera

- **WHEN** only back is held and the control yaw is `0`
- **THEN** the steer SHALL be `[0, 1]`

#### Scenario: A diagonal keeps full speed

- **WHEN** forward and right are held
- **THEN** the steer SHALL have length `1` and SHALL point halfway between forward and right

#### Scenario: Every adjacent pair is a diagonal

- **WHEN** each of forward and left, back and left, and back and right is held at control yaw `0`
- **THEN** the steer SHALL be the unit vector halfway between the two held directions: `[-√½, -√½]`, `[-√½, √½]` and `[√½, √½]`

#### Scenario: Opposite keys cancel

- **WHEN** forward and back, or left and right, are both held and no other move key is held
- **THEN** there SHALL be no steer

#### Scenario: A cancelled pair leaves the other axis

- **WHEN** left, right and forward are held at control yaw `0`
- **THEN** the steer SHALL be the forward vector

#### Scenario: The basis follows the yaw

- **WHEN** only forward is held and the control yaw is `90`
- **THEN** the steer SHALL be the forward vector at zero yaw rotated by a quarter turn about the vertical axis, in the same sense as the camera's yaw

#### Scenario: A missing or non-finite yaw gives no steer

- **WHEN** a move key, including left or right alone, is held and no finite control yaw is available
- **THEN** there SHALL be no steer and no latch
