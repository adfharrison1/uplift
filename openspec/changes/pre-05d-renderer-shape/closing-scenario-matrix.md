# Closing scenario matrix (G6)

Three delta specs contribute **108 scenarios**: shape-descriptor **26**, chiaroscuro-stage-and-kitbash-renderer **27**, play-shell **55**. Each row names the automated test (file and test name) or the manual evidence, and the result. Automated results come from `npm run verify` at the task 8.1 checkpoint (all four checks PASS). Manual results come from run 3 in `measurements.md` on the reference Mac.

File keys: **SD** `tests/unit/application/ShapeDescriptor.test.ts` · **SVB** `tests/unit/application/SceneVisualBlueprints.test.ts` · **PSS** `tests/unit/application/PlaySessionStage.test.ts` · **PSC** `tests/unit/application/PlaySessionControls.test.ts` · **RFB** `tests/unit/application/RenderFrameBuilder.test.ts` · **SH** `tests/unit/content/StarterHoldStage.test.ts` · **SLB** `tests/architecture/shape_library_boundary.test.ts` · **LB** `tests/architecture/layer_boundaries.test.ts` · **CSR** `tests/unit/interfaces/ChiaroscuroStageRenderer.test.ts` · **SPS** `tests/unit/interfaces/StagePropShapes.test.ts` · **SRC** `tests/unit/interfaces/StageResourceCache.test.ts` · **PDB** `tests/unit/interfaces/PoseDrivenBodies.test.ts` · **SR** `tests/unit/interfaces/StageResidency.test.ts` · **FR** `tests/unit/interfaces/FrameReadout.test.ts` · **RPL** `tests/unit/interfaces/ResidentPlayLists.test.ts` · **PI** `tests/unit/interfaces/PlayInput.test.ts` · **SDoc** `tests/unit/interfaces/ShellDocument.test.ts` · **BMFL** `tests/unit/interfaces/BrowserMainFrameLoop.test.ts` · **SIDM** `tests/unit/interfaces/StageInspectorDomMirror.test.ts`.

## shape-descriptor

| Scenario | Evidence | Result |
| --- | --- | --- |
| Each primitive parses with its own dimensions | SD "parses each primitive with its own dimensions, offset and surface" | PASS |
| An unknown primitive is rejected | SD "rejects an unknown primitive on the primitive field" | PASS |
| Non-positive or non-finite dimensions are rejected | SD "rejects non-positive and non-finite dimensions" | PASS |
| The dimension ceiling is inclusive | SD "keeps the 200 m dimension ceiling inclusive" | PASS |
| Offsets are bounded and finite | SD "bounds offsets to finite three-component vectors in [-200, 200]" | PASS |
| Dimensions for a different primitive are rejected | SD "rejects dimensions that belong to a different primitive" | PASS |
| A surface outside the vocabulary is rejected | SD "rejects a surface outside the vocabulary on the surface field" | PASS |
| A multi-part entry parses in order | SD "parses a multi-part entry in authored order" | PASS |
| An entry without parts is rejected | SD "rejects an entry without parts on the parts field" | PASS |
| The part cap is inclusive | SD "keeps the 16-part cap inclusive" | PASS |
| An entry without a surface is rejected | SD "rejects an entry without a surface on the surface field" | PASS |
| The renderer uses the contract's tessellation | SD "exports fixed tessellation for radial and icosahedron parts"; SPS "draws one single-part prop per primitive with its dimensions, tessellation, offset and surface" (asserts `SHAPE_RADIAL_SEGMENTS`, `SHAPE_ICOSAHEDRON_DETAIL`) | PASS |
| A library with an invalid key is rejected | SD "rejects an invalid key and names it", "rejects padded keys instead of merging them", "rejects an own __proto__ key instead of dropping it" | PASS |
| Application stays free of shape tables | SLB "keeps every proving-slice shape id out of application source, raw text included"; LB "enforces inward layer boundaries across all files in src/" | PASS |
| A prop without a kitbash id is rejected | SVB "rejects a prop without a kitbash id and names that field" | PASS |
| A prop without a surface keeps it unset | SVB "leaves an unauthored prop surface unset" | PASS |
| A prop without its own surface takes the shape's surface | SD "gives a prop without its own surface the entry surface" | PASS |
| A prop's own surface wins | SD "lets the prop's own surface win without changing the entry" | PASS |
| A part's own surface wins for that part only | SD "lets a part's own surface win for that part only"; SPS "draws a multi-part prop as one mesh per part in order, with a part surface overriding the prop surface for that mesh only" | PASS |
| An unknown kitbash id resolves to a typed miss | SD "returns a typed miss for an unknown kitbash id" | PASS |
| An inherited property name is a miss | SD "treats inherited property names as misses" | PASS |
| The renderer draws what the resolver returns | SPS "draws one single-part prop per primitive…" and "draws a multi-part prop as one mesh per part…" (consumer: `buildStageSceneGraph` → prop meshes) | PASS |
| Every unknown shape is reported at once | PSS "reports every unknown shape in one error and leaves the world unchanged"; SD "collects every miss with stage, prop and kitbash ids" | PASS |
| An invalid library rejects the launch | PSS "rejects an invalid library by key and leaves the world unchanged" and the `it.each` over null, `__proto__` and a non-token key | PASS |
| A rejected launch leaves the world unchanged | PSS "reports every unknown shape…", "checks shapes before the stage floor" | PASS |
| The proving-slice launch passes | PSS "accepts the proving launch and resolves the yard door to its box"; SH "gives every stage prop a frozen shape entry and leaves the prop surface to the shape"; manual run 3 page load | PASS |

## chiaroscuro-stage-and-kitbash-renderer

| Scenario | Evidence | Result |
| --- | --- | --- |
| Shared stage-paint materials and lighting | CSR "builds a Three.js stage scene graph…" (`FogExp2`, god-ray), "synchronizes RenderFrame…" (shared ramp reused); SRC "keeps the shared ramp through dispose and sweep" | PASS |
| Authored motifs and custom fallback | CSR "builds a Three.js stage scene graph…" (all six motifs plus `custom_future_motif` indexed) | PASS |
| Character posture and wardrobe slots | CSR "builds a Three.js stage scene graph…" (headgear, cloak, held props, drone, `spinePitchRadians`) | PASS |
| Every generated object has a semantic address | CSR "builds a Three.js stage scene graph…"; SPS multi-part test (each part mesh resolves to the prop id) | PASS |
| Building a stage scene graph with semanticId-tagged wall motifs, god-rays, and character kitbash parts | CSR "builds a Three.js stage scene graph…" (bodies attach on the first frame) | PASS |
| Props are drawn from their shape descriptor | SPS "draws one single-part prop per primitive with its dimensions, tessellation, offset and surface" | PASS |
| A multi-part prop draws one mesh per part | SPS "draws a multi-part prop as one mesh per part in order…" | PASS |
| A portal prop is posed by its hinge, not by its shape kind | SPS "poses a portal box by its hinge yaw while drawing the entry box" | PASS |
| An unresolved shape fails the build loudly | SPS "throws naming the stage, prop and kitbashId when a shape is missing" | PASS |
| Synchronizing RenderFrame transforms and disposing rebuilt scene graphs without memory leaks | CSR "synchronizes RenderFrame camera, fog, entity/prop transforms…" | PASS |
| Shared resources survive a stage swap | SRC "keeps shared resources through a swap, disposes stage-only ones once, and returns to the resident size" | PASS |
| A graph built without a shared cache cleans up by itself | CSR "synchronizes RenderFrame…" (private-cache dispose fires once); SRC "disposes god-ray resources once with a private cache" | PASS |
| The legacy root dispose path does not destroy shared resources | SRC "never destroys shared resources through the legacy scene-root dispose", "never destroys cache resources through a sub-root, and reaches the graph through a copy" | PASS |
| Equal shapes share one geometry | SRC "shares one geometry and material between equal shapes" | PASS |
| Repeated use in one graph is released fully | SRC "releases repeated use fully, and a second dispose has no further effect" | PASS |
| The cache returns to the resident stage's size after a swap | SRC "keeps shared resources through a swap…" (`size()` equals a B-only cache) | PASS |
| A different theme does not reuse materials | SRC "gives a different theme its own materials" | PASS |
| A throwing build leaves the cache unchanged | SRC "rolls back a build that throws after acquiring resources" | PASS |
| God-ray resources are cached and released | SRC "disposes god-ray resources once with a private cache" | PASS |
| Highlight touches only the selected object | SRC "highlights only the selected prop and restores its base material" | PASS |
| A selected wall does not light its motifs | SRC "lights a selected wall without its motifs, and never touches a god-ray cone" | PASS |
| God-ray cones are never highlighted | SRC "lights a selected wall without its motifs, and never touches a god-ray cone" | PASS |
| A stale selection id is tolerated | SRC "tolerates a stale selected id" | PASS |
| A body that attaches while selected is highlighted | PDB "highlights a body that attaches while selected", "highlights a body that attaches while hovered", "restores the highlight on a detached body when the selection clears, and re-highlights on return" | PASS |
| A disposal while selected leaves no live variant | SRC "disposes every highlight variant when a graph is disposed while selected" | PASS |
| Desaturation is applied once per change | SRC "recolours and walks the tree only when desaturation, selection or hover change", "keeps shared material colour right for two graphs on one cache, and settles when they agree" | PASS |
| An unchanged frame allocates no materials | SRC "recolours and walks the tree only when…" (no `setHSL`, `traverse` or `Material.clone`; cache size unchanged) | PASS |

## play-shell

| Scenario | Evidence | Result |
| --- | --- | --- |
| Only campaign surface and entry | SDoc "keeps a single html entry pointed at the campaign page", "stacks viewport, diegetic, and dev-hud, with one canvas and an empty diegetic layer" | PASS |
| Pack-independent launch contract | PSS "adopts the stage registered for a non-proving-slice space", "does not name a content pack or an exemplar place or character" | PASS |
| Initial proving content | SH "registers the yard, the chambers, the open door, and exactly two characters"; PSS "accepts the proving launch…" | PASS |
| A second pack can drive the same session | PSS "adopts the stage registered for a non-proving-slice space" | PASS |
| A later surface uses this page | SDoc "rejects a second stage panel and keeps the first"; PI tests attach the readout, lab and stage status to the `stage` panel; SR "writes stage status to its own live region, apart from play status" | PASS |
| The proving slice is the first page load | SH "gives every pack character a visual with the same id and resolves both stages"; manual run 3 (loads normally) | PASS |
| Domain and application stay pack-free | PSS "does not name a content pack…"; SH "keeps the Highglass ids out of domain and application source"; SLB | PASS |
| Frame stepping order and count | SR "holds the boot stage while it warms, ticking and applying once per frame without drawing"; BMFL "passes a wall-clock hitch through startCampaignFrameLoop into capped tick substeps" | PASS |
| Registered stage rendering | SR "draws and sweeps once the warm-up resolves" (`stepCampaignFrame` draws only when `canDraw()`); PSS "draws entities and props around the space origin and keeps authored height" | PASS |
| Resident stage replacement and retention | SR "ignores a superseded warm-up and sweeps only when the current one settles", "swaps on a room change in the frame step…"; SRC "keeps shared resources through a swap…"; PSS "keeps the resident stage and reports missing_stage for an unregistered space" | PASS |
| Frame-loop exclusions and pixel ratio | SDoc "caps the renderer pixel ratio at 1 and reads reduced motion from the media query" | PASS |
| An open door swaps the resident stage | PSS "swaps to the yard stage after an open door and keeps the chambers stage when the door is barred"; PI "walks the proving operative to a connected-room command and swaps the stage" | PASS |
| A large frame delta still steps once | PSC "feeds a large hitch through one tick with capped catch-up substeps"; BMFL | PASS |
| A paused frame still steps once | PSC "calls tick once on a paused frame without kinematic substeps or dispatching" | PASS |
| An unpaused registered space is drawn | SR "draws and sweeps once the warm-up resolves", "holds the boot stage while it warms…" | PASS |
| A high device pixel ratio is capped | SDoc "caps the renderer pixel ratio at 1…" | PASS |
| A pose with no visual is skipped | CSR "does not create a mesh for a pose with no matching visual" | PASS |
| Both proving-slice characters have a visual | SH "gives every pack character a visual with the same id and resolves both stages" | PASS |
| A visual with no pose builds no body | PDB "builds no body up front and only the posed body on the first frame" | PASS |
| Authored movement and portal requests | PI "updates a portal from a pointer hit…", "adds the space origin to a stage-local floor hit"; PSC "ignores a distant floor point and moves to the nearest in-range waypoint" | PASS |
| Waypoint commands and status vocabulary | PI "lists a text command for every waypoint in the active space"; RPL "lists the focus space waypoints, then each connected space in authored order" | PASS |
| A connected-room command changes the stage | PI "walks the proving operative to a connected-room command and swaps the stage"; manual run 3 (room changes from the page) | PASS |
| Paused commands and raycast gating | PI "shows paused for a waypoint command and does not dispatch", "updates a portal from a pointer hit and does not raycast the floor or portal while paused" | PASS |
| Pause and free-cam controls | PI "pauses on F3, toggles lab on backtick, and free-cam keys require lab mode" | PASS |
| A barred door does not change space | PSS "swaps to the yard stage after an open door and keeps the chambers stage when the door is barred"; SH "refuses the yard crossing when the door is barred" | PASS |
| A paused click does not move | PI "updates a portal from a pointer hit and does not raycast the floor or portal while paused" | PASS |
| A distant floor click is not a move | PSC "ignores a distant floor point and moves to the nearest in-range waypoint" | PASS |
| A nearby floor click selects the waypoint | PSC "ignores a distant floor point and moves to the nearest in-range waypoint" | PASS |
| A portal click requests a state | PI "updates a portal from a pointer hit…" | PASS |
| An unknown prop is not a portal change | PSC "reports unknown_prop and does not change a prop" | PASS |
| Pause de-anchors without moving the body | PSC "couples lab mode to freeze and de-anchored camera…", "forwards reduced motion and leaves the body in place when the camera offset changes" | PASS |
| Status is text | PI "shows paused for a waypoint command and does not dispatch", "shows missing_stage when the focus space has no stage" | PASS |
| Request status is recomputed per call | PSC "refreshes status when a portal succeeds after a blocked move" | PASS |
| Old intervals leave the window | FR "drops intervals older than the window and keeps the peak" | PASS |
| Reset clears the peak | FR "clears the peak on reset"; PI "writes the dev frame readout as text and resets its peak from the command" | PASS |
| The readout is text and throttled | FR "publishes text with intervals, program counts and the room change, at most four times a second", "throttles changed text, skips unchanged text and reads programs only when allowed" | PASS |
| Invalid intervals are ignored | FR "ignores non-finite and negative intervals" | PASS |
| The gap after a hidden page is ignored | FR "skips the interval after the page was hidden", "marks the room change next frame unknown when that interval is skipped" | PASS |
| A recompiled program is counted as created | FR "counts created programs from the highest id seen, including released ones"; manual runs 2 and 3 | PASS |
| A room change is timed | FR "times a room change from its frame work and the next recorded interval"; SR "swaps on a room change in the frame step…" (`roomChangeWorkMs`); manual run 3 | PASS |
| An entity in another space is omitted | RFB "poses only entities in the drawn stage space, in id order" | PASS |
| An entity that enters the drawn space appears | PSS "swaps to the yard stage after an open door…" (walker's stage-local pose in the arrival frame) | PASS |
| A departing body is detached | PDB "detaches a departing body without disposing anything, and reuses its group on return" | PASS |
| A returning body reuses its group | PDB "detaches a departing body…" | PASS |
| A body that first appears while desaturated matches the stage | PDB "colours a body first appearing in lab desaturation like the rest of the stage" | PASS |
| Drawing waits for warm-up | SR "holds the boot stage while it warms, ticking and applying once per frame without drawing" | PASS |
| The boot stage is warmed too | SR "holds the boot stage while it warms…" | PASS |
| Warm-up settles and drawing resumes | SR "draws and sweeps once the warm-up resolves" | PASS |
| A failed warm-up still draws | SR "draws with one report after a rejected warm-up", "draws with one report after a warm-up that throws synchronously" | PASS |
| A slow warm-up is bounded | SR "draws after the hold limit with one sweep and one report, and ignores the late settlement", "never charges the interval before a swap to the hold…" | PASS |
| A late settlement after a timeout is ignored | SR "draws after the hold limit…" | PASS |
| A superseded warm-up is ignored | SR "ignores a superseded warm-up and sweeps only when the current one settles" | PASS |
| Pointer raycasts do nothing while holding | SR "keeps raycasts inert while holding by exposing no drawable graph" (`drawableGraph`, the helper the page's raycast closures read) | PASS |
| A failing stage build is not retried every frame | SR "leaves no graph after a build throw, reports once, and retries only a different stage", "swaps on a room change in the frame step and keeps the failed stage latched" | PASS |
| Stage status is a dedicated live region | SR "writes stage status to its own live region, apart from play status", "clears the stage status when a new swap starts" | PASS |

## Limits

- `renderer.compileAsync` and the real WebGL draw run only in the browser. The warm-up's effect on hitches is evidenced manually (run 3), not by Vitest.
- `browserMain.ts` wiring (shared cache, raycast closures reading `drawableGraph`, status region creation) is exercised by the page and run 3, not by a test that boots `bootCampaignPage`.
