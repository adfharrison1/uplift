## MODIFIED Requirements

### Requirement: Volume-aware 3rd-person tracking camera, critically damped spring blending, and F3 De-Anchored Free-Cam
`RenderFrameBuilder` SHALL select a camera volume for the tracked target, place the camera by the volume's yaw, pitch and distance, blend transitions with a critically damped spring, honor reduced motion for modifiers, framing cuts and the zoom-out, expose the control yaw, and support de-anchored debug free-cam.

#### Scenario: Camera containment priority and fallback
- **WHEN** `RenderFrameBuilder` selects an active camera volume
- **THEN** It SHALL select the active `CameraVolumeBlueprint` containing the tracked target position (choosing highest `priority`, then smallest AABB volume on overlap, and falling back to the first volume for the space).

#### Scenario: Camera spring fields and delta clamp
- **WHEN** the camera transitions between volumes
- **THEN** It SHALL smooth the look-at target, pitch, yaw, distance and FOV across volume transitions via a critically damped spring (clamping `dtSeconds` to `[0, 0.25]` for stability), and the camera position SHALL follow from the smoothed values. With `reduceMotionAndFlashing` enabled, pitch, yaw and distance SHALL take their targets at once instead.

#### Scenario: Emergency and burn modifier values
- **WHEN** Emergency or orbital `zenith` `activeBurn` modifiers are evaluated
- **THEN** It SHALL apply Emergency (`+1.5°` roll, `-2.0°` pitch, `1.35x` fog density) and orbital `zenith` `activeBurn` (`-1.5°` pitch) modifiers unless `reduceMotionAndFlashing` is enabled.

#### Scenario: De-anchored debug camera settings
- **WHEN** `debugMode` and `cameraDeAnchored` are active
- **THEN** It SHALL switch to `cameraMode: 'debug_free_cam'` with `freeCamOffset` and a `+0.40` desaturation boost.

#### Scenario: Smooth critically damped spring transition and overlapping camera volume priority
- **WHEN** the tracked entity moves from an outer courtyard `CameraVolumeBlueprint` (`priority: 0`) into a nested interior `CameraVolumeBlueprint` (`priority: 10`) across successive `dtSeconds` frames
- **THEN** `RenderFrameBuilder` SHALL select the higher-priority interior volume and smoothly interpolate camera position, pitch, and FOV toward the interior framing without instantaneous snapping or `NaN` overshoot

#### Scenario: Emergency and zenith burn tilts, accessibility motion reduction, and F3 De-Anchored Free-Cam
- **WHEN** `buildFrame` is called during an active `EmergencyState` or `zenith` `activeBurn` (with `reduceMotionAndFlashing: false` vs `true`), or with `debugMode: true` and `cameraDeAnchored: true`
- **THEN** emergency/zenith tilts SHALL apply when `reduceMotionAndFlashing` is `false` and zero out when `true`, and `cameraDeAnchored: true` SHALL switch `cameraMode` to `'debug_free_cam'`, apply `freeCamOffset`, and raise `effectiveDesaturation` by `0.40` (clamped to `1.0`)

#### Scenario: Yaw, pitch and distance place the camera

- **WHEN** the active volume has yaw `0`, pitch `-30` and an `offset` of length `10`, and no modifier, override or zoom-out applies
- **THEN** once settled the camera SHALL be `10` from the look-at target, `5` above it, on its `+Z` side, and SHALL look at the target

#### Scenario: Yaw turns the camera around the target

- **WHEN** the same volume has yaw `90`
- **THEN** once settled the camera SHALL keep the same height and distance and SHALL sit a quarter turn about the vertical axis from its yaw-`0` position

#### Scenario: Only the offset's length is read

- **WHEN** two volumes differ only in the direction of an `offset` of the same length
- **THEN** they SHALL place the camera at the same point

#### Scenario: Authored content keeps its picture

- **WHEN** a proving-slice or default charnel stage is framed with any of its authored volumes
- **THEN** the settled camera position relative to the target SHALL equal that volume's `offset` within `0.001`

#### Scenario: Modifiers tilt the real pitch

- **WHEN** an Emergency is active, or an orbital `zenith` `activeBurn` is active, without reduced motion
- **THEN** the camera SHALL be placed with the volume's pitch plus the `-2.0°` Emergency or `-1.5°` burn pitch modifier and SHALL still look at the target, with no separate shift of the look-at point

#### Scenario: The zoom-out moves the camera back along its own line

- **WHEN** the zoom-out is on and the camera has settled
- **THEN** the camera SHALL be at the zoom-out factor times the normal distance from the target, with the same yaw and pitch

#### Scenario: Reduced motion cuts the zoom

- **WHEN** reduced motion is on and the zoom-out is turned on
- **THEN** the very next frame SHALL place the camera at the zoomed-out distance

#### Scenario: Reduced motion cuts a volume's yaw change

- **WHEN** reduced motion is on and the tracked target moves from a yaw-`0` volume into a yaw-`90` volume
- **THEN** the first frame in the new volume SHALL place the camera at yaw `90`, with no intermediate yaw

#### Scenario: Without reduced motion the zoom eases

- **WHEN** reduced motion is off and the zoom-out is turned on
- **THEN** the next frame's distance SHALL lie strictly between the normal and the zoomed-out distance

#### Scenario: The control yaw is the target volume's yaw

- **WHEN** the camera is blending from a yaw-`0` volume into a yaw-`45` volume
- **THEN** every frame during the blend SHALL report a control yaw of `45`, while the camera's own yaw moves smoothly between them

#### Scenario: A degenerate offset does not escape

- **WHEN** a volume's offset has length `0`, or a component that is not finite
- **THEN** the camera SHALL be placed at the minimum distance, its position SHALL stay finite on that frame and every later frame, and the frame SHALL be built without throwing
