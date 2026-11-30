# Design

## Context

See proposal.md → Why. The current state that shapes the approach:

- **Schemas and the content path.** `StageSceneBlueprint` and `StagePropVisualBlueprint` live in `src/application/rendering/SceneVisualBlueprints.ts`. Its identifier-token schema is module-private. Content in `src/content/scene/` reaches these schemas through re-exports from `src/interfaces/three/StageKitbashBuilders.ts`, because scene content may import `interfaces/three` but not `application`.
- **Prop fields today.** A prop has `kitbashId` (default `crate_prop`) and `surfaceMaterial` (default `wood`). `starterHoldStages.ts` also hard-codes `surfaceMaterial: 'wood'` for every prop. Nothing reads `kitbashId` to choose geometry.
- **How props and bodies are built.** `buildStagePropGroup` picks the door leaf or the crate from `prop.isPortal`. `buildStageSceneGraph` builds a body for every character visual in the launch.
- **Per-frame work.** `applyRenderFrameToScene` hides bodies posed in other spaces. Every frame it also walks the whole stage tree for desaturation and highlight. Highlight writes `emissive` onto each mesh's own material, choosing meshes whose nearest `userData.semanticId` equals the target and skipping non-toon materials (the god-ray cone).
- **Frame contents.** `RenderFrameBuilder.buildFrame` emits a pose for every entity in the world.
- **Stage swap.** `browserMain.applyStage` calls `disposeSceneGraph(built.scene)` and then builds the next stage synchronously. It retries the build on every frame while `built === null`, so a build that throws deterministically would throw sixty times a second. The focus-change path calls `applyStage` from a pointer handler, outside the frame loop's catch.
- **Pinned `three` 0.186.1, checked in `node_modules/three/src`:**
  - `Material.dispose` releases its program reference. The program is deleted when its use count reaches zero.
  - The program cache key includes the point-light and directional-light counts.
  - `compileAsync` runs `compile()` synchronously, then returns a promise that only ever resolves, after polling program readiness every 10 ms. Without `KHR_parallel_shader_compile`, readiness is immediate. Compile failures therefore surface as synchronous throws, not as rejections.
  - `Material.clone` keeps `gradientMap` by reference and hits the same program key.
- **Proving-slice rooms.** They have no point lights, so they share one toon program today. The hitch on that path comes from the program release plus buffer re-upload when the old stage is disposed before the new one draws. No baseline frame time has been measured yet. The dev page cannot trigger a room change, because its waypoint and focus commands list only the focus character's room, and it has no frame or program readout. Task 1.2 adds both (D11) and records the baseline.
- **Floor surface.** The domain `SpaceNodeBlueprint` carries the floor's `surfaceMaterial`. A shape's surface is the prop's own (door, crate), used for its colour and later for door and bump sounds. Footsteps read the floor surface.
- **Vitest.** Runs in Node without WebGL.

## Goals / Non-Goals

**Goals:**

- One source of prop geometry numbers, readable by application code without Three.js, including the tessellation.
- Launch-time rejection of a bad library or unknown shape ids, collected and named, before state changes.
- No body groups for absent characters. No per-frame tree walk or allocation when nothing visual changed.
- A room change that keeps shared programs and buffers alive, never blocks the main thread on a retried build, and holds drawing for at most `400` ms.
- Every new behaviour testable headless, including the page frame step.

**Non-Goals (design level):**

- **No LRU or size cap on the cache.** Entries are reference-counted and swept after every swap.
- **No pre-warming of non-resident stages, including portal neighbours.** The proving rooms share one program, so neighbour warming buys nothing measurable today. Revisit trigger: delivery evidence shows new programs compiled on an A→B→A round trip, or a pack authors rooms with differing light counts.
- **No shape state variants or `blocksMovement` flag.** No content or consumer needs them yet. `05d-locomotion-footprint` owns blocking rules, and `05e` owns prop state. Because a library entry is an object wrapper around its parts (owner decision, D1), either can be added later as an explicit new field without reshaping existing entries.
- **No footprint or extent helper.** Its only consumer is `05d-locomotion-footprint`. This change guarantees the inputs: dimensions, offset and the tessellation constants.
- **No change to `RenderFrame` prop-pose fields, hinge maths, or the cyan selection emissive.** The emissive is dev-lab-only, and moving it off cyan is owned by the readability work in 05d/05e.

## Decisions

### D1. The shape contract lives in application; the shape data lives in content

`src/application/rendering/ShapeDescriptor.ts` defines:

- **`ShapePartSchema`**: a Zod discriminated union on `primitive`, with these variants. Each variant is `.strict()`.
  - `box`: `{ width, height, depth }`.
  - `cylinder`: `{ radiusTop, radiusBottom, height }`.
  - `cone`: `{ radius, height }`.
  - `icosahedron`: `{ radius }`.

  Every variant also carries `offset: [x, y, z]`, with each component in `[-200, 200]`, and an optional `surface: SurfaceMaterialSchema` from domain. Dimensions are positive, finite and at most `200`.
- **`ShapeEntrySchema`**: a strict object `{ surface, parts }`, with `parts` holding `1` to `16` parts in authored order. Owner decision: the entry wraps its parts so multi-part props (a table with legs, an arch with a lintel) need no later reshaping, and further fields such as state variants can be added explicitly.
- **`SHAPE_RADIAL_SEGMENTS = 8` and `SHAPE_ICOSAHEDRON_DETAIL = 0`**: the renderer must use these, so the drawn mesh is fully determined by application data.
- **`ShapeLibrarySchema`**: a record from identifier token to shape entry. Its parse output is copied into a null-prototype object.
- **`resolvePropShape(prop, library)`**: returns `{ ok: true, entry, surface, parts }` or `{ ok: false, kitbashId }`, and looks keys up only with `Object.hasOwn`. `surface` is the prop surface. Each resolved part carries its effective surface: `part.surface ?? surface`.
- **`checkStageShapes(stages, library)`**: returns every miss as `{ stageId, propId, kitbashId }`.

`SceneVisualBlueprints.ts` exports its existing `IdentifierTokenSchema`, so both files share one token rule. `StageKitbashBuilders.ts` re-exports the shape contract for scene content.

*Alternatives.* Putting the contract in content is ruled out, because application cannot import content. Putting it in domain is ruled out, because shapes are presentation data.

### D2. `kitbashId` becomes required; prop surface becomes an optional override

The stage schema drops the `crate_prop` default (an exemplar id inside application) and the `wood` surface default. The prop surface is `prop.surfaceMaterial ?? entry.surface`. Sound consumers read the prop surface. A part's own surface overrides it for that part's colour only.

Task 2 keeps the build green with an interim `prop.surfaceMaterial ?? 'wood'` in the existing prop builder. Task 4 removes it when props switch to the resolver.

The proving content builds `STARTER_HOLD_SHAPES` through `ShapeLibrarySchema.parse`, then deep-freezes it. `stageFor` takes each prop's `kitbashId` and no longer hard-codes a surface.

### D3. The interim check runs in the `PlaySession` constructor

The constructor parses `launch.shapes` with `ShapeLibrarySchema`, then runs `checkStageShapes`. Both run beside `assertStageFloors` and before `resolveResident`, so a rejected launch never touches the coordinator. It throws one message listing every miss, or the failing library key. `PlaySessionLaunch` and `CampaignLaunch` gain `shapes: ShapeLibrary`.

Shapes, stages and theme form one launch and are replaced together. Shape ids are unique within a launch.

In the browser, a startup throw surfaces as an uncaught console exception on a blank page. That is the accepted G4 observable for a compiled-in content error until `validateLaunch` adds file hints.

### D4. The renderer resolves shapes and builds primitives from descriptors

`buildStageSceneGraph({ theme, stage, shapes, characterVisuals, resources? })` resolves every prop before acquiring any resource (validate-first). On a miss it throws, naming stage, prop and `kitbashId`.

`buildStagePropGroup(prop, resolved, theme, lease)` creates one mesh per part, in authored order, each at its part's offset and coloured by its effective surface. Every part mesh carries the prop's `semanticId`, so highlight and picking treat the prop as one object, and the hinge yaw turns the whole group. The geometry per primitive is:

- `BoxGeometry(w, h, d)`;
- `CylinderGeometry(rt, rb, h, SHAPE_RADIAL_SEGMENTS)`;
- `ConeGeometry(r, h, SHAPE_RADIAL_SEGMENTS)`;
- `IcosahedronGeometry(r, SHAPE_ICOSAHEDRON_DETAIL)`.

The proving door is a single box part `1.2 × 2.2 × 0.14` with offset `[0, 1.1, 0]`, and the crate is a single `0.9` cube part with offset `[0, 0.45, 0]`, so the picture is unchanged. A later footprint is the union of the parts' footprints. The group origin is the hinge point, so `05d` can move the pivot to the leaf edge by editing the offset alone.

### D5. Reference-counted cache with per-graph leases

`src/interfaces/three/StageResourceCache.ts` exports `createStageResourceCache()`:

- `lease()` returns a `StageResourceLease` with `geometry(key, build)`, `material(key, build)`, `highlightVariant(base, kind)`, `materials()`, `releaseAll()` and `rollback()`.
  - A lease holds at most one reference per entry. Its first acquire of a key increments the cache count; later acquires of the same key reuse it.
  - `releaseAll()` decrements once per held entry. It is idempotent. A released lease acquires nothing: `geometry` and `material` throw, and `highlightVariant` returns its base.
  - `rollback()` releases, then disposes the entries this lease created that no other lease holds, so the cache's entries and counts are as before the lease.
  - `materials()` iterates the materials this lease holds, including variants.
- `sweep()` disposes entries at zero and returns the disposed counts. A base material's variants are separate entries, swept on their own counts.
- `materials()` iterates live materials, including variants.
- `size()` returns `{ geometries, materials }`.
- `colouredAt(material)`, `markColoured(material, desaturation)` and `colourVersion()` record the desaturation each material shows (D6). The version advances when a material is created or recoloured.
- `isStageCacheResource(resource)` is true for every geometry and material a cache built.

Keys are canonical strings:

- **Geometry**: the primitive plus each dimension through `String(n)` (exact, no rounding).
- **Material**: theme id, base hex, extra grime, and emissive hex and intensity.
- **Variant**: its base key plus `selected` or `hover`.

`buildStageSceneGraph` creates one lease for the graph. If any step throws, it calls `lease.rollback()` before rethrowing, so a failed build leaves the cache's entries and counts unchanged. (`releaseAll()` alone would leave the entries that build created in the cache until a sweep.) Floor, walls, motifs, props, god-ray cones and bodies all acquire through it.

Without a shared `resources` argument, the graph creates a private cache, and its disposal releases the lease and sweeps at once. That is the standalone behaviour today's tests rely on.

`disposeSceneGraph` keeps its `(root, options)` call shape. A module `WeakMap` links each built graph's scene root and stage root to its lease and cache; frames look the graph up by `stageRoot`, so a copied `BuiltStageScene` still reaches it. When the root is cache-backed, the call releases the lease (and sweeps a private cache) instead of traversing, and the graph ignores later frames. Otherwise it traverses and disposes as today, skipping every resource for which `isStageCacheResource` is true, so a sub-root or a parent of a built graph never destroys cache resources. The shared-ramp option is unchanged. This keeps `browserMain`'s current call correct from task 5 until task 7 rewires the swap. The legacy call can no longer destroy shared resources.

*Alternatives.* A session-lifetime cache with no counts would grow without bound once the lab mutates geometry. "Dispose old after building new" with no cache keeps programs alive but re-uploads every buffer. The cache adds buffer and material reuse, and keeps the swap's transient peak to the union of two graphs' distinct resources.

### D6. Highlight swaps per-object variants; desaturation is change-driven

The built graph keeps:

- the last applied selected id, hovered id and desaturation;
- a `WeakMap<Mesh, Material>` of base materials.

**Highlight targets.** For a semantic id, the targets are the toon-material meshes reachable from `semanticIndex.get(id)` whose nearest semantic id equals `id`. Motif children and god-ray cones are therefore excluded, matching today's rule.

**When highlight work runs.** Only when the selected or hovered id changes, or a matching body attaches (D7). It restores the old targets' bases and gives the new targets `lease.highlightVariant(base, kind)`. A stale id that is absent from `semanticIndex` is a no-op.

**Desaturation.** Colour lives on the shared cache entry, so the cache records the desaturation each material shows. A graph re-checks the materials its lease holds only when its `effectiveDesaturation` or the cache's `colourVersion` changes, and recolours only materials showing another value. The check runs after highlight work in the same frame, so a variant or a lazily built body's materials created that frame are coloured before drawing. Two graphs on one cache that agree settle after one pass; graphs that disagree each draw their own value.

Per-frame work is O(entity poses + prop poses), with no material construction, recolour or tree walk on an unchanged frame (small frame-copy and iterator objects remain).

### D7. Resident-space poses and pose-driven bodies

`RenderFrameBuilder.buildFrame` skips entities whose `spaceId` differs from the stage's. The camera focus lookup already guards on space. This trims cost noted by parked S3-16 without claiming it; its revisit trigger is unchanged.

`buildStageSceneGraph` keeps a visuals map and builds no bodies up front. `applyRenderFrameToScene` handles each pose:

- **First pose with a visual.** It builds the body through the graph's lease, coloured at the applied desaturation. It records the body with an integer frame stamp. It adds the body's semantic ids to `semanticIndex` and applies any matching highlight.
- **Reattach.** It reattaches a known body and restores its index entries.
- **Absent pose.** A body whose stamp is stale is removed from `stageRoot` and its semantic ids are deleted from `semanticIndex`. The group is kept for reuse.

Index entries never overwrite or delete an entry another object owns; when a detached body frees an id another attached body carries, the index points at that body. A pose outside the frame's active space is skipped. A body whose build throws is recorded as failed for that graph and not retried, so a bad visual fails one frame rather than every frame. A released graph builds no bodies and skips props, highlight and colour.

`entityGroups` lists attached bodies only. The graph's lease releases every body's resources at disposal. Raycasts never see detached bodies, because detached bodies are not in the tree.

### D8. Stage residency and the frame step live in a headless module

`src/interfaces/composition/stageResidency.ts` exports two pieces.

**`createStageResidency({ build, warm, sweep, maxHoldMs = 400, report })`** has this state machine:

- States: `empty`, `holding(token)`, `ready`, `failed(stageId)`.
- `swap(stage)` releases the current graph and calls `build(stage)`.
  - **If `build` throws**: enter `failed(stage.stageId)`, call `report('stage_build_failed')` once, and leave no resident graph. A later `swap` with the same stage id while failed does nothing. A different stage id retries.
  - **If `build` succeeds**: create a token and call `warm(built)` inside `try { Promise.resolve(warm(built)) } catch`. A synchronous throw is a failure.
- `advance(dtMs)` accumulates hold time. The first call after a swap is ignored, because its interval was measured before the swap (this covers swaps from the frame step and from focus buttons alike). At `maxHoldMs` it enters `ready`, invalidates the token, sweeps once and reports `stage_warmup_timeout` once.
- When a warm-up settles with the current token, it enters `ready`, reports `stage_warmup_failed` once if it failed, then sweeps. A settlement with any other token does nothing.
- `swap` clears the status (`report(null)`) when it starts a new stage, and drops the old graph before calling `release`, so a throwing `release` never leaves a half-released resident. `build` and `warm` failures are contained; `release`, `sweep` and `report` must not throw.
- `canDraw()` is true only in `ready`. `current()` returns the resident graph or `null`, and `drawableGraph(residency)` returns it only when it may draw; the page's pointer raycasts read that helper.

**`stepCampaignFrame({ session, residency, apply, render, dtSeconds, input })`** runs one page frame:

1. Call `session.frame` once.
2. Call `residency.swap` on a released or changed resident stage.
3. Call `residency.advance`.
4. Apply the render frame to `residency.current()`.
5. Call `render` only when `canDraw()`.

**Wiring in `browserMain`.** `browserMain` keeps one shared `StageResourceCache`. It passes `build` as `buildStageSceneGraph({ …, resources: cache })` and `warm` as `renderer.compileAsync(built.scene, built.camera)`. `onFrame` delegates to `stepCampaignFrame`.

The focus-change path calls the same `residency.swap` inside its own try/catch, so a throw becomes `stage_build_failed` text rather than an escaped pointer-handler exception. The pointer raycast closures return `null` unless `canDraw()`.

**Status text.** Reports go to a dedicated `data-stage-status` paragraph with `role=status`, `aria-live=polite` and `aria-atomic=true`, created like the bridge save status. The paragraph is separate from `data-play-status`, so input sync cannot erase it.

**Boot.** The boot stage goes through the same `swap` and hold.

Tests drive `stepCampaignFrame` and the residency with fakes for the session, build, warm and render. That covers the hold, the tick-while-holding behaviour, the gates and the retry latch without WebGL.

*Alternatives.* Drawing without waiting brings back the hitch when the extension is absent. A `1000` ms hold would let a player walk about `1.4` m blind once WASD lands, and would outlast the planned `0.4` s hop lockout. `400` ms bounds both. The `05d` input change must also read `residency.canDraw()` before applying steer (recorded in the roadmap note). The warm-up compiles the graph as built at the swap; bodies built lazily afterwards and highlight variants reuse the shared toon program today, so their first draw adds no compile. A body or variant material that changes program parameters (flat shading, transparency) would bring the hitch back.

### D9. Layer placement and G1–G4

| Module | Layer | Entry point → consumer → observable result |
| --- | --- | --- |
| `ShapeDescriptor.ts` | application | `browserMain` launch → `PlaySession` constructor → thrown launch error; `buildStageSceneGraph` → prop mesh geometry in the drawn scene |
| `STARTER_HOLD_SHAPES` (`content/scene/starterHoldStages.ts`) | content | `browserMain` startup call → `CampaignLaunch.shapes` → session check and renderer |
| `RenderFrameBuilder` filter | application | `PlaySession.frame` → `applyRenderFrameToScene` → body attach and detach in `stageRoot` |
| `StageResourceCache.ts` | interfaces/three | `browserMain` → build, lease release and sweep → GPU `dispose` events |
| `stageResidency.ts` | interfaces/composition | animation frame → `stepCampaignFrame` → `render` call or status text |

**G2 trust boundary.** Shapes and stages are compiled-in content. The launch still parses the library, so the later lab-JSON source inherits the check. Prototype-named ids are misses. There is no new HTTP route, and errors carry ids only, never paths.

**G4 failure containment.**

| Failure | Containment |
| --- | --- |
| Library or shape error at launch | The coordinator is untouched. |
| Build throw | Lease rollback; no resident graph; one status text; no per-frame retry; the loop keeps running. |
| Warm-up throw or timeout | The stage draws anyway, with one status text. |
| Stale settlement | Ignored. |
| `compileAsync` poll after context loss | Cannot be cancelled. It ends when its materials are swept. Recorded as a known limitation. |

**G3 hot path.**

| When | Cost |
| --- | --- |
| Per frame | No material allocation, no tree walk, O(poses) map lookups. |
| Per prop | At most `16` part meshes, capped by the schema. |
| Per room change | One build from cached resources and one `compile()`. Without the extension, `compile()` is synchronous main-thread shader work on a cold program. |
| Memory | The union of live graphs' distinct resources, plus what waits up to `400` ms for the sweep. |

Manual evidence on the reference Mac records:

- the baseline (task 1.2) and post-change (task 7) room-change timing (frame work and next frame), read from the D11 readout;
- the live and created program counts before and after an A→B→A round trip;
- the typical hold.

Acceptance, against the task 1.2 baseline in `measurements.md`:

- the created program count does not rise on the return leg;
- the room-change frame work is no worse than baseline, and the next frame is within one display refresh (`16.7` ms at 60 Hz) of baseline, because frame intervals are paced by vsync;
- the longest frame during a trip (the peak reset before the trip) is no worse than the baseline's `50.0` ms.

### D10. Docs placement and integrity

| Document | Change |
| --- | --- |
| `src/application/README.md`, `AGENTS.md` | Shape contract, launch check, resident poses. |
| `src/content/README.md`, `AGENTS.md` | The add-a-shape recipe; required `kitbashId`. |
| `src/interfaces/README.md`, `AGENTS.md` | Connected-room waypoint commands and the dev frame readout (task 1.2); launch fields; cache leases; highlight variants; release → build → warm → sweep, replacing "call `disposeSceneGraph` before reloading"; the stage status region. |
| `DESIGN_NOTES.md` | Mark the shape-descriptor and residency Contracts bullets shipped. Update the Play shell Session bullet ("calls `disposeSceneGraph` and builds that space's stage"). Status index rows unchanged. |
| `openspec/roadmap.yaml` | Add `chiaroscuro-stage-and-kitbash-renderer` to this row's `specs_modified`. Add a `05d-locomotion-footprint` note: footprints come from `resolvePropShape` and the tessellation constants. Add a `05d-input-and-control-frame` note: steer waits on `canDraw()`. |

These are edits, not moves or cuts. Each task still runs the document-integrity procedure: placement, status and navigation checks, with "unchanged" recorded where true. The two required fidelity and coherence lenses are folded into that task's two reviewer briefs, as the procedure permits.

### D11. Dev room-change instrument

The D9 acceptance bar needs a room change the owner can trigger and numbers the page can show. The pathfinder already plans portal-gated routes across rooms, so only the command list and a readout are missing.

- **Connected-room commands.** `createResidentPlayLists` lists the focus space's waypoints, then the waypoints of each space in its registry `connectedSpaceIds`, in authored order. Portal state is not consulted; a closed or barred door keeps returning `blocked` from the existing request. The list stays cached per focus space, so the dev HUD rebuilds its buttons only when the focus space changes.
- **Frame readout.** `frameReadout.ts` is pure and headless-tested. It keeps the frame intervals of the last `5` s in a ring, the longest of them, and a peak since the last reset. A reset command clears the peak; the owner resets before each measured trip, so a reading excludes boot. The page writes the text into the dev HUD stage panel at most every `250` ms and only on change, so the frame loop does no per-frame DOM write.
- **Hidden-page gaps.** Browsers stop or throttle animation frames for a hidden page. The page skips any interval recorded while `document.hidden` is true or spanning a `visibilitychange`, so the check does not depend on event order. A room change whose next interval is skipped shows `n/a` instead of a misleading normal frame. A visible but throttled window is not detected; the owner keeps the window in front while measuring. (The first owner run read `999.8` ms and `16616.2` ms peaks from such gaps.)
- **Program counts.** `renderer.info.programs` lists live programs only, so a release-and-recompile swap reads `1` before and after. Three.js gives every program an increasing `id`, so the readout also shows created programs as the highest id seen plus one. Ids are monotonic, so sampling at publish time still counts a program that lived between samples.
- **Room-change timing.** When `PlaySession.frame` reports a released stage, the page times that frame's swap and render work. The next recorded interval completes the reading. The last reading stays on screen until the next swap, so the owner can read it after the walk. Focus-button swaps outside the frame loop are not timed; the measured trip is a waypoint walk. Focus buttons list only characters in the focus room, so in the proving slice they cannot swap the stage.
- **Cost.** O(1) amortised per frame, no allocation in steady state; the window scan, program count and string format run only on a publish pass.

*Alternatives.* DevTools profiling cannot read the program count and depends on the observer. A separate change for about forty lines would need a full proposal cycle. The owner chose a ninth task in this change.

## Risks / Trade-offs

- **The breaking `kitbashId` requirement surprises an authored stage.** → The proving and charnel content are updated in task 2, and the schema error names the field. No lab JSON is loaded yet.
- **The hold shows the previous room for up to `400` ms, and a resize during the hold can blank the canvas until drawing resumes.** → Accepted and documented. The hold is bounded below the hop lockout, and the sim and keyboard stay live. Typical holds are measured at delivery.
- **`compile()` is still synchronous on a cold program without the extension.** → The cache keeps warm programs alive across swaps, which removes the proving-slice recompile. A cold program on a first visit remains a known cost, measured at delivery. Neighbour warming has a recorded revisit trigger.
- **Rooms with differing light counts compile distinct programs, which the cache cannot keep alive.** → The round-trip evidence records `renderer.info.programs`. That is the revisit trigger for neighbour warming or light normalisation.
- **Detached bodies retain GPU buffers while away.** → They are bounded by the launch's visuals. Pooling for crowds is `cm-presence-render-crowd`.
- **Fixture churn.** → `shapes` and an explicit `kitbashId` are added in the listed test files in the tasks that need them.

## Migration Plan

All changes are in-repo and compiled together, and each task stays green. Rollback is a revert of the task commits. No save or `WorldState` schema changes. Stored lab JSON that omits `kitbashId` would fail to parse once the loader arrives; `pre-05b-pack-source-of-truth` owns that loader and its migration.
