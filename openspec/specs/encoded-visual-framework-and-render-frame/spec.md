# encoded-visual-framework-and-render-frame Specification

## Purpose
Provide pure TypeScript + Zod v4 schemas for the 3-Layer Encoded Visual Authoring Framework (`EpochVisualTheme`, `StageSceneBlueprint`, `CameraVolumeBlueprint`, `CharacterVisualBlueprint`), deterministic `semanticId` addressing, and a WebGL-independent `RenderFrameBuilder` in `src/application/rendering/`.

## Requirements

### Requirement: 3-Layer Encoded Visual Blueprints and deterministic semanticId addressing
The application rendering layer SHALL define epoch-agnostic Zod-validated schemas for `EpochVisualTheme`, `StageSceneBlueprint`, and `CharacterVisualBlueprint`, and SHALL enforce deterministic `semanticId` formatting with zero Three.js or DOM imports in `src/application/`.

#### Scenario: Visual theme schema fields
- **WHEN** the application defines the visual theme schema
- **THEN** It SHALL define `EpochVisualTheme` (material hex palettes, `#1a1f28` shadow tint, `#c4a574` torch warm tint, `ambientIntensity`, non-zero `keyLightDirection`, `keyLightIntensity`, desaturation, grime, and fog).

#### Scenario: Stage schema fields
- **WHEN** the application defines the stage schema
- **THEN** It SHALL define `StageSceneBlueprint` (`stageId`, `spaceId`, `themeId`, room footprint, `floorSemanticId`, compass `wallSegments` with `thicknessMeters`/`recessMeters`/`offsetAlongWallMeters` and open-identifier `WallMotifInstance[]` with `offsetX`/`offsetY`/`spacingMeters`/`columns`, `props` `StagePropVisualBlueprint[]` with `isPortal`, `lights`, and `CameraVolumeBlueprint[]` with `priority`).

#### Scenario: Character schema fields
- **WHEN** the application defines the character schema
- **THEN** It SHALL define `CharacterVisualBlueprint` (`characterId`, `lineageId`, posture `heightScale`/`shoulderWidth`/`spinePitchRadians`/`gaitStyle`, open-identifier garment/prop slots, grime levels, and optional `droneDisguise`).

#### Scenario: Semantic address formats
- **WHEN** the application formats semantic addresses
- **THEN** It SHALL enforce deterministic `semanticId` formatting (`<spaceId>.<wall|alcove>.<compass>.<segmentId>`, `<segmentSemanticId>.motif.<motifId>`, `<spaceId>.floor`, `<spaceId>.prop.<propId>`, `<spaceId>.light.<lightId>`, `npc.<characterId>`, `npc.<characterId>.part.<slot>`) with zero Three.js or DOM imports in `src/application/`.

#### Scenario: Parsing valid 3-layer visual blueprints and formatting deterministic semanticIds
- **WHEN** valid `EpochVisualTheme`, `StageSceneBlueprint`, and `CharacterVisualBlueprint` objects are parsed and `formatWallSegmentSemanticId` / `formatCharacterPartSemanticId` are invoked
- **THEN** all wall/alcove segments (such as `charnel_stairs.wall.north.seg_02` and `chapel.alcove.east.arch_01`), floor surfaces, lights, and character garment/prop slots SHALL resolve to deterministic, globally unique `semanticId` strings within the stage

#### Scenario: Rejecting malformed hex colors, duplicate semanticIds, and out-of-range posture values
- **WHEN** a blueprint contains an invalid hex color, a negative room dimension, duplicate `semanticId`s within the same stage, an out-of-range `heightScale` or `mudLevel`, or a malformed `semanticId` token
- **THEN** schema validation SHALL fail with a descriptive Zod error

#### Scenario: Rebinding lineage character visuals across epochs without domain layer leakage
- **WHEN** `resolveCharacterVisualForTheme` binds a `CharacterVisualBlueprint` matching a successor character's `lineageId` to a new `EpochVisualTheme`
- **THEN** it SHALL preserve the character's posture (`heightScale`, `shoulderWidth`, `spinePitchRadians`, `gaitStyle`) and garment/prop slots while rebinding theme-linked palette defaults when requested, without importing any 3D schema into `src/domain/`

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

### Requirement: Pure 3D-to-NDC projection with behind-camera frustum culling for floating Inspector cards and Agent DOM Mirror state
`RenderFrameBuilder` SHALL project 3D world anchors of entities (`y + 1.8 * heightScale`), props, and wall segments into normalized device coordinates (`ndcX`, `ndcY`, `ndcZ`, `visibleInFrustum`) using pure matrix math, marking any target behind the camera (`clipW <= 1e-5`) or outside `[-1, 1]` as `visibleInFrustum: false` so behind-camera targets never invert onto the screen, and SHALL emit `DebugInspectorCard` models and `AgentDomMirrorState`.

#### Scenario: Projecting in-frustum and behind-camera targets in headless Node tests
- **WHEN** `RenderFrameBuilder.buildFrame` projects an entity in front of the camera and a second entity behind the camera (`clipW <= 0`) with `debugMode: true`
- **THEN** the in-front entity's `DebugInspectorCard` SHALL have `visibleInFrustum: true` and finite NDC coordinates in `[-1, 1]`, the behind-camera entity's card SHALL have `visibleInFrustum: false` without inverted on-screen coordinates, and `AgentDomMirrorState` SHALL reflect `activeSpaceId`, `hoveredSemanticId`, and `selectedSemanticId`
