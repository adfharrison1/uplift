# Proposal

## Why

Direct locomotion (`05d-locomotion-footprint`) needs prop footprints that match what the player sees. Door and bump sounds (`audio-minimal`) need a surface for each prop drawn. Footsteps read the floor surface, which the domain space already carries. Today a prop's mesh is chosen by a hard-coded `isPortal` branch in the kitbash builder: a `1.2 × 2.2 × 0.14` m door leaf or a `0.9` m crate. Nothing outside the renderer can read those numbers, and `kitbashId` is ignored. The renderer also has three problems:

- It builds a body group for every character visual in the launch, then hides the ones in other spaces.
- It allocates fresh geometry and materials for every stage.
- It disposes the old stage before building the next one. That releases the shared toon shader program and every buffer, so the first render of the new room recompiles and re-uploads them on the main thread. This is the expected room-change hitch. It has not yet been seen in the browser: the dev page offers no room change and no frame readout. Task 1.2 adds both and records a measured baseline.

`DESIGN_NOTES.md` (Direct floor locomotion → Contracts) gives this residency work to this change, not to a later one, and the roadmap orders it directly before `05d-input-and-control-frame`.

## What Changes

- **Shape descriptor (new).** A content-authored shape library maps each `kitbashId` to an entry `{ surface, parts }`. An entry holds one to sixteen parts, so multi-part props need no later reshaping. Each part is `{ primitive, dims, offset, surface? }`. The primitive vocabulary is `box`, `cylinder`, `cone` and `icosahedron`, and `surface` uses the existing surface-material vocabulary (`mud`, `stone`, `wood`, `metal`, `earth`). One pure application resolver turns a stage prop plus the library into its entry, its prop surface, and each part's effective surface. The renderer uses that resolver now, with tessellation constants owned by the same contract. The footprint builder in `05d-locomotion-footprint` and prop sounds in `audio-minimal` will read the same resolver later, so no second copy of the mesh numbers exists.
- **Interim loader check (new).** When the launch payload is constructed, the shape library is parsed and every stage prop's `kitbashId` is checked against it. All unknown ids are collected, each naming its stage and prop, and the launch is rejected before `WorldState` changes. `validateLaunch` (`pre-05b-launch-validation`) absorbs this check later.
- **Stage props name their shape (modified, BREAKING for authored stages).** `kitbashId` becomes required, so the application schema no longer defaults to the exemplar `crate_prop`. A prop's own surface becomes an optional override of the shape's surface, instead of defaulting to `wood`. The proving and charnel content are updated. No stored lab JSON is loaded today, so nothing migrates.
- **Launch payload (modified).** The pack-independent launch payload gains the shape library. The proving slice supplies a library, and the yard door names its door shape explicitly instead of relying on `isPortal`.
- **Props drawn from descriptors (modified).** Prop meshes come from the resolved descriptor. The hard-coded door/crate branch is removed. Portal hinge behaviour is unchanged.
- **Resident-space poses (modified).** Render frames carry entity poses only for the drawn space. The renderer creates a body group when a pose with a matching visual first appears, detaches it when the pose leaves, and never builds groups for absent characters.
- **Geometry and material cache (new).** Stage geometry and materials are shared through a reference-counted cache, keyed by shape, appearance and theme. Each graph holds one lease. Releasing a stage never disposes a resource another live graph still holds, and a build that throws rolls back its lease. Selection and hover highlight use per-object variants, so highlighting one prop never lights up every prop that shares its material. Desaturation updates walk the cached materials only when the desaturation value changes.
- **Dev room-change instrument (modified, dev HUD only).** The dev HUD waypoint commands also list the waypoints of rooms connected to the focus room, so a room change can be triggered from the page. A dev readout shows, as text, the longest frame in the last `5` s, the peak since a reset, the live and created shader program counts, and the last room change's frame work and next frame. It ignores gaps while the page is hidden.
- **Warm room change (modified).** At boot and on every room change, the shell does this in order:
  1. Releases the old graph.
  2. Builds the new one from the cache.
  3. Warms it asynchronously.
  4. Only then sweeps resources nobody holds.

  While the new stage warms:
  - the simulation keeps ticking;
  - pointer raycasts are inert;
  - drawing pauses for at most `400` ms, which is below the planned `0.4` s portal-hop lockout.

  How failures are handled:
  - **Warm-up fails or times out:** the stage is drawn anyway and one status line appears in a dedicated live region.
  - **Build fails:** the shell reports it once and does not retry every frame.
  - **A newer room change supersedes the warm-up:** the stale warm-up is ignored.

## Capabilities

### New Capabilities

- `shape-descriptor`: the content shape vocabulary, the prop-to-shape resolver with its effective surface, and the interim launch check that rejects unknown shape ids.

### Modified Capabilities

- `play-shell`: dev HUD waypoint commands include connected rooms, and a dev frame readout reports frame intervals, live and created program counts and room-change timing; the launch payload carries the shape library; resident-stage replacement builds from shared resources, warms before drawing and sweeps afterwards; render frames carry resident-space poses only; bodies are created and detached as poses appear and leave.
- `chiaroscuro-stage-and-kitbash-renderer`: props are drawn from shape descriptors; stage graphs borrow geometry and materials from a shared cache; disposal releases references instead of destroying shared resources; highlight is per object.

## Impact

- **Layers:** application (shape schema and resolver, interim check, `PlaySession` launch, `RenderFrameBuilder` resident filter), content (`src/content/scene/` shape library, starter-hold door `kitbashId`), and interfaces (kitbash builders, stage renderer, resource cache, stage residency in composition). Domain is unchanged. That is three runtime layers, the cap.
- **Code:** `src/application/rendering/`, `src/application/shell/PlaySession.ts`, `src/content/scene/`, `src/interfaces/three/`, `src/interfaces/composition/browserMain.ts` and `residentPlayLists.ts` plus new residency and frame-readout modules, and their tests and fixtures.
- **Dependencies:** Depends on archived `hx-kinematics`. Uses the pinned `three` renderer's existing async compile; no new dependency. Read versions from `package.json`.
- **Downstream:** `05d-input-and-control-frame` builds on the warm resident stage. `05d-locomotion-footprint` builds the footprint rectangles from the resolver. `audio-minimal` reads the resolved surface. `pre-05b-launch-validation` absorbs the interim check. `cm-presence-render-crowd` extends the pose-driven body add and remove with pooling.
- **Offline:** Runtime and tests use no external API keys or cloud inference. Tests run headless, without WebGL: the warm-up is an injected port faked in Vitest, and the browser `compileAsync` path is checked manually.
- **Docs:** README and AGENTS for application, content and interfaces. `DESIGN_NOTES.md` status lines for the shape descriptor and residency. The roadmap scope for `05d-locomotion-footprint` gains a note that it owns the footprint builder.

## Non-goals

- The footprint builder, floor slabs or any collision. Footprint rectangles have no consumer until `05d-locomotion-footprint`, so they ship there and read this change's resolver.
- Footstep audio, the audibility table or an `AudioContext` (`audio-minimal`).
- Merging the interim check into `validateLaunch`, or loading lab JSON (`pre-05b-*`).
- Pooled crowd and materialized NPC meshes (`cm-presence-render-crowd`).
- Shape state variants or a `blocksMovement` flag (deferred with reasons in design.md). Multi-part entries are in scope by owner decision; the proving content uses single-part entries.
- Pre-warming portal-neighbour stages (revisit trigger in design.md).
- New primitives beyond the four named, authored prop art, new kitbash motifs, or changes to wall, motif or character kitbash geometry.
- Pre-warming every stage in the directory at boot, adaptive DPR or antialiasing (`dpr-antialiasing`).
- Direct input, WASD or the control frame (`05d-input-and-control-frame`).
