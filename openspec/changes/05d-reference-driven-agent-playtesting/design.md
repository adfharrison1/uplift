# Design

## Context

See proposal.md, Why. Facts this design relies on, checked on 2 Dec 2026. The proposal audits confirmed or corrected each one (finding-inventory.md).

- **Exploration revalidation.**
  - **Roadmap:** the predecessor (`05d-locomotion-footprint`) is archived, and the successor (`05d-arrival-hold-readability`) still depends on this row.
  - **Inspector mirror:** the shipped `StageInspectorDomMirror` publishes `globalThis.__UPLIFT_STAGE_INSPECTOR__`, which is not gated to development builds (`StageInspectorDomMirror.ts:260`).
  - **Frame readout:** `frameReadout.ts` tracks intervals over a `5000` ms window in a `2048`-entry ring.
  - **Root AGENTS:** `AGENTS.md` stands at 1,049 of its 1,050-word ceiling. `docs_truth.test.ts` requires every `.agents/skills/<name>` to be linked from it, but checks only the `root-and-branch-review` `.claude/skills` link.
  - **Config context:** `openspec/config.yaml` says "Root AGENTS links all ten workflows".
- **Page.**
  - `bootCampaignPage` is synchronous and is called at module bottom (`browserMain.ts:130`, `:652`).
  - The renderer has `antialias: false`, and its pixel ratio is capped at `1` (`browserMain.ts:138`, `shellDocument.ts:24`). On a Retina display the canvas is CSS-upscaled.
  - The page stacks `viewport`, `diegetic` and `dev-hud` layers (`shellDocument.ts:8`), so a page screenshot includes the HUD.
  - `createStageResidency` keeps a private `token` that also moves on warm timeout. Camera matrices update only on `renderer.render`, which does not run while warming.
- **Types.** `tsconfig.json` has `"types": ["node"]`, and there is no `vite/client` reference, so `import.meta.env` does not typecheck today.
- **Rendering.**
  - Every stage surface is a `MeshToonMaterial` with the shared three-band ramp.
  - Lights are ambient, one directional key and point lights, with intensities authored for that ramp (`ChiaroscuroStageRenderer.ts:188-197`, `:290`).
  - There is no custom GLSL in `src/`.
- **Tools on the owner's machine:**
  - **Playwright:** the global `playwright` reports 1.65.1. `playwright cli` offers sessions (`-s=`), `open` (headless by default, with `--headed` and `--browser`), `close`, `keydown`/`keyup`, `eval`, `screenshot [target]`, `console`, `route`, `video-*`, `tracing-*`, `install-browser`, `install --skills`, `kill-all`, `--json` and `--raw`. `list` lists sessions, not browsers.
  - **Missing:** no browser is cached under `~/Library/Caches/ms-playwright`, and `ffmpeg` and `ffprobe` are absent.
  - **GPUs:** Intel UHD 630 and AMD Radeon Pro 5300M, with automatic switching.
- **External sources:**
  - **CloudAI-X `threejs-skills`:** MIT, 12 skills, targets r186.
  - **`gokayfem/shader-skills`:** MIT.
  - **GLSL Lab:** catalogue from 29 Nov 2026 of `gokayfem/glsl-studies` (MIT at the repository level). Its profiles come from an Apple M6, and some files credit third-party hashes. Licences per file have not been checked.
- **Owner decisions this session:**
  - **O-01:** the owner judges rounds.
  - **O-02:** the base style is unconfirmed, and round one compares base looks.
  - **O-03:** shader-skills is credited as a pattern, GLSL Lab is a reference only, and there is no GLSL or texture pipeline.
  - **O-04:** fold the inbox entry and the base-look round into this proposal.

## Goals / Non-Goals

**Goals:**

- **Collision checks:** agents can check, with real movement, that what blocks matches what is drawn, and that doors behave as authored.

- **Judgement:** the owner judges the look on pictures that match what they see. Agents do the labour, and instruments cover what an agent's eye misses.
- **Fairness and reproducibility:** variants are fair, and every pick can be rebuilt from its patch.
- **Isolation:** one development-only read-only observation surface that later systems extend.
- **Offline verification:** every new script is testable offline with fakes. Real tools run only at checkpoints.

**Non-Goals:** see proposal.md, Non-goals. The contract does not replace the stage inspector. Frame timing is a smoke signal, not a GPU budget: true headroom measurement waits for the `gpuTimer` capability.

## Decisions

### D1. One skill with four workflows (departure from the exploration, for owner sign-off)

`.agents/skills/uplift-playtest/SKILL.md` routes requests to `references/study.md`, `play.md`, `prototype.md` and `judge.md`. Shared material lives beside them:

- `references/guides/` holds the four diagnostic guides;
- `references/maintenance-matrix.yaml` holds the matrix;
- `references/routing-cases.yaml` holds the positive and near-miss routing prompts.

A `.claude/skills/uplift-playtest` symlink matches the existing pattern.

The exploration proposed three skills. The real reason for one is routing. With three sibling skills, choosing between "study", "show" and "try" depends on description matching alone, and the near-miss failure (a show request that edits files) sits exactly between siblings. One skill states its routing table and checks it against `routing-cases.yaml`. The root AGENTS budget is a secondary reason.

The root AGENTS trim is its own documentation task (5.1), under the document-integrity procedure, before the skill and its link land (5.2).

### D2. Contract module, adapters, install site and production stripping

`src/interfaces/composition/agentPlaytestContract.ts` holds both:

- a pure core, `createAgentPlaytestContract(ports)`;
- an adapter factory, `createAgentPlaytestPorts({ session, coordinator, residency, drawnGraph, camera, renderer, frameReadout, launch })`. It is unit-testable with the existing session and residency fixtures.

**Install.** `browserMain.ts` passes the handles it already holds inside:

```ts
if (import.meta.env.DEV) {
  void import('./agentPlaytestContract.js')
    .then((m) => m.installAgentPlaytestContract(globalThis, m.createAgentPlaytestPorts(handles)))
    .catch((error: unknown) => recordContractLoadFailure(error));
}
```

`bootCampaignPage` stays synchronous. A rejected import goes to the existing telemetry sink and never reaches the frame loop. The global appears a few frames after boot, so consumers poll for it with a timeout.

**Typing.** `src/interfaces/vite-env.d.ts` declares `interface ImportMeta { readonly env: { readonly DEV: boolean } }`. That is the minimal augmentation, and it avoids pulling in all of `vite/client`.

**Stripping.** Vite replaces `import.meta.env.DEV` with `false` and drops the chunk. `tests/architecture/playtest_boundary.test.ts` asserts four things, scoped to `src/`:

- only `agentPlaytestContract.ts` contains `__UPLIFT_AGENT_PLAYTEST__`;
- the only import of the module is one dynamic `import()` inside an `import.meta.env.DEV` block in `browserMain.ts`;
- the module has no top-level statement touching `globalThis`;
- `vite-env.d.ts` declares only `DEV`.

Task 2.3 also runs `npm run build` and searches `dist/` once as evidence.

*Alternatives:*
- Extending `__UPLIFT_STAGE_INSPECTOR__` was rejected. It is not gated to development, it carries mutators, and its snapshot is rebuilt eagerly.
- A Vite plugin was rejected as unnecessary.

**Identities and positions.**
- **Props:** `semanticId`, `kitbashId` and the prop id.
- **Entities:** root semantic id, `characterId` and entity id. Their uniqueness within a resident stage is asserted by a contract test.
- **Lights:** semantic id, light kind and blueprint light id.
- **Pack:** the launch pack id.

Positions are world coordinates, with the resident space origin reported.

**Collision geometry and doors (owner request O-06).**

**Domain helper.** `DirectLocomotion.ts` exports a pure `placeCollisionFootprint(blocker, props)`. It returns the placed shape:

- `kind`;
- the world ground `centre` after offset, yaw and the current hinge rotation;
- `halfExtents` or `radius`;
- the effective `yaw`.

Implementation note (task 2.1): the domain fields are `center`, `halfExtents` or `radius`, and `yawRadians`, matching the movement limit types so the placed rectangle is the limit object itself. The placed shape carries no `propId`; `getPlacedCollisionFootprints` adds `propId` and `partIndex` and returns copies. Yaw is in radians, and local +X maps to world `(cos yaw, -sin yaw)` on XZ. The contract (task 2.3) and the probe's local-frame transform (D12) use these names and this convention.

The extents come straight from the stored blocker. That blocker already includes the `0.03` m slop (`DirectGeometry.ts:86-99`), so the slop is counted once. The body-radius inflation that the movement step adds to circles is not included.

`blockerLimit` is refactored to take this object and add the inflation, so movement and report share one placement. The helper returns the object `blockerLimit` needs, with no extra copy.

**Session accessors.** `PlaySession` gains:

- `getPlacedCollisionFootprints(spaceId)`: every blocker of the space, door leaves included, mapped through the helper with the current world props, with `partIndex` from the blocker's position in the prop's parts;
- `getWalkableFloor(spaceId)`: the floor bounds, already inset by the body radius and documented as such.

**Queries.**

- **`footprints`:** pages records ordered by `(propId, partIndex)`, with the cursor `{stageId, generation, propId, partIndex}`. `propId` equals a prop record's placement id.
- **`doors`:** pages by `propId`. Each record carries the portal state from world state, and the target space and waypoint from the registered prop blueprint (`portalTargetSpaceId`, `portalTargetWaypointId`, through `coordinator.getRegistry()`).

  Implementation note (task 2.4): a portal blueprint is authored on one side, so the record names the far side from the resident room, which is where crossing lands. That is the blueprint target when the resident room is the authored space, otherwise the blueprint's own space and waypoint. A blueprint missing either target id links nothing in movement and reports no target; a blueprint matching neither side reports none.
- **Summary:** adds the inset floor and the body radius.

**Drawn extents.** Each prop record carries `parts[]`, joined to footprints by `partIndex`. The renderer builds one mesh per shape part in order, and a contract test checks that mapping. Each part has:

- `drawnExtent`: the world XZ minimum and maximum of the part mesh's position attribute, transformed by its existing `matrixWorld`;
- `heightRange`: the world Y minimum and maximum, computed the same way;
- `drawnTick`: the tick the renderer last drew.

Transforming the vertices themselves, at most a few dozen per part, is exact under yaw. Transforming a bounding box is not.

When the stage is warming, or `drawnTick` is behind the simulation tick, the drawn fields are null. `browserMain` records `drawnTick` after each `renderer.render`. Entity records carry the body's drawn `heightRange` the same way.

Implementation note (task 2.3): `worldTick` advances only with discrete effects, so bodies move every fixed step without a tick. `browserMain` therefore records the drawn `RenderFrame` and residency generation, and drawn fields are reported only while that frame's `worldTick` and `elapsedSimulationSeconds` equal the world's and the generation is current. A door change dispatches without a tick, so a portal prop's drawn fields also require its drawn portal state to equal the world's. The summary reports `simulationSeconds` beside `tick`. Stage blueprints author prop positions in the world frame; light positions are drawn as authored inside the stage-local scene, so a light's world position adds the stage origin. Part records come from the shape library, so they exist (with null drawn fields) before the first draw.

Implementation note (task 2.3 review): further deviations from this section, recorded so later tasks build on the shipped contract.
- **Freshness:** drawn readings also require the session view settings recorded at the last draw (focus, zoom, lab mode, free-cam offset, focus override) to equal the current ones. `browserMain` records drawn frames with an exported `createDrawnFrameRecorder`, only in development builds, and part and entity records carry `drawnSeconds` beside `drawnTick`.
- **Stage consistency:** every list follows the stage the residency holds (through a `stages` handle), not the session's resident stage, so a cursor's generation and the records always describe one stage.
- **Cursor:** base64 of `{q, s, g, k}` (query, stage id, generation, sort key), validated by hand as untrusted input; a cursor for another query is malformed. Sort keys break ties with the record's own id (entities by semantic id then entity id, props and lights by semantic id then their id, footprints by prop id then part index, doors by prop id).
- **Errors:** a throwing port, a malformed record or a non-finite number gives `port_failed`; a `null` request is accepted, and only a string cursor is echoed.
- **Handles:** `packId`, `theme`, `shapes`, `stages`, `session`, `coordinator`, `residency`, `drawnGraph`, `drawn`, `canvas`, `renderer`, `frameReadout`; the camera comes from the drawn graph. Installation goes through an exported `loadAgentPlaytestContract(load, install, onFailure)` inside the DEV block.
- **Frame timing:** a hidden GPU string (extension missing) is also flagged `unrepresentative`.
- **Screen rectangles:** null when the geometry crosses the camera plane.

**Probe prerequisite (task 2.5).** The world `drawnExtent` above remains a useful AABB, but its empty corners are not actual mesh vertices. Add `drawnFootprintBounds` to each part as a constant-sized reading:

```ts
drawnFootprintBounds: {
  center: readonly [number, number]; // world XZ placed footprint centre
  yawRadians: number;              // the placed footprint's effective yaw
  minX: number; maxX: number;      // signed actual-vertex coordinates in that frame
  minZ: number; maxZ: number;
  maxRadius: number;               // maximum actual XZ vertex distance from centre
} | null;
```

Accumulate these values directly in the existing transformed-vertex query scan, including stage origin in world coordinates. Do not inverse-transform world AABB corners, reconstruct an authored mesh or return renderer objects. The basis must match the placed footprint joined by prop id and part index, including a door's current hinge state. Missing corresponding footprint or missing/stale drawing yields null for this new field; do not fabricate a zero-size bound. Preserve existing AABB/height readings and all current tick, simulation-time, generation, door and view freshness gates. Results remain finite, fresh frozen copies; measurements add constant output size and O(vertices) query work, with no new per-frame work. The probe, not the contract, adds the drawing slop and decides containment.

Add nullable `controlYawDegrees` to the summary. It comes from the valid recorded drawn render frame's `camera.controlYawDegrees`, which browserMain retains for the next input frame, rather than the spring-smoothed camera position/target. Withhold it when there is no current matching drawn frame. It is unavailable evidence, not an assumed zero heading. Release movement keys between feedback corrections so the input can latch a changed yaw. This is an additive contract extension: preserve current fields, capability keys and major version, with regression coverage for existing clients.

Task 2.5 adds `movement_keys: { forward, back, left, right }` to the matrix controls surface. Values are CLI key names validated against the real `DEFAULT_ACTION_TABLE` bindings; retain `movement_key` for smoke and require it to equal `movement_keys.forward`. Initial schema/source validation must reject missing, duplicate, wrong-action or smoke-disagreeing mappings. Full matrix reference governance remains in 4.4. Implementation note (task 2.5): shipped as described. `VertexBounds` takes an optional footprint frame (centre, yaw, stage origin) and accumulates the local extrema and radius in its existing per-point scan; `props()` looks footprints up by prop id and part index only while a current draw exists. `controlYawDegrees` is null exactly when `camera` is null. The probe itself remains task 4.3.

**Projection.** `project()` returns null unless `residency.canDraw()` is true and the drawn graph is current. It uses the drawn camera's existing `matrixWorldInverse` and `projectionMatrix`, and the objects' existing `matrixWorld` with geometry bounds that are already computed. It never calls `updateMatrixWorld`, `Box3.setFromObject` or `computeBoundingBox`. A part without precomputed bounds falls back to its world position as a point rectangle.

Rectangles are canvas CSS pixels. The summary's renderer pixel ratio and drawing-buffer size let `analyse` convert them exactly.

**Pagination.**
- `createStageResidency` gains `generation()`, which increments only in `swap`.
- The cursor is base64 of `{stageId, generation, lastSemanticId}`, parsed with a Zod schema as untrusted input.
- Errors are `{ error: 'stale_cursor' | 'malformed_cursor', cursor }`. The limit is clamped to `[1, 64]`.
- Ordering uses `<` on strings, which is a code-unit comparison.

**Plain data.** Results are built fresh, frozen and structured-cloneable. A test round-trips them through `structuredClone`.

**Capabilities.** A frozen record of `{ available, reason? }`: `summary`, `entities`, `props`, `lights`, `footprints`, `doors`, `frameTiming`, `fixtureSelection`, `manualStepping`, `inputReplay`, `recentEvents`, `traceCorrelation`, `debugViews` and `gpuTimer`. Adding a key is a minor change. Removing or retyping one bumps `version`. The contract's TypeScript types are exported for tests and documented in the interfaces guides.

**Trust.** Any same-origin script can call the methods. That is acceptable for a development build because they only read.

### D3. Frame timing distribution and cost

`frameReadout.ts` gains `windowStats()`. On call it:

- copies the `count` live entries out of the ring, starting from `head` and wrapping, into a reused `Float64Array(2048)`;
- sorts `subarray(0, count)`;
- returns `{ samples, medianMs, p95Ms, maxMs }`.

The median is element `floor((n−1)/2)`, the lower middle. The 95th percentile is element `ceil(0.95·n)−1`. An empty window gives `samples: 0` and null statistics.

The HUD adds `p50`/`p95`. Draw calls and triangles come from `renderer.info.render` at call time.

The contract re-reads `WEBGL_debug_renderer_info` on every timing call, because the GPU can switch. It sets `unrepresentative: true` when the string matches `SwiftShader`, `llvmpipe` or `Software`, or when the extension is missing.

**Timing protocol** (judge and play workflows):
1. Headed Chrome or Chromium in the foreground.
2. No captures, video or tracing during the window.
3. Discard the first window after load.
4. Settle for `5` s, then read when the window holds at least `250` samples.

Intervals expose missed frames only. The proposal states this limit, and `gpuTimer` stays unavailable.

### D4. Analysis tooling

`scripts/playtest/analysis-core.mjs` holds pure functions on `{width, height, data: Uint8Array}`.

**Scale.** All lightness is Oklab `L`, which is perceptual. Equal bands on linear luminance would push a chiaroscuro frame into one band.

**Readings:**
- **Histogram and spread:** a `64`-bin histogram, with the median and the 10th and 90th percentiles.
- **Value bands:** occupancy of `N` equal `L` bands (default `5`, range `2..10`, with `3` also always reported), and the count of bands over `2 %`.
- **Figure-to-ground:** for each rectangle, the median `L` inside it against a surround ring of `50 %` margin. The ring is clipped to the frame and excludes the other rectangles. The reading is `ΔL`, labelled descriptive.
- **Dominant colours:** Oklab bins of `0.04`, the top `8` by count, each with its nearest palette role and `ΔE_ok`. The histogram uses every pixel up to `4` megapixels and a stride beyond that.
- **Tiers and reserved hues (optional):** tier occupancy inside the supplied tier rectangles, and the count of pixels outside the signal rectangles within the hue tolerance of a reserved hue. `05d-arrival-hold-readability` consumes these.
- **Uniform:** all pixels are equal.
- **Blank:** `≥ 99 %` of pixels have `L` below the blank threshold.
- **Flat:** the standard deviation of `L` is below the flat threshold.

**Thresholds.** Task 3.1 calibrates the blank and flat thresholds on canvas captures of all three shipped rooms. It records the room values and sets each threshold at half the lowest shipped value. The calibration captures stay in the task evidence.

**Accessibility views.** `simulateCvd(frame, 'deutan' | 'protan')` uses the Machado 2009 severity-1.0 matrices in linear RGB. `greyscale(frame)` keeps Oklab `L` only. The sheet builder uses both.

**Inputs.** The palette is optional; without it, dominant colours carry no roles. `ignore` rectangles are excluded from every reading.

**Wrapper.** `scripts/playtest/analyse.mjs`:
- probes the image with `ffprobe`, under the D6 input rules;
- refuses frames over `16` megapixels;
- decodes to `rgb24` on a pipe;
- reads a JSON input of palette, rectangles, scale, tiers and hues;
- writes the report through a temporary file and rename.

Malformed input gives exit `2`, a missing tool exit `3`, and neither writes a report.

### D5. Judge rounds, fairness and the sheet

`scripts/playtest/judge-sheet.mjs` builds a round in steps:

1. **Round file.** It takes a round JSON containing scenario, pose, capture parameters and variants with their captures, sidecars and patches.
2. **Sidecar check.** It rejects a capture whose sidecar shows warming, lab mode, or a pose outside tolerance: position `0.01` m, yaw `0.5°`, camera position `0.01` m.
3. **Fairness check.** It compares each challenger's median and 10th/90th percentile `L` to the incumbent's. The default tolerance is `0.05`. A challenger outside it is listed for retuning.
4. **Shuffle.** It draws the seed with `crypto.randomInt` and writes the seed and order to the round file before any sheet exists.
5. **Sheet.** It writes `sheet.html` and assets under `.playtest/rounds/<id>/`, as a self-contained, offline HTML page with no external requests:
   - **Grid:** one scenario, at most four variants in a `2×2` grid, sized from the owner's stated screen size, recorded once.
   - **Variants:** each image links to its full-size capture and 1:1 crops.
   - **Views:** greyscale, deutan and protan toggles.
   - **Labels:** neutral letters only. Readings and descriptions are in a `details` fold, written only by `judge-sheet reveal` after the pick.
6. **Reveal.** `judge-sheet reveal <round> <letter|none> --words-file <path>` records the pick. It copies the owner's words byte-for-byte from the file the agent writes from the owner's message. It then writes the reveal fold and, on a letter, the look-library entry draft.

The agent opens the sheet with `open` (macOS) and asks the owner for a letter and a phrase. At the first round it also asks once whether any visual condition should shape the sheets, and records the answer in `design/look-library.md`.

**Capture protocol.**
1. Load the scenario, walk to the pose with real input, and pause with `P`.
2. Read `summary()` and save it as the sidecar.
3. Capture with `playwright cli screenshot canvas --hires`, in a session opened `--headed --config .playtest/cli.config.json`. That config sets the context's `deviceScaleFactor` to the owner's display factor (`2` on the MacBook's Retina panel), so the picture has the CSS upscale the owner sees. The doctor confirms that the config key is honoured.
4. Use the same antialias and pixel-ratio settings for every variant, and record them.
5. Take three captures, reloading between them, and keep the one with the median `L`.

**Base-look round (task 6.1).** One scenario: the yard from the gameplay camera. The record hall is an optional second sheet. Variants:

- the shipped three-band toon (incumbent);
- a softer five-band toon ramp;
- smooth `MeshStandardMaterial` with lights retuned to the incumbent's distribution (intensity, decay, ambient and exposure, with the parameters recorded);
- the same smooth shading with a procedural surface `DataTexture` written in the throwaway edit, inspired by a `wear` or `construction` study whose file licence was checked. No external pixels or code are copied.

Owner-named options go on a further sheet. The incumbent endorsement question is asked first ("treat the current look as endorsed, or open?"), and the answer is recorded.

**Attribution round (task 6.2).** After a bundle pick, one variable of the picked bundle (shading model, ramp or surface) changes against the incumbent. The entry's `preference_kind` becomes `stated_requirement` only when the owner says so in their words.

**Follow-up rounds.** `judge.md` lists them, single-variable, run on request: tone mapping, fog density, key and rim light, outline, and antialiasing on or off at measured cost. It also covers a target still from a real game, which the owner nominates, studied privately and never committed.

### D6. Media helper input rules

`scripts/playtest/media.mjs` and `analyse.mjs` share these input rules:

- resolve to an absolute path and require a regular file (`lstat`);
- refuse a leading `-` and any `scheme:` prefix;
- pass the input as `file:<abs>` with `-protocol_whitelist file`;
- refuse an output path equal to the source or inside the source's directory when names collide;
- never pass `-y`. Outputs go to a fresh directory under `.playtest/`.

**Overlays.** `drawtext` text is generated only from `HH:MM:SS.mmm` timestamps and variant letters. Filenames never enter filter graphs.

**Caps.** At most `48` sampled frames and at most `120` s per excerpt. The actual start and duration of an excerpt come from ffprobe after a keyframe `-c copy` cut.

**Errors.** A missing tool gives exit `3`, with a pointer to `README.md#agent-playtesting-tools`.

*Alternative:* decoding in the browser was rejected, because it couples analysis to a live page and cannot handle clip frames.

Implementation note (tasks 3.1 and 3.2):
- **Commands:** `playtest:media` has three subcommands: `probe`, `frames` (`--count`, default 12 and at most 48; `--stamp`, `--letter`; `--out`) and `excerpt` (`--start`, `--duration`; `--out`). Each writes `manifest.json` into a fresh folder under `.playtest/`, and removes that folder on failure.
- **Reading:** sources are confined to the checked file by `-protocol_whitelist file` plus a container `-format_whitelist`, which blocks HLS and concat lists. Names containing `%` are refused. `playtest:analyse` instead feeds the hashed image bytes on stdin (`image2pipe`).
- **Colour:** both tools refuse tags that are not sRGB-compatible (HDR transfers, BT.2020, Display P3 and others), because they convert only the YUV matrix and range. Untagged video is read as BT.709 from 720 lines up and BT.601 below.
- **Overlays:** the Homebrew `ffmpeg` has no `drawtext`, so stamping fails closed with exit 3. Timestamps also appear in each manifest.
- **Sampling:** it uses the video stream's duration, maps the picture stream (never cover art), checks that every frame file exists, and runs scene detection on a 320-pixel-wide copy. A timeout leaves the cuts unknown rather than failing the run.

### D7. Doctor and smoke

**`doctor.mjs`.** Injected `run` and `exists`. Task 4.2 follows the skill prerequisites 5.1–5.3: 5.2 supplies the repository skill/link and initial matrix configuration. Missing core artifacts still report `incompatible`; ordering does not weaken readiness checks. Full matrix reference validation follows the tools in 4.4.

| Component | Kind | Check |
| --- | --- | --- |
| Playwright | core | `playwright --version`, `playwright cli --help --json` lists the smoke's commands |
| Browser | core | cached path under `~/Library/Caches/ms-playwright/chromium-*` or system Chrome, then an `open --headed`/`close` probe in `--probe` mode |
| Repository skill | core | `SKILL.md` and its link |
| Contract version | core | the module constant equals the matrix `contract_version` |
| FFmpeg, ffprobe | capability | `-version` |
| Media helper | capability | the script exists and its tools are present |
| Specialist skills | capability | each matrix `external_skills` entry in the shared folder `~/.agents/skills`, with the commit compared when a `.git` or stamp file exists |
| Harness links | capability | each linked harness folder the matrix lists holds a symbolic link resolving to the shared copy; a missing or dangling link, a wrong target, or a real folder in its place is `degraded`, never `incompatible` |

Overall result: core failure gives `incompatible` (exit `1`), capability failure gives `degraded` (exit `2`), and otherwise `compatible` (exit `0`).

**`smoke.mjs`.**
1. Probe `127.0.0.1:5173` and refuse if it is occupied. Vite's `strictPort` covers the remaining race, and that failure path is tested.
2. Spawn `vite` `detached: true`, with a `30` s readiness timeout, a `120` s total timeout and `1 MiB` output caps.
3. Open an isolated run-owned session with `playwright cli -s=uplift-smoke open --headed`. Establish and retain ownership of its browser process tree at launch for fallback cleanup; do not reuse an existing session. Add a `route` that fails every request outside `127.0.0.1:5173`, then navigate to the local page only after that block is installed.
4. Poll for the contract for up to `10` s, then read `summary()`.
5. Hold the movement key named in the matrix `controls` surface for `1000` ms with `keydown`/`keyup`.
6. Read the summary again and `screenshot canvas`.
7. Run `analyse` with the contract palette.
8. Page entities with limit `2`, and read `console error`.
9. Assert that focus moved (with no distance asserted), that the frame is not blank, that the pages are consistent, and that there are no console or blocked-request errors.
10. Clean up in `finally` and on signals: request `-s=uplift-smoke close` with a timeout, falling back only to the browser process tree whose ownership this run established at launch. Terminate the run-owned Vite process group with `terminateProcessTree` imported from `scripts/verify.mjs`, then use `list` to confirm the owned session is gone. Preserve unrelated sessions and processes on every path, including failed close and `SIGINT`; escalate owned-process teardown after `500` ms. Never issue global `kill-all`, even with a session flag: installed CLI help describes that command as killing all browser sessions.

**Canary.** The proving pack is both the stable canary and the shipped launch until a second pack or fixture selection exists. Task 6.4 runs smoke once and records the coincidence, rather than running a duplicate. The matrix `canary` field names this smoke run and the routing cases. When `fixtureSelection` ships, the canary becomes a pinned fixture.

### D8. Look library storage

The library has four parts:

- **`design/look-library.md`:** the human guide. It covers the purpose, the owner-only rule, how briefs cite entries, the supersession rule, the owner's stated visual conditions, and an index.
- **`design/look/entries.yaml`:** the canonical data, with entries of the form:

  ```yaml
  - id: look-001
    date: 2026-12-..
    scope: base-look # base-look | lighting | wardrobe | ...
    status: current # current | superseded
    supersedes: null # entry id or null
    preference_kind: preference_among_options # or stated_requirement
    round_kind: bundle # or single_variable
    scenario: { pack, stage, pose }
    build_commit: <sha>
    capture_params: { viewport, device_scale_factor, renderer_pixel_ratio, antialias, gpu }
    shuffle: { seed, order }
    variants:
      - { letter, description, variables: [], params: {}, patch, capture, crops: [], readings }
    owner_pick: B # a letter only; refusals are evidence, not entries
    owner_words: "verbatim"
  ```

- **`design/look/captures/<id>/`:** the captures. Formats are PNG, JPEG or WebP, at most `600 KB` each.
- **`design/look/variants/<id>/<letter>.patch`:** our own code, diffed against `build_commit`.

The total under `design/look/` is at most `25 MB`. When the cap is near, superseded entries' captures move to an archived note, but only on an owner instruction.

Placement is `design/`, which holds planned and owner-directed design. `design/README.md` describes it as distant features, and its wording is widened in task 4.1 under the document-integrity procedure. The library gets:

- a `DESIGN_NOTES.md` status-index row;
- a Where-facts-live row, because owner art-direction picks are a new fact home;
- a line in `design/README.md`.

`tests/architecture/playtest_tooling.test.ts` parses the YAML with the `yaml` devDependency and checks fields, enums, files and sizes. It cannot prove that the words are verbatim. That is guarded by the byte copy in `judge-sheet reveal` and by the reviewers.

### D9. Maintenance matrix and governance

`maintenance-matrix.yaml` is delivered as initial shared configuration with the skill in 5.2, before doctor/smoke use it. Its lightweight data schema is checked there; complete file, command, test and glob resolution remains in 4.4 after 5.3, 4.2 and 4.3 supply their referenced artifacts. Early skill guides explicitly mark unavailable workflows/tools as planned, then their owning tasks update availability.

The matrix holds:

- `contract_version`;
- `external_skills`, each with name, source URL, pinned commit (the Three.js skills at `0e181866f095b5f06d005133876e926515390d95`), harness locations and `required`/`optional`. Harness locations list the shared folder `~/.agents/skills` first, then each linked harness folder (D10);
- `surfaces[]`, each with `id`, `description`, `paths` (globs), `triggers`, `skill_files`, `checks` (npm commands or test files) and `canary`. The `controls` surface also supplies `movement_key`, a real held movement key supported by the shipped browser input; smoke reads this data rather than hard-coding a key. Task 2.5 adds the source-validated four-direction `movement_keys` mapping described in D2 for the probe, while retaining this smoke key.

In task 4.4, `playtest_tooling.test.ts` adds full reference resolution and governance to enforce six rules:

- every file, command and test target resolves;
- every glob matches at least one file;
- every external skill lists the shared folder among its harness locations;
- the root README keeps its `agent-playtesting-tools` section, which skill and tool errors point to;
- every active (non-archive) change's `proposal.md` has an `## Agent workflow impact` section that starts with one of the four classes;
- a change classified `unverified` has no `[x]` task.

This change classifies itself `modified`. The rule also goes into the uplift-review-gates delivery reference (proposal section) and one `openspec/config.yaml` proposal rule.

Task 5.1 changes the config context's "links all ten workflows" to "links every project workflow" and re-measures the context budget before the new skill lands. Task 5.2 points the root README to the matrix for the canonical pin. Task 4.4 adds the proposal rule and delivery-review guidance after all workflow references can resolve. These documentation edits use the document-integrity procedure.

### D10. External specialist skills

The README's agent-playtesting tools section documents these per-machine installs:

- `playwright cli install-browser chromium`;
- `playwright cli install --skills agents --global`, the official Playwright skill layout. No Playwright test configuration is needed, because the workflow uses the CLI only;
- `brew install ffmpeg`;
- six CloudAI-X skills, copied at the commit pinned in the matrix (`0e181866f095b5f06d005133876e926515390d95`), not through the upstream installer: `threejs-materials`, `threejs-lighting`, `threejs-textures`, `threejs-shaders`, `threejs-postprocessing` and `threejs-performance`.

**Any harness (owner request during task 1.1).** The shared folder `~/.agents/skills` holds the only copy, as real folders, because Codex reportedly does not discover symlinked skills there. A harness gets symbolic links only if it reads nothing but its own home folder; today that is Claude Code, through `~/.claude/skills`. Codex and Cursor read the shared folder directly, and Cursor also reads `~/.claude/skills`, so links for them would only duplicate skills. The README's link loop is the reference list of linked harness folders, and the matrix harness locations mirror it. The repository-side rule is the same: project skills live in `.agents/skills`, which Codex and Cursor read, and only Claude Code needs the `.claude/skills` link.

`shader-art-coding` is documented for a future GLSL change but is not installed. Third-party installers run on the owner's machine at the owner's instruction. Pins plus the doctor's commit check catch drift, and checksums are out of scope.

### D12. Collision and bounds probe (owner request O-06)

The probe is a script, so it is repeatable. It has two files:

- `scripts/playtest/probe-core.mjs`: pure functions, fixture-tested;
- `scripts/playtest/probe.mjs`: the driver, using the same `playwright cli` session handling as smoke (task 4.2).

`references/play.md` explains when to run it and how to read its table. The environment-and-props guide frames mismatches.

1. **Numeric pass** (`compareFootprintToMesh`), per part:
   - **Rectangle:** read `drawnFootprintBounds` computed from actual transformed vertices in the footprint's local frame. Check its centre/yaw against the corresponding placed footprint; compare each signed side extremum, plus slop, with the footprint's half-extents. Never transform world-AABB corners as if they were mesh points. Under-size beyond `0.01` m is a finding. Over-size is reported as spare clearance.
   - **Circle:** the footprint is conservative by design. Containment means the actual-vertex `drawnFootprintBounds.maxRadius`, plus slop, is within the footprint radius plus `0.01` m. World-AABB corner radius is not a substitute. A failure is a finding. The spare radius is reported descriptively. An icosahedron's spare radius is expected, and is not a finding.
   - **Height:** a blocking part whose `heightRange.min` is above the operative's drawn height is put in the known overhead-blocking category. The roadmap records this as over-blocking, not as a missing footprint.
   - **Timing:** comparison happens only when the part's `drawnFootprintBounds` and other required drawn fields are non-null (the contract withholds them whenever the drawing lags the simulation, door state, residency or view) and its `drawnTick` and `drawnSeconds` equal the summary's `tick` and `simulationSeconds` read in the same pass. Otherwise the driver waits a frame and retries, up to `10` times. Tick equality alone is not enough: bodies move and doors change without a tick.

The prerequisite is task 2.5. Clean regression cases include a `45°` rectangle with true half-extents `1` and `0.5` m and a unit-radius radial mesh with cardinal extrema. Their actual-vertex readings must fit footprints with `0.03` m slop; fictitious AABB corners would produce false findings. Use exported source constants for footprint slop and maximum movement substep with source-binding checks, summary body radius, and measured unobstructed displacement/simulation-time for walk speed; do not invent these values from screenshots.

2. **Walk pass** (`planApproach`, `contactClearance` and `nearestLimit`), per rectangle face along the part's local axes, or per four world directions for a circle:
   - **Start:** plan a start point `0.8` m out along the face normal, through the face centre within `0.1` m laterally. Reach it by a feedback loop: hold the camera-relative key nearest to the needed heading (use summary `controlYawDegrees` and the matrix `controls.movement_keys`, not smoothed camera position/target; release keys between corrections, and wait/retry when control yaw is unavailable), then re-read the position.
   - **Approach:** turn to face the part, then hold the approach key. Sample the position every frame.
   - **First contact:** the first sample where approach speed falls below `0.1` of the walk speed. Release there.
   - **Measurement:** compute the signed clearance to the footprint with the same formula as `rectangleSignedDistance` (or the distance minus the radius for a circle). The expected value is `0.22` m plus `[0, one sub-step]`. Clipping is exact, so the band is the sub-step, not jitter.
   - **Obstruction:** `nearestLimit` names the closest limit at contact. Another body's disc, the floor edge or a different part makes the approach obstructed.
   - **Unreachable:** a start point that cannot be reached within `5` s is recorded as unreachable.

3. **Door pass.** For each door:
   - click the door's screen rectangle in the player view, the game's own `portal` input, which cycles states in `nextPortalState` order;
   - after each click, wait one drawn frame, read the state, and walk through;
   - a crossing swaps the stage, so restart paging in the new room and walk back.

   `open` and `ajar` must cross, and `closed` and `barred` must block; the two blocking states are movement-identical and are not distinguished. If an ajar leaf blocks the approach within the crossing radius, that is a real finding about content geometry.

4. **Reset.** Reload the page at the end, so later rounds start from the authored world.

5. **Bounds.** At most `12` props per room per run. The driver prints a continuation cursor, and further runs continue until nothing is unreached.

6. **Output.** A table under `.playtest/probes/<run>/`: prop, part, side, expected, measured, category and verdict. Findings are filed with `npm run defects -- add`, naming the owning change. The probe never edits content.

Implementation note (task 4.3): owner-directed deviations from the steps above, recorded so later work builds on the shipped probe.
- **Legs and keys:** walking to a start runs inside the page as continuous legs, one `run-code` per face or door walk, built from the pure core functions' source. Each leg is a fresh press of the matrix key, or diagonal key pair, nearest the remaining heading at the observed `controlYawDegrees`, released on arrival, when blocked or on a room change, so input latches the yaw afresh. There is no separate turn: the approach holds the key or pair nearest the face's inward heading, and movement does not depend on facing.
- **Timing:** a start is unreachable when walking time exceeds the straight-line walking time plus `5` s; only time spent walking counts, since the simulation runs during CLI round trips. First contact is approach speed below a tenth of the fastest approach speed sampled in that walk, which is the measured walk speed along the heading.
- **Added categories:** `start_blocked` for a start no body can stand on (off the floor or inside a footprint), not walked; `crossed` when any walk changes room through an open door, after which the probe walks home through a door leading back; `click_no_effect` when no click changes a door. Door clicks try the screen rectangle's centre, then a 3 x 3 grid, because an open leaf can leave the centre on the empty doorway. The dev HUD is made to pass pointer events through for each click and restored afterwards; a point under any other layer is skipped and named in the report.
- **Door geometry:** the doorway centre is the mean of the door's footprints with their current hinge rotation undone, and the crossing axis is the portal prop's local -Z, matching the movement code's portal sides. A portal authored on another axis would need this revisited.
- **Filing:** the probe prints and writes its table; verified findings are filed by the operator with the checked defect commands after inspection.

### D13. References as numeric targets (owner request O-07)

1. **Frames.** `references/study.md` takes an image, or frames the media helper samples from a clip. The media helper flags scene cuts (scene score above `0.3`), and the study names which frames it analyses: one per shot, chosen by the agent, or chosen by the owner when asked.
2. **Colour.** Clip frames are extracted as sRGB BT.709 full-range PNG. HDR or wide-gamut sources are refused with a message.
3. **Analysis.** `playtest:analyse` runs with `ignore` regions for letterbox bars and overlays, first with no palette (dominant colours without roles) and then against the resident theme. Readings are per frame, plus a pooled median across the named frames.
4. **Targets.** These are descriptive targets. A reference and the game differ in content and aspect, so the numbers frame the comparison rather than define a pass.
5. **Rounds.** A matching round's round file gains `targets` (a reference id and its readings) and a `tuning_target`: `incumbent` by default, or `reference` when the round declares it. Fairness tuning aims at the named target. The reveal fold shows each variant's difference from the targets.

**Storage rule.** Owner-supplied reference media and its derived frames, crops and sheets live only under the wholly ignored, local `.playtest/` directory. Organize the local catalog as `.playtest/resources/<topic>/<item>/`, with an unchanged source media file and its sidecar together; keep video samples, readings, timestamps and helper output under that item's `evidence/`. Curated reference metadata has no `source` or `license` properties. Do not add exceptions to track `.playtest/` content.

Reusable study findings are different from their private pixels: preserve a concise textual snapshot under `notes/explorations/<dated-topic>/README.md` and add it to `notes/explorations/README.md`. Keep owner impressions, observed evidence, agent hypotheses and unresolved questions distinct. A snapshot is noncanonical context; revalidate it against the current checkout and move only owner-adopted conclusions into design/spec homes. Do not require the local reference package to exist for an agent or architecture test to find the tracked study summary. Selected Uplift screenshots for owner picks remain in `design/look/captures/`; they are canonical look-library evidence, not copied reference media.

**Discoverability rule for this workflow.** Every new tracked guide or research record has one canonical home and a link from its parent index or project navigation. Reuse an existing indexed directory before creating another one. A local-only directory must be explicitly identified as optional and ignored; clean-checkout checks must not require it. Architecture verification checks snapshot index coverage, rejects tracked `.playtest/` paths and resolves maintained documentation without needing `.playtest/` to exist. Keep local-only path exceptions narrow and explicit rather than unignoring the directory.

### D11. Layer, consumer, trust, failure and cost record (G1–G4)

| Item | Layer | Entry → consumer (G1) | Trust (G2) | Containment (G4) | Cost (G3) |
| --- | --- | --- | --- | --- | --- |
| Contract | interfaces | `bootCampaignPage` → DEV import → install → `playwright cli eval` → smoke assertions, judge sidecars | Page-local, DEV only. Cursor validated by hand (as delivered; planned as Zod), limit clamped. No setters. | Typed errors. Load failure goes to telemetry. A port throw is caught. | Zero per frame. Per call O(n log n), n ≤ hundreds. No matrix updates. |
| `placeCollisionFootprint` and `getPlacedCollisionFootprints` | domain, application | `PlaySession` → contract `footprints` → `probe` table → defect ledger. `blockerLimit` reuses the helper, so movement and report cannot diverge. | Read-only and pure | Unknown space gives an empty list | Per call O(blockers). Movement behaviour is unchanged. Step timing is measured before and after the refactor in task 2.1 evidence. |
| `probe` | tooling | npm → `playwright cli` real input → contract reads → probe table → findings | Changes game state only through real input (door clicks). Page reloaded at the end. External requests blocked. | Smoke teardown. Retry limits. Unreachable and obstructed outcomes recorded. | Checkpoint only. At most `12` props per run. |
| `generation()` | interfaces | `swap` → cursor | none | none | O(1) |
| `windowStats` | interfaces | `frameReadout` → HUD and contract → judge readings | none | Empty window gives nulls | Per publish (`250` ms): copy and sort ≤ `2048` doubles in reused scratch |
| analyse, media | tooling | npm → report → sheet → owner | Local regular files, file-protocol whitelist, no shell, bounded pixels and frames | Atomic write, exit codes, source read-only | Offline |
| judge-sheet | tooling | round file → `sheet.html` → owner pick → entry draft | Local files. Byte copy of the owner's words. No external requests. | Refuses bad sidecars. Seed written first. | Offline |
| doctor, smoke | tooling | npm → status → checkpoint evidence | Local tools. Occupied port refused. External requests blocked. | Signal teardown, `kill-all` fallback, timeouts, output caps | Checkpoint only |
| Library, matrix and governance checks | tests | `npm run verify` | Repository files | Failures named | Small YAML parses |

**Section guides:**
- **Interfaces README and AGENTS:** the contract, the readout and residency generation.
- **Tests README and AGENTS:** the new tooling and architecture tests.
- **Root README:** tools and setup.
- **Root AGENTS:** the trim and the skill link.
- **Design README, `DESIGN_NOTES.md` status index and Where-facts-live:** the library.

The new live-guidance docs (skill, README, tests) must not cite hyphenated roadmap ids, because the citation check forbids them outside `openspec/`, `DESIGN_NOTES.md` and `design/`.

## Risks / Trade-offs

- **[Agents misreport captures]** → Every cited capture must be opened, sidecars are checked, and instruments flag blank frames. The owner judges the look.
- **[Unfair challengers]** → A recorded tuning pass to the incumbent's lightness distribution, equal capture settings, and a ramp variant, so the round is not toon against an untuned engine.
- **[Anchoring and position bias]** → The seed is fixed before viewing, labels are neutral, readings stay folded until the pick, and a bundle pick is confirmed by an attribution round.
- **[Pose drift between variants]** → The simulation is paused, and the pose is checked against tolerance from the sidecars.
- **[Frame timing misleads]** → Headed, settled and discarded-first-window protocol. Software renderers are flagged, the GPU string is read per call, and the result is stated as a smoke signal.
- **[Thresholds misfire on a dark look]** → A perceptual scale and thresholds calibrated on shipped rooms.
- **[Library growth]** → Caps enforced by tests. Supersession and archiving happen only on owner instruction.
- **[Root AGENTS budget]** → A separate trim task with a no-loss map and two reviewers.
- **[`playwright cli` drift]** → The doctor checks the exact command list the smoke uses, from `--help --json`.
- **[Governance bypass]** → The proposal section and the `unverified` block are enforced by an architecture test. Applying path globs to a diff is left to reviewers.
- **[Large change]** → Twenty-four tasks. The owner approved seventeen, three came from owner requests O-06 and O-07, and four are unplanned fixes or prerequisites the owner scheduled during delivery (2.4–2.7) (proposal, Impact).

## Migration Plan

Development tooling only. There is no save, content or runtime migration, and the production bundle is unchanged (D2). Rollback is reverting the commits. The look library's data survives as owner direction.
