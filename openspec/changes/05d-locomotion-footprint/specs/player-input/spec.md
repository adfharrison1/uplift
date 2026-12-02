## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Steer is the normalised sum of held directions in a control frame

**Reason**: Left or right held alone turned the body in place, so the same key turned or walked depending on the other keys held. The owner found it hard to steer and asked for compass movement (O-07).

**Migration**: Replaced by "Steer is the compass sum of held directions in a control frame", which keeps every other scenario and makes left or right alone steer sideways on the screen.
