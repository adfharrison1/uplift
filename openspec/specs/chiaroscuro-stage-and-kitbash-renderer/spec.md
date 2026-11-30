# chiaroscuro-stage-and-kitbash-renderer Specification

## Purpose
Provide a Three.js 60 FPS stage-paint chiaroscuro scene graph builder, shared 3-band toon gradient ramp, parametric architectural motif & character wardrobe kitbashers with `userData.semanticId` tagging, raycast semantic target lookup, and deterministic GPU resource disposal in `src/interfaces/three/`.

## Requirements

### Requirement: Stage-paint chiaroscuro material ramp, lighting, and parametric motif/character kitbashing
The Three.js rendering adapter (`src/interfaces/three/`) SHALL construct 3D stage and character `THREE.Group` hierarchies from `EpochVisualTheme`, `StageSceneBlueprint`, a shape library, and `CharacterVisualBlueprint`, with shared chiaroscuro materials, parametric motifs, descriptor-driven props, character kitbashing, and deterministic semantic addressing.

#### Scenario: Shared stage-paint materials and lighting
- **WHEN** the adapter renders stage or character geometry
- **THEN** It SHALL use a shared stepped 3-band toon/chiaroscuro `DataTexture` ramp (`#1a1f28` shadow tint, desaturated surface palettes, warm `#c4a574` point lights, exponential fog `THREE.FogExp2`, and optional alpha-cone god-rays).

#### Scenario: Authored motifs and custom fallback
- **WHEN** the adapter constructs wall motifs
- **THEN** It SHALL use parametric wall motif generators (`ossuary_skull_niche`, `lancet_window`, `buttress_rib`, `fulgurite_lens_sconce`, `guild_anvil_rack`, `torch_sconce` plus a fallback geometry for custom motif IDs).

#### Scenario: Character posture and wardrobe slots
- **WHEN** the adapter constructs character geometry
- **THEN** It SHALL use character posture/wardrobe kitbashers (`spinePitchRadians`, `headgear`, `cloak`, `heldPropLeft`, `heldPropRight`, `droneDisguise`).

#### Scenario: Every generated object has a semantic address
- **WHEN** the adapter generates any `THREE.Object3D` or `THREE.Mesh`
- **THEN** It SHALL stamp that object with its deterministic `userData.semanticId`.

#### Scenario: Building a stage scene graph with semanticId-tagged wall motifs, god-rays, and character kitbash parts
- **WHEN** `buildStageSceneGraph` and `buildCharacterKitbashGroup` are invoked in Node/Vitest with a `StageSceneBlueprint` (containing all 6 canonical motif types and a light with `hasGodRayCone: true`), a shape library covering its props, and a `CharacterVisualBlueprint` (with `spinePitchRadians: 0.25`, `headgear: 'synod_cowl'`, and `droneDisguise: 'bronze_reliquary_lamp'`), and a render frame carrying that character's pose is applied
- **THEN** the resulting Three.js scene graph SHALL contain meshes tagged with `userData.semanticId` for every wall segment, motif group (`<segmentSemanticId>.motif.<motifId>`), floor, light, god-ray cone, prop, character part (`npc.<id>.part.headgear`), and companion drone disguise, and `resolveSemanticIdFromObject` / `findObjectBySemanticId` SHALL resolve exact targets or return `null` on unknown IDs

#### Scenario: Props are drawn from their shape descriptor
- **WHEN** a stage holds one single-part prop resolving to each of `box`, `cylinder`, `cone`, and `icosahedron`
- **THEN** each prop mesh SHALL use the matching Three.js primitive with the part's dimensions, sit at the part's offset inside the prop group, and take its colour from the part's effective surface

#### Scenario: A multi-part prop draws one mesh per part
- **WHEN** a prop resolves to an entry with a box part and a cylinder part at different offsets
- **THEN** the prop group SHALL hold one mesh per part, in authored order, each at its part's offset, and each mesh SHALL resolve to the prop's `semanticId`

#### Scenario: A portal prop is posed by its hinge, not by its shape kind
- **WHEN** a portal prop resolves to a single box part door entry and its portal state is `open`
- **THEN** the prop group SHALL yaw by the existing hinge offset, and the mesh geometry SHALL be the entry's box part regardless of `isPortal`

#### Scenario: An unresolved shape fails the build loudly
- **WHEN** `buildStageSceneGraph` is called with a prop whose `kitbashId` is missing from the shape library
- **THEN** the build SHALL throw an error naming the stage id, prop id, and `kitbashId`, and SHALL NOT return a partial graph

### Requirement: Frame synchronization and leak-free GPU geometry/material/texture disposal
The Three.js stage renderer SHALL synchronize camera transforms, `FogExp2` density, entity world poses, and selection highlights from a `RenderFrame` and SHALL provide `disposeSceneGraph` to release per-stage geometries and materials without disposing resources another live graph holds, preserving the shared 3-band toon gradient `DataTexture` across live stage rebuilds unless `disposeSharedRamp: true` is passed.

#### Scenario: Synchronizing RenderFrame transforms and disposing rebuilt scene graphs without memory leaks
- **WHEN** `applyRenderFrameToScene` updates entity and camera transforms from a `RenderFrame`, and `disposeSceneGraph` is called before a live stage reload and the cache is swept
- **THEN** camera and entity `Object3D` transforms SHALL match the `RenderFrame` pose values, geometries and materials held by no live graph SHALL fire their `dispose` handlers, and the shared chiaroscuro gradient ramp texture SHALL remain valid for the rebuilt stage

#### Scenario: Shared resources survive a stage swap
- **WHEN** stage A and stage B both use a box shape with the same dimensions and surface, and stage A is released after stage B is built and the cache is swept
- **THEN** stage B's prop geometry and material SHALL NOT have fired `dispose`, and resources used only by stage A SHALL have fired `dispose` exactly once

#### Scenario: A graph built without a shared cache cleans up by itself
- **WHEN** `buildStageSceneGraph` is called without a shared cache and the result is passed to `disposeSceneGraph`
- **THEN** every geometry and material in that graph SHALL fire `dispose` exactly once, matching the behaviour before the cache existed

#### Scenario: The legacy root dispose path does not destroy shared resources
- **WHEN** `disposeSceneGraph` is called with the scene root of a graph built from a shared cache
- **THEN** it SHALL release that graph's references exactly as disposing the built graph does, and SHALL NOT dispose a resource another live graph holds

### Requirement: Stage resources are shared through a counted cache

Stage graphs SHALL borrow geometry and materials from a cache keyed by shape, appearance and visual theme. Each graph holds at most one reference per entry however often it uses it, and releasing a graph twice SHALL have no further effect. A sweep SHALL dispose only entries no live graph holds. A graph built without a shared cache SHALL own a private one that its disposal sweeps.

#### Scenario: Equal shapes share one geometry

- **WHEN** two props in one stage resolve to box shapes with equal dimensions and equal effective surfaces
- **THEN** both prop meshes SHALL reference the same geometry and the same material object

#### Scenario: Repeated use in one graph is released fully

- **WHEN** a stage that uses one geometry for several meshes is built from a shared cache, disposed twice, and the cache is swept
- **THEN** that geometry SHALL have fired `dispose` exactly once and the cache SHALL be empty

#### Scenario: The cache returns to the resident stage's size after a swap

- **WHEN** stage A is released, stage B is built, and the cache is swept
- **THEN** the cache's geometry and material counts SHALL equal those of a cache that only ever built stage B

#### Scenario: A different theme does not reuse materials

- **WHEN** two stages with equal surfaces are built from one cache under two visual themes with different ids
- **THEN** their materials SHALL be distinct objects coloured for their own theme

#### Scenario: A throwing build leaves the cache unchanged

- **WHEN** a build from a shared cache throws partway, after acquiring floor and wall resources
- **THEN** the cache's entry counts and reference counts SHALL equal their values before the build

#### Scenario: God-ray resources are cached and released

- **WHEN** a stage with a god-ray light is built without a shared cache and disposed
- **THEN** the god-ray cone's geometry and material SHALL fire `dispose` exactly once

### Requirement: Highlight is per object and follows the nearest semantic id

Selection and hover highlight SHALL apply only to toon-material meshes whose nearest `userData.semanticId` equals the selected or hovered id, using per-object material variants, so meshes sharing a material are not highlighted together. Highlight work SHALL run only when the selected or hovered id changes or a matching body attaches.

#### Scenario: Highlight touches only the selected object

- **WHEN** two props share the same cached material and the render frame selects the first prop
- **THEN** the first prop SHALL show the selection emissive, the second prop SHALL keep its base emissive, and clearing the selection SHALL restore the first prop's base emissive

#### Scenario: A selected wall does not light its motifs

- **WHEN** a wall segment that carries motifs is selected
- **THEN** the wall mesh SHALL show the selection emissive and the motif meshes, whose nearest semantic id is the motif id, SHALL keep their base emissive

#### Scenario: God-ray cones are never highlighted

- **WHEN** a light whose group contains a god-ray cone is selected
- **THEN** the cone's material SHALL be unchanged

#### Scenario: A stale selection id is tolerated

- **WHEN** a stage swap leaves the selected id pointing at an object absent from the new stage
- **THEN** applying a render frame SHALL NOT throw and no mesh SHALL show the selection emissive

#### Scenario: A body that attaches while selected is highlighted

- **WHEN** a character's root semantic id is hovered and that character's body first attaches
- **THEN** that body's meshes whose nearest semantic id equals the hovered id SHALL show the hover emissive

#### Scenario: A disposal while selected leaves no live variant

- **WHEN** a graph is disposed while a prop is selected and the cache is swept
- **THEN** every highlight variant created for that graph SHALL have fired `dispose`

### Requirement: Frame application allocates nothing when nothing changed

`applyRenderFrameToScene` SHALL recompute material colours only when the effective desaturation changes, and SHALL NOT construct materials or traverse the whole stage tree for a frame whose selection, hover and desaturation equal the previous frame's.

#### Scenario: Desaturation is applied once per change

- **WHEN** consecutive render frames carry the same effective desaturation
- **THEN** the renderer SHALL NOT recompute any material colour on the second frame, and SHALL recompute each cached material's colour once when the value changes

#### Scenario: An unchanged frame allocates no materials

- **WHEN** `applyRenderFrameToScene` runs for a frame whose selection, hover, and desaturation equal the previous frame's
- **THEN** the cache's material count SHALL be unchanged and no new material SHALL be constructed
