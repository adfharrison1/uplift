# Tasks

Use the default checkout. Each task is one green Conventional Commit. It touches at most three source or tooling files plus tests and the related documentation.

**Counting rule.** These count as tooling files:

- `package.json`;
- `.gitignore`;
- YAML that tests parse: `maintenance-matrix.yaml`, `routing-cases.yaml`, `entries.yaml`;
- `openspec/config.yaml`;
- `vite-env.d.ts`.

Skill markdown, guides, `roadmap.yaml` text and design documents count as documentation.

**Size.** This change has twenty-four tasks (twenty-three implementation tasks plus closing) across three runtime layers: `domain` and `application` (one read helper each, task 2.1) and `interfaces`. The owner approved seventeen. Three come from the owner's later requests (O-06, O-07): 2.1, the probe script 4.3, and splitting the pilot evidence into 6.4 and 6.5. Task 2.4 is an unplanned fix the owner scheduled on 3 Dec 2026 for defect `RDAP-DOOR-TARGET-01`, found during task 3.1's calibration walk. The owner approved task 2.5 on 7 Dec 2026 after T43-P-01/P-02 exposed observation gaps; it precedes the probe without changing existing task IDs. Task 2.6 is an unplanned fix the owner scheduled on 8 Dec 2026 for defect `RDAP-SHUFFLE-01`, found during the wardrobe round (6.3). Task 2.7 is an unplanned fix the owner scheduled on 8 Dec 2026 for defect `RDAP-PROBE-THROUGH-01`, found during the room probes (6.5). Justification:

- Each tooling script needs its own checkpoint under the three-file cap: analysis, media, sheet, doctor with smoke, and governance.
- The root AGENTS trim must precede, and stay separate from, the skill that needs its link (document integrity).
- Three owner-judged rounds each need the owner present, and each has its own outcome.

Splitting the pilot (group 6) into its own roadmap row is a valid alternative for the owner. It would leave this change's consumer proof at the smoke run and one dry-run sheet.

**Order.**

Completed tasks keep their ids, subjects and original text; their references to the original delivery order are historical. Remaining tasks are listed below in execution order, with ids retained for continuity:

1. Library home (4.1, complete), then root-guide/config wording (5.1), skill core with shared matrix configuration (5.2), and remaining workflow guides (5.3).
2. Doctor and smoke (4.2) consume the existing skill, link and matrix; the exact-comparison/input-observation prerequisite (2.5) follows, then collision probe (4.3).
3. Full matrix reference validation and review governance (4.4) run after all commands, guides and probe files exist. Initial matrix/schema delivery belongs to 5.2, not this later validation checkpoint.
4. The pilot (group 6), then closing (7.1).

Early skill guides explicitly distinguish shipped workflows/tools from unavailable planned ones. This staged documentation is not a waiver of 4.2 readiness or final matrix resolution. The revised task count is twenty-four; all thirteen completed task blocks remain unchanged.

At every checkpoint:

- Run the task's Verify commands, `npm run verify` and `npm run defects -- reconcile --check`.
- Run the document-integrity procedure for the task's doc edits, folding its two lenses into the task reviewer briefs.
- Obtain two independent task reviews. Before dispatch, read `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md` and use the list for the current framework.
- Record dispositions in `finding-inventory.md`.
- Inspect the scoped diff and pause for owner approval before commit.

New live-guidance text (README, skill, tests) must not cite hyphenated roadmap ids. Before relying on Node globals in `scripts/playtest/`, confirm the `eslint.config.mjs` scripts block provides them.

## 1. Setup

- [x] 1.1 Developer setup and roadmap row. **Commit:** `docs(tooling): document agent playtesting tools`
  - **Install on the owner's machine (D10):**
    - `playwright cli install-browser chromium`;
    - `playwright cli install --skills agents --global`;
    - `brew install ffmpeg`;
    - the six Three.js skills, at the commit to be pinned in 4.4.

    Record the observed versions in the task evidence, not in docs.
  - **Files:** `.gitignore` (`.playtest/`).
  - **Docs:**
    - Root `README.md` gets an "Agent playtesting tools" section with anchor `agent-playtesting-tools`, covering:
      - setup and the upgrade and reinstall procedure;
      - platform notes (two GPUs, headed runs);
      - the `.playtest/` output location;
      - the developer-tool versus offline-game boundary.

      No version table.
    - `openspec/roadmap.yaml`: this row's scope, matching the proposal. Remove its stale "revalidate before creating" note.
  - **Verify:** `npx vitest run tests/architecture/docs_truth.test.ts`; `npm run roadmap:next -- --json` shows this change as active; the README commands are run once and their output is in the evidence.

## 2. Observation

- [x] 2.1 Placed collision footprints. **Commit:** `feat(domain): expose placed collision footprints`
  - **Files:**
    - `src/domain/simulation/DirectLocomotion.ts`: export a pure `placeCollisionFootprint(blocker, props)`, and refactor `blockerLimit` to call it (D2);
    - `src/domain/index.ts`: the export and its type;
    - `src/application/shell/PlaySession.ts`: `getPlacedCollisionFootprints(spaceId)` with `partIndex`, and `getWalkableFloor(spaceId)`, documented as inset.
  - **Interim state:** the helper and accessors have no runtime consumer until 2.3, which is green and expected.
  - **Tests:**
    - **`DirectLocomotion`:**
      - a rectangle and a circle placed with offset and yaw;
      - a door leaf at each portal state's hinge angle;
      - placed extents equal the stored blocker extents, so the slop is counted once;
      - circles are not inflated by the body radius;
      - **equivalence:** for each hinge state, step a direct body straight at the placed footprint until it stops, and assert a signed clearance from the placed shape of `0.22` m plus `[0, one sub-step]`.
    - **Regression:** the existing locomotion tests pass unchanged.
    - **`PlaySession`:** door leaves included, part indexes in order, an unknown space gives an empty list, and the floor equals the inset geometry floor.
  - **Evidence:** kinematics step timing before and after the refactor on the reference Mac.
  - **Docs:** domain and application README and AGENTS.
  - **Verify:** `npx vitest run tests/unit/domain/ tests/unit/application/`.

- [x] 2.2 Frame stats and residency generation. **Commit:** `feat(interfaces): report frame distribution and residency generation`
  - **Files:**
    - `frameReadout.ts`: `windowStats` and the `p50`/`p95` HUD text (D3);
    - `stageResidency.ts`: `generation()`, which increments only in `swap`.
  - **Tests:**
    - **`FrameReadout`:**
      - the five-interval window;
      - the even-count window after a larger earlier window (no stale samples);
      - an empty window giving nulls;
      - a skipped interval excluded;
      - a wrapped ring.
    - **`StageResidency`:** generation advances on swap, holds on a warm timeout, and advances on A→B→A.
  - **Docs:** interfaces README and AGENTS.
  - **Verify:** `npx vitest run tests/unit/interfaces/FrameReadout.test.ts tests/unit/interfaces/StageResidency.test.ts`.

- [x] 2.3 The agent playtest contract. **Commit:** `feat(interfaces): expose the development agent playtest contract`
  - **Files:**
    - new `agentPlaytestContract.ts` (core, ports, install; D2);
    - `browserMain.ts` (handles and the DEV `void import()`);
    - new `src/interfaces/vite-env.d.ts`.
  - **Tests (`AgentPlaytestContract`):**
    - **Shape:**
      - version and every capability, with reasons for the unavailable ones;
      - the summary fields while drawing;
      - the summary while warming: new ids and null camera.
    - **Paging:**
      - limit-`2` pages concatenating to the full code-unit-ordered list;
      - a limit of `500` clamped to `64`;
      - a stale cursor after A→B→A;
      - a malformed cursor;
      - resident-stage-only records;
      - entity id uniqueness.
    - **Data:**
      - lights listed;
      - footprints equal to `getPlacedCollisionFootprints` for the resident space, paged by `(propId, partIndex)`, and joined to prop records by placement id;
      - doors with state and blueprint targets;
      - a door state change reflected in the door query and the leaf footprint;
      - per-part drawn extents from transformed vertices (a `30°` yawed box against its exact corners);
      - one mesh per shape part in order;
      - drawn fields null while warming and while the drawing lags the simulation (tick, simulation time, generation, door state or view), valid after one drawn frame;
      - entity height ranges;
      - off-screen and warming rectangles null;
      - a throwing port giving a typed error;
      - `structuredClone` round-trips;
      - frame timing equal to the readout's, with the GPU string, and a software string flagged.
    - **Purity:** two sessions from one fixture, stepped with identical deltas, one with a full call sweep between frames. Assert equal `hashWorldState`, deep-equal `RenderFrame`, and unchanged camera `matrixWorld` and `position`.
    - **Load failure:** recorded, and the frame loop continues.
    - **Architecture (`tests/architecture/playtest_boundary.test.ts`):** the four D2 assertions, with fixtures for a leaked global and a static import.
  - **Docs:** interfaces README and AGENTS (contract, methods, the inspector's unchanged role).
  - **Verify:**
    - `npx vitest run tests/unit/interfaces/AgentPlaytestContract.test.ts tests/architecture/playtest_boundary.test.ts`;
    - `npm run build`, then confirm that a search of `dist/` for `__UPLIFT_AGENT_PLAYTEST__` and `agentPlaytestContract` finds nothing;
    - in `npm run dev`, read `summary()` with `playwright cli eval` and record it.

- [x] 2.4 Door targets from the resident side (unplanned fix for `RDAP-DOOR-TARGET-01`). **Commit:** `fix(interfaces): report door targets from the resident side`
  - **Files:** `agentPlaytestContract.ts` (the `doors` adapter).
  - **Tests (`AgentPlaytestContract`):** doors read from the chambers and from the yard name the far side and its arrival waypoint; every chambers door has a non-null target that is not the chambers.
  - **Docs:** interfaces README; design D2 note; the play-shell door requirement and a scenario for either side.
  - **Verify:** `npx vitest run tests/unit/interfaces/AgentPlaytestContract.test.ts`; `npm run verify`; `npm run defects -- reconcile --check`.

## 3. Instruments

- [x] 3.1 Capture analysis. **Commit:** `feat(tooling): add playtest capture analysis`
  - **Files:**
    - `scripts/playtest/analysis-core.mjs` and `analyse.mjs` (D4, D6 input rules);
    - `package.json` (`playtest:analyse`).
  - **Tests (`PlaytestAnalysis`, synthetic buffers and injected spawn):**
    - **Flags:** uniform (flagged, one band), black (blank), low-variance (flat).
    - **Readings:**
      - no palette gives dominant colours without roles;
      - an `ignore` letterbox region is excluded from every reading;
      - a two-tone frame giving known bands and `ΔL`;
      - a surround excluding a second rectangle;
      - one frame against two palettes (different distances, no palette literal in source);
      - a reserved-hue collision counted;
      - CVD and greyscale transforms on known pixels.
    - **Rejections:** a missing file, an undecodable image, an over-cap image and an outside rectangle, each with exit `2` and no report.
    - **Other:** a missing ffprobe gives exit `3`; an atomic write leaves no partial file.
  - **Calibration:** canvas captures of the three shipped rooms set the blank and flat thresholds. The values and captures go in the evidence.
  - **Docs:** the root README tools section; the tests README and AGENTS.
  - **Verify:** `npx vitest run tests/unit/tooling/PlaytestAnalysis.test.ts`; `npm run playtest:analyse` on each calibration capture is not flagged.

- [x] 3.2 Media helper. **Commit:** `feat(tooling): add the playtest media helper`
  - **Files:** `scripts/playtest/media.mjs` (D6) and `package.json` (`playtest:media`).
  - **Tests (`PlaytestMedia`, injected spawn and fs):**
    - **Safe arguments:** a path with spaces, quotes and `$()` passes as one argument with no shell.
    - **Refused before any spawn:** an `http://` source, a `concat:` source, a leading `-`, and an output equal to the source.
    - **Source protection:** the source is never opened for writing, and `-y` is never passed.
    - **Caps:** sampling capped at `48`, and excerpts at `120` s, with the actual start and duration reported.
    - **Audio:** a silent clip is reported silent.
    - **Frames:** extraction arguments convert to sRGB BT.709 full-range PNG, an HDR or wide-gamut probe result is refused, and scene-cut flags are taken from the scene score.
    - **Overlays:** drawtext arguments contain only timestamps and letters.
    - **Missing tool:** exit `3` and the README pointer.
  - **Docs:** the root README tools section; the tests README.
  - **Verify:** `npx vitest run tests/unit/tooling/PlaytestMedia.test.ts`; run each operation once on a local clip and record what was and was not assessed.

- [x] 3.3 Judge sheet and shuffle, with an owner dry run. **Commit:** `feat(tooling): add the playtest judge sheet`
  - **Files:** `scripts/playtest/judge-sheet.mjs` (D5) and `package.json` (`playtest:judge`).
  - **Tests (`PlaytestJudgeSheet`):**
    - **Sidecar rejections:** warming, lab mode and pose drift.
    - **Fairness:** an out-of-tolerance challenger is listed for retuning.
    - **Shuffle:**
      - the seed and order are written before the sheet;
      - the sheet holds no descriptions, readings or mapping before reveal.
    - **Reveal:**
      - with a letter, it writes the fold and an entry draft whose `owner_words` is byte-equal to the words file;
      - `reveal none` writes no entry draft.
    - **Sheet limits:** the sheet contains no external URLs, and a fifth variant is refused.
    - **Reference targets:** with `targets` and `tuning_target: reference`, the fairness check compares with the targets, and the fold shows each variant's differences only after reveal.
  - **Owner dry run:** show the owner one sheet of the current build with two capture settings and no library entry, so they can check the layout, size, accessibility toggles and fold before the library schema is fixed. Record their feedback.
  - **Docs:** the root README tools section; the tests README.
  - **Verify:** `npx vitest run tests/unit/tooling/PlaytestJudgeSheet.test.ts`; the owner's dry-run feedback is recorded.

## 4. Library

- [x] 4.1 Look library home and checks. **Commit:** `feat(design): add the owner look library and its checks`
  - **Files:**
    - `design/look/entries.yaml` (`entries: []`, D8);
    - new `tests/architecture/playtest_tooling.test.ts` (library schema);
    - `openspec/roadmap.yaml`: a parked `art-surface-bake-pipeline` row, with `revisit_when: the owner's base-look pick favours textured or baked surfaces`.
  - **Docs:**
    - `design/look-library.md`;
    - `design/README.md`, with its scope wording widened under document integrity;
    - `DESIGN_NOTES.md`: the status-index row with roadmap ids, a new Where-facts-live row, and the new parked id added to the Parked entries list. Dispositions are checked and recorded unchanged.
    - Root `README.md` tools section: link the look library, replacing "planned and not yet present".
  - **Tests:** fixture libraries covering:
    - a missing capture;
    - a missing patch;
    - an oversized capture;
    - empty `owner_words`;
    - an unknown `status`;
    - a `none` pick, which is invalid in entries;
    - a valid entry, which passes.
  - **Verify:** `npx vitest run tests/architecture/`; `npm run roadmap:next -- --json` validates.

## 5. Playtest skill prerequisites

- [x] 5.1 Root AGENTS trim. **Commit:** `docs: condense the root agent guide`
  - **Docs:** trim root `AGENTS.md` by at least 25 words with no loss of meaning, leaving room for one skill link line.
  - **Evidence:** a paragraph-level no-loss map in the task evidence. The two reviewers carry the fidelity and coherence lenses.
  - **Files:** `openspec/config.yaml`: replace context wording "links all ten workflows" with "links every project workflow" before a new skill makes the fixed count stale; keep context below 1500 words. This does not add the later proposal rule.
  - **Verify:** `npx vitest run tests/architecture/docs_truth.test.ts`; `wc -w AGENTS.md` is at most `1025`; re-measure the config context budget.

- [x] 5.2 Skill core, shared configuration, routing, study and play. **Commit:** `docs(skills): add the uplift playtest skill`
  - **Files:**
    - `.agents/skills/uplift-playtest/references/routing-cases.yaml`;
    - `.agents/skills/uplift-playtest/references/maintenance-matrix.yaml` (D9 initial data: surfaces/globs, pinned external skills with the shared folder first in harness locations, the Three.js pin `0e181866f095b5f06d005133876e926515390d95`, `contract_version`, canary and controls `movement_key`);
    - the `.claude/skills/uplift-playtest` symlink;
    - `tests/architecture/playtest_tooling.test.ts` (routing-case and initial matrix data schemas, including controls `movement_key`, shared-folder locations and pins, plus a link check for every project skill; full file/command/glob resolution remains in 4.4).
  - **Docs:**
    - **`SKILL.md`:** the routing table and selection statement (D1), with staged availability: prototype/judge workflow files arrive in 5.3, doctor/smoke in 4.2 and the probe in 4.3. Unavailable workflows/tools are named as planned and are not invoked.
    - **`references/study.md`:** full frame first, observed versus inferred, local item id/package and inspected frame ids, no `source` or `license` properties in curated reference metadata, separate checks for external code reuse, hardware caveats, references measured as numeric targets (D13), reusable findings recorded in indexed noncanonical snapshots, and the stop rule.
    - **`references/play.md`:**
      - contract-only page calls, with no stage-lab saves;
      - the headed timing protocol (D3);
      - canvas captures with sidecars (D5);
      - opened captures and a separate diagnostic pass;
      - when to run `playtest:probe` and how to read its table (D12);
      - the input-burst loop credited to Trail of Bits.
    - **Root AGENTS:** one link line, ending at no more than `1050` words.
    - **Root `README.md` tools section:** name the playtest skill as the workflow that uses these tools; point to the existing matrix for the canonical pin, replacing interim "change evidence" wording. Distinguish the available initial configuration from the full reference checks that arrive in 4.4.
  - **Verify:** `npx vitest run tests/architecture/`; `wc -w AGENTS.md` is at most `1050`.

- [x] 5.3 Prototype, judge and the diagnostic guides. **Commit:** `docs(skills): add playtest prototype, judging and guides`
  - **Docs:**
    - **`references/prototype.md`:** prediction and competing diagnosis, the smallest reversible variable, a patch saved before revert, matched comparison, a challenge under another condition, and the apply handoff.
      - Before related work, consult the exploration snapshot index; preserve useful results as tracked text there, not as links that require ignored local media to exist.
    - **`references/judge.md`:**
      - the round procedure: D5 steps, the tuning pass, the endorsement and visual-condition questions, the byte copy of the owner's words, and decline handling;
      - the follow-up round list;
      - the shader-skills patterns credited.
    - **`references/guides/`:** four guides, each with a question, two mechanisms, a distinguishing observation, a cheap experiment and a falsifiable example. The environment-and-props guide frames footprint against drawn-bounds mismatches, including the known overhead-part gap.
  - **Files:** none.
  - **Availability:** enable prototype/judge workflows now that their files exist; doctor/smoke and probe commands remain explicitly planned until 4.2 and 4.3. Full matrix resolution still waits for 4.4.
  - **Verify:** `npx vitest run tests/architecture/`; a reviewer walks one routing case through each workflow file.

## 4 continued. Doctor, smoke, probe and governance

- [x] 4.2 Doctor and smoke. **Commit:** `feat(tooling): add the playtest doctor and browser smoke`
  - **Files:** `scripts/playtest/doctor.mjs` and `smoke.mjs` (D7); `package.json` (`playtest:doctor`, `playtest:smoke`).
  - **Tests:**
    - **`PlaytestDoctor`:**
      - all present gives `compatible`, exit `0`;
      - a missing ffmpeg gives the media helper `incompatible`, the overall state `degraded`, exit `2`;
      - a missing optional skill gives `degraded`;
      - a missing link, a dangling link, a link to the wrong target, or a real folder in place of a link, in a listed harness folder, each gives `degraded` naming the folder;
      - a machine whose harnesses all read the shared folder needs no links and stays `compatible`;
      - a missing Playwright or browser gives `incompatible`, exit `1`;
      - a version mismatch gives `incompatible`;
      - a fixture of the real `playwright cli --help` output;
      - no shell use.
    - **`PlaytestSmoke`:**
      - an occupied port is refused without killing;
      - a `strictPort` startup failure is reported;
      - the command sequence is in order, with `--headed` and the route block installed before navigation;
      - contract polling times out;
      - an assertion failure still closes and stops Vite;
      - `SIGINT` mid-run tears down with escalation after `500` ms;
      - failure of session `close` falls back only to the run-owned browser process tree established at launch;
      - an unrelated browser session survives success, failure and `SIGINT`, including the close-failure fallback;
      - no global `kill-all` command is issued, even with a session flag;
      - console errors and blocked requests fail the run.
  - **Prerequisites:** 5.1–5.3 are committed; the repository skill/link and initial matrix already exist. The controls surface supplies `movement_key`. Missing core artifacts remain `incompatible`; do not substitute a permissive fallback to make verification pass.
  - **Docs:** the root README tools section (name `playtest:doctor` and `playtest:smoke`); the tests README; update early workflow availability notes now that doctor/smoke exist.
  - **Verify:**
    - `npx vitest run tests/unit/tooling/PlaytestDoctor.test.ts tests/unit/tooling/PlaytestSmoke.test.ts`;
    - `npm run playtest:doctor` is `compatible` or a justified `degraded`;
    - `npm run playtest:smoke` passes, its capture is opened and inspected, and `lsof -i :5173` is empty afterwards.

- [x] 2.5 Exact probe observations (unplanned prerequisite for `T43-P-01` and `T43-P-02`). **Commit:** `feat(interfaces): expose exact probe geometry and control yaw`
  - **Files (two source/tooling files):** `src/interfaces/composition/agentPlaytestContract.ts`; `.agents/skills/uplift-playtest/references/maintenance-matrix.yaml` (directional control data). Preserve the existing major version and all current fields/capability keys.
  - **Contract (D2):** add nullable `PropPartRecord.drawnFootprintBounds` with the placed footprint's world XZ centre/effective yaw, actual transformed vertices' signed local X/Z extrema and maximum XZ vertex radius. Accumulate directly during the existing query scan; preserve current world `drawnExtent` and height readings. No reconstructed meshes, AABB-corner substitution, live references, setters, matrix mutation or new per-frame work. Missing footprint/drawing or stale state yields null; existing tick/seconds/generation/door/view freshness still governs.
  - **Input evidence:** add nullable summary `controlYawDegrees` from the valid recorded render frame used by subsequent input, distinct from smoothed view yaw. Document unavailable/null behavior and release/repress between corrections. Add `controls.movement_keys` for forward/back/left/right, validated against `DEFAULT_ACTION_TABLE`; retain the smoke `movement_key` and require agreement with forward.
  - **Tests:**
    - `AgentPlaytestContract`: real transformed box vertices at `45°` with true local half-extents `1`/`0.5`, radial vertices with cardinal extrema and true max radius `1`, stage-origin/offset/current hinge basis, missing-footprint and freshness nulls, finite/frozen/structured-cloneable output and unchanged world/render/matrices. Retain existing world-AABB and production-exclusion regressions.
    - A blending-camera fixture proves observed control yaw equals the actual input basis while smoothed view yaw differs; unavailable draw yields null.
    - `playtest_tooling.test.ts`: directional map agrees with real input actions and smoke forward key; reject missing, duplicate, wrong-action and disagreeing mappings. No full-reference-governance claim before 4.4.
    - Record query cost on a bounded actual fixture; do not assert wall-clock timings. Exact contract-read output is this task's consumer; probe verdict and live walking proof remain in 4.3.
  - **Docs:** update interfaces and tests README/AGENTS together, plus play and environment/props guidance when these fields ship. Do not claim the probe itself available yet.
  - **Verify:** `npx vitest run tests/unit/interfaces/AgentPlaytestContract.test.ts tests/architecture/playtest_tooling.test.ts tests/architecture/playtest_boundary.test.ts`; `npm run build` and confirm the production bundle still omits the contract; `npm run verify`; `npm run defects -- reconcile --check`.
  - **Owner addition (7 Dec 2026):** the owner asked during this task to fix the smoke script's locale-dependent `ps` start-time parsing, which failed the native SIGINT smoke test at clean HEAD on an en_GB machine. `scripts/playtest/smoke.mjs` is the task's third source/tooling file, within the cap.

- [x] 2.6 An unbiased judge-sheet shuffle (unplanned fix for `RDAP-SHUFFLE-01`). **Commit:** `fix(tooling): shuffle judge-sheet variants without bias`
  - **Files:** `scripts/playtest/judge-sheet.mjs` (`shuffled`).
  - **Fix:** draw each swap index from the high-order part of a well-mixed 32-bit generator, keeping the seed-on-disk contract; recorded rounds store their order, so none changes.
  - **Tests (`PlaytestJudgeSheet`):** over a fixed seed range, all 24 four-variant orders and both two-variant orders occur, each within a bound of uniform, and the identity order is no more frequent than uniform allows; both seeds of the earlier rounds no longer give the identity order.
  - **Docs:** the tests README; the defect moves through `in_progress` to `verified` with evidence.
  - **Verify:** `npx vitest run tests/unit/tooling/PlaytestJudgeSheet.test.ts`; `npm run verify`; `npm run defects -- reconcile --check`.

- [x] 2.7 Door walks that report crossings faithfully (unplanned fix for `RDAP-PROBE-THROUGH-01`). **Commit:** `fix(tooling): plan probe door walks from the room interior`
  - **Files:** `scripts/playtest/probe.mjs` (the page-side door walk), with `scripts/playtest/probe-core.mjs` if a pure helper changes.
  - **Diagnose first:** isolate why the chambers door walk stopped before a crossing that a headless walk on the same line completes; record the cause in the evidence.
  - **Fix:** follow the diagnosis. Diagnosed cause: door walks were planned from the side of the doorway plane where the body stood, and a room's floor can extend past the doorway, so a walk could head inward and never cross. The fix plans every door walk from the room interior (the walkable floor's centre).
  - **Tests (`PlaytestProbe`, `PlaytestProbeCore`):** a regression for the diagnosed cause through the real page-side source, with outward-only crossing as in the game; a door that blocks is still reported blocked.
  - **Docs:** the root README probe paragraph if behaviour changes; the tests README.
  - **Verify:** the two probe test files; one chambers `npm run playtest:probe` whose door rows match the expected states; `npm run verify`; `npm run defects -- reconcile --check`.

- [x] 4.3 Collision and bounds probe. **Commit:** `feat(tooling): add the playtest collision probe`
  - **Prerequisites:** 2.5 committed. Read exact `drawnFootprintBounds` and `controlYawDegrees` through the contract and the source-validated `controls.movement_keys`; do not use AABB corners or smoothed camera yaw as substitutes.
  - **Files:** `scripts/playtest/probe-core.mjs` and `probe.mjs` (D12); `package.json` (`playtest:probe`).
  - **Tests:**
    - **`PlaytestProbeCore`, fixtures:**
      - a rectangle under-size by `0.04` m is a finding naming the side;
      - an exact rectangle (extent plus slop) is clean;
      - a yawed rectangle uses actual-vertex local readings; the `45°` half-extents `1`/`0.5` clean case stays clean, without inverse-AABB inflation;
      - an icosahedron circle with spare radius is descriptive only;
      - a unit-radius radial fixture stays clean despite AABB corner radius `sqrt(2)`; genuine actual-radius containment failure is a finding;
      - an overhead part is classified as known overhead blocking;
      - a part with null comparison readings, a different footprint basis, or whose `drawnTick` and `drawnSeconds` differ from the summary read in the same pass, is retried, not compared.
    - **Walk-pass functions:**
      - a clearance of `0.22` m plus half a sub-step is clean, and `0.30` m is flagged;
      - the nearest limit is another body, giving obstructed;
      - camera-relative key choice at four observed control yaws using validated matrix directions; unavailable control yaw retries and each correction releases latched keys;
      - approach planning stays within `0.1` m laterally.
    - **`PlaytestProbe`, injected CLI:**
      - door clicks use the screen rectangle;
      - paging restarts after a crossing;
      - the page is reloaded at the end;
      - the continuation cursor is printed when the cap is hit;
      - teardown on failure.
  - **Availability:** update early workflow notes now that the probe exists.
  - **Docs:** the root README tools section; the tests README.
  - **Verify:** `npx vitest run tests/unit/tooling/PlaytestProbeCore.test.ts tests/unit/tooling/PlaytestProbe.test.ts`; one `npm run playtest:probe` run in the yard, with its table opened and inspected.
  - **Owner additions (8 Dec 2026):** continuous page-side legs with diagonal key pairs, and dev-HUD pass-through for door clicks (D12 implementation note). The owner also asked to fold in a fix to `scripts/playtest/smoke.mjs`: an interrupted run's process-tree terminator could throw `EPERM` synchronously inside an abort listener, crashing the run before cleanup and leaving an owned browser. The owner accepted this fourth tooling file above the three-file cap.

- [x] 4.4 Maintenance matrix and review governance. **Commit:** `feat(review): classify agent playtest impact in proposals`
  - **Files:**
    - `.agents/skills/uplift-playtest/references/maintenance-matrix.yaml` (D9: final audit and any needed reference updates to the configuration already delivered in 5.2, including the tracked exploration snapshot paths and their discovery checks);
    - `tests/architecture/playtest_tooling.test.ts` (matrix resolution, globs, indexed snapshot coverage, no tracked `.playtest/` paths, the proposal section on active changes, the `unverified` block);
    - `tests/architecture/docs_truth.test.ts` (optional-local-path handling that passes in a clean checkout without `.playtest/`);
    - `openspec/config.yaml`:
      - one proposal rule; the workflow-count context wording is already updated by 5.1.
  - **Prerequisites:** 5.1–5.3, 4.2 and 4.3 are committed, so all final matrix references can resolve.
  - **Docs:** the uplift-review-gates `references/delivery.md` proposal section; the tests AGENTS. The root README already points to the matrix pin from 5.2; keep that pointer current.
  - **Tests:**
    - a stale skill path, command, test target and empty glob each fail;
    - an unindexed `notes/explorations/` snapshot and a workflow document without its canonical navigation link each fail;
    - tracked paths under `.playtest/` fail; documentation verification passes when `.playtest/` is absent and does not require files there;
    - an external skill without the shared folder location fails;
    - a README without the `agent-playtesting-tools` section fails;
    - a fixture proposal with no impact section fails;
    - a fixture `unverified` change with a checked task fails;
    - this change and the shipped matrix pass.
  - **Verify:** `npx vitest run tests/architecture/`; verify the documentation checks against a clean checkout without `.playtest/`; `git ls-files -- .playtest` is empty; `npx openspec validate 05d-reference-driven-agent-playtesting --strict`.

## 6. Pilot

Each round has three outcomes, each with a fixed commit shape:

- **Pick:** the entry, captures and patches, in a `docs(design)` commit.
- **Decline:** evidence only, in a `chore(playtest)` commit; no entry.
- **Owner defers:** the task stays open, and nothing is committed.

- [x] 6.1 Round one: the base look (bundle). **Commit:** `docs(design): record the owner's base-look round`
  - **Before the round:** ask the endorsement question (is the current look endorsed, or open?).
  - **Round:** run D5's base-look round in the yard with four tuned variants and recorded tuning parameters. Owner-named options go on a further sheet. Then record the outcome, save the patches and revert, and show `git status` free of prototype source.
  - **Files:** `design/look/entries.yaml`, captures and patches (data).
  - **Verify:** `npx vitest run tests/architecture/`; the evidence holds the seed, the tuning, the readings, the frame stats with the GPU string and representativeness, and the owner's words byte-equal to their message.
  - **Outcome (8 Dec 2026):** the owner picked D but stated the round only tested the comparison skill and is not design direction. Treated as a decline for the library: no `entries.yaml` entry, captures or patches; `design/look-library.md` records the endorsement answer and the skill-test note, so the task keeps its `docs(design)` subject. Recorded in [task 6.1 evidence](task-6.1-evidence.md).

- [x] 6.2 Round two: attribution of the base-look pick. **Commit:** `docs(design): record the base-look attribution round`
  - **When to run:** only after a bundle pick in 6.1. If 6.1 was declined or picked the incumbent, the owner decides whether to run this round or mark it not applicable in the evidence.
  - **Round:** a single-variable round on the picked bundle's main variable against the incumbent.
  - **Files:** as 6.1.
  - **Verify:** as 6.1. The entry's `preference_kind` changes only on the owner's words.
  - **Outcome (8 Dec 2026):** not applicable; the owner chose `skip 6.2`. Round one's pick was stated to be a skill test, not direction, and 6.1 was treated as a decline. Recorded in [task 6.2 evidence](task-6.2-evidence.md).

- [x] 6.3 Round three: character and wardrobe distinction. **Commit:** `docs(design): record the wardrobe round`
  - **Before the round:** play the build through real controls, report which cues travel with the figure and which stay with the room (using figure-to-ground readings in contract rectangles), and run the media helper on owner-supplied footage or a clip labelled as a fixture.
  - **Round:** a single-variable round on one wardrobe property the owner names (for example cloak value), with two to four lab-mode wardrobe variants.
  - **Files:** as 6.1.
  - **Verify:** as 6.1. Every cited capture is listed as opened.
  - **Outcome (8 Dec 2026):** the owner delegated the property (cloak value, proposed by the primary) and picked C, stating it is not a design decision; recorded as a non-entry like 6.1. The round exposed defect `RDAP-SHUFFLE-01` (judge-sheet shuffle); its fix needs an owner-approved unplanned task, like 2.4, before archive. Recorded in [task 6.3 evidence](task-6.3-evidence.md).

- [x] 6.4 Routing, eval pattern and canary. **Commit:** `chore(playtest): record routing and canary evidence`
  - **Routing:** run every `routing-cases.yaml` prompt in a fresh agent session, and record the expected and actual workflow. The study and show cases must leave the tree clean, and the try case must reach the apply handoff.
    - Include a study with a reusable finding: confirm the agent consults the exploration index and identifies the noncanonical snapshot route without requiring local media on another checkout.
  - **Eval pattern:** run one study prompt with and without the skill, and record the difference (the shader-skills eval pattern).
  - **Canary:** run `playtest:doctor` and `playtest:smoke` once, and record that the canary and the shipped launch coincide (D7).
  - **Files:** task evidence only.
  - **Verify:** one evidence row per routing case; doctor and smoke pass, or a failure is recorded as a finding.

- [x] 6.5 Collision probe of the shipped rooms, and reference targets. **Commit:** `chore(playtest): record collision probe and reference evidence`
  - **Probe:** run `playtest:probe` in all three rooms until nothing is unreached, using continuation cursors across runs. Record the tables. Each finding is filed with `npm run defects -- add`, naming its owning change. Known overhead blocking is listed under that roadmap gap.
  - **Reference targets:** use an owner-supplied local item when available and run the D13 study. If no local reference is present, do not fetch or invent a substitute; record that this portion was not run. A separately available local media fixture may exercise the helper only when clearly labelled as a test fixture, not as owner-reference evidence. Keep source media and derived reference pixels under ignored `.playtest/`; do not add `source` or `license` properties to curated reference metadata. Record reusable text findings in an indexed noncanonical snapshot.
  - **Files:** task evidence; ledger entries through the checked commands.
  - **Verify:** `npm run defects -- reconcile --check`; a probe row per part side and door state; `git ls-files -- .playtest` is empty; any committed `design/look/captures/` are Uplift owner-pick captures, not supplied reference pixels; a reusable study is indexed and labelled noncanonical.

## 7. Closing

- [ ] 7.1 Closing evidence and delivery readiness. **Commit:** `chore(playtest): close reference-driven agent playtesting evidence`
  - **Records:**
    - unplanned fixes from the reviews, including task 2.4 (`RDAP-DOOR-TARGET-01`), prerequisite 2.5 (`T43-P-01`/`T43-P-02`), task 2.6 (`RDAP-SHUFFLE-01`) and task 2.7 (`RDAP-PROBE-THROUGH-01`);
    - the scenario matrix: every spec scenario mapped to a named test, manual evidence, or not applicable with a reason, and its actual result (G6). The conditional scenarios (blank withheld, decline) get synthetic tests from 3.3 as well as any live evidence;
    - G1–G5 records with honest gaps.
    - A discoverability audit: each new tracked guide/snapshot has a canonical home and parent navigation link; no tracked file depends on `.playtest/` existing; local-only media remains ignored; reference metadata has no `source` or `license` properties.
  - **Roadmap:** add a note to the dependent readability row that the tier and reserved-hue readings are available.
  - **Pre-archive gate:** obtain the six delivery reviews before archive.
  - **Verify:** `npm run verify`; `npm run defects -- reconcile --check`; `npx openspec validate 05d-reference-driven-agent-playtesting --strict`.

## Workflow follow-up

- Process the inbox art-direction entry through `uplift-design-notes`, using the round outcomes as evidence. Any change to `chiaroscuro-stage-and-kitbash-renderer` is a separate rendering change.
- Archive with `npm run change:archive -- 05d-reference-driven-agent-playtesting` after owner archive approval.
