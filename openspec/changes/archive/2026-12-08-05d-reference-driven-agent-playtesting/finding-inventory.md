# Finding inventory

## Proposal audits

Three auditors reviewed the first draft:

- **A1:** architecture, adversarial, determinism and hardware.
- **A2:** completeness, design alignment and atomicity.
- **A3:** game standards, safety, accessibility and extensibility.

All three ran on `sonnet`. Verification notes are in [proposal-reviews.md](proposal-reviews.md). Every finding below is a planning or document finding. No runtime code exists yet, so none enters the defect ledger. The fix references point to the revised artifacts.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| A3-03 | blocker | The base-look round compares a tuned toon incumbent with untuned Standard-material challengers, with antialiasing off and pixel ratio capped. | accepted | Spec "fair, labelled variants" and its untuned-challenger scenario. D5 tuning pass to the incumbent's lightness distribution, a ramp variant, equal capture settings. |
| A2-01 | blocker | Task 2.2 touched four tooling files with `package.json`. | accepted | Split into 3.1 analysis, 3.2 media and 3.3 sheet, each within three files. |
| A2-02 | blocker | The doctor (task 1) checked artifacts created later. | accepted | The doctor moved to 4.2, after the contract, media, library and matrix. 1.1 is setup docs only. |
| A1-01, A2-05 | major | `import.meta.env.DEV` does not typecheck with `types: ["node"]`. | accepted | D2 `src/interfaces/vite-env.d.ts` with minimal `ImportMeta`. Task 2.3 counts it as a file. |
| A1-02 | major | `await import` does not fit a synchronous `bootCampaignPage`. | accepted | D2 `void import().then().catch()`. Load failure goes to telemetry. Consumers poll with a timeout. Spec "Load failure is contained". |
| A1-03 | major | The source-port wiring in `browserMain` was untested and could ship as dead code. | accepted | D2 adapter factory in the contract module. `browserMain` passes handles only inside the guard. |
| A1-04, A2-12 | major | Production stripping was verified only by a manual grep. | accepted | `playtest_boundary.test.ts`: global confined, single dynamic import inside the DEV guard, no import-time `globalThis` write. The clean-architecture delta adds a requirement. The grep remains as evidence. |
| A1-05 | major | `residentGeneration` had no source of truth, and A→B→A cursors validated. | accepted | `StageResidency.generation()` increments only in `swap`. The cursor encodes the stage id and generation. Task 2.2 tests. Spec A→B→A scenario. |
| A1-06 | major | Projection uses stale matrices while warming, and `Box3.setFromObject` mutates. | accepted | D2: null unless drawable and current. Existing matrices and bounds only, no updating calls. Purity test checks camera matrices. |
| A1-07 | minor | The purity scenario was untestable with fake ports, and results could hold live references. | accepted | Spec rewritten to two sessions with identical deltas. Plain-data requirement. `structuredClone` test. |
| A1-08 | major | The `windowStats` ring copy and percentile rule were unpinned. | accepted | D3 wrapped copy of `count` entries into `subarray`, lower-middle median, nearest-rank p95. Spec even-count and refilled-window scenario. |
| A1-09, A3-04 | major | Frame timing in headless or software GL, with captures perturbing it, misrepresents the 2019 Mac and cannot show headroom. | partly accepted | Accepted: D3 headed protocol, settle, first window discarded, minimum samples, no captures during the window. The GPU string is read per call, software renderers flagged, and draw calls and triangles added. The proposal says "smoke signal, not a GPU budget". Deferred: a headroom stress probe or GPU timers stay unavailable until a timer capability ships. Revisit when `dpr-antialiasing` needs a headroom reading. |
| A1-10, A3-15 | major | Linear-luminance bands and the blank and flat thresholds misread a dark chiaroscuro look. | accepted | D4 Oklab `L`. Thresholds calibrated on the three shipped rooms (task 3.1). Spec "A dark but valid room is not blank". |
| A1-11 | minor | The rectangle frame and the pixel-ratio cap were unspecified. | accepted | D2 rectangles in canvas CSS px. The summary reports the renderer pixel ratio and buffer size, and `analyse` takes the scale. |
| A1-12 | major | ffmpeg protocol and filter injection, output-over-source, unbounded decode. | accepted | D6 input rules: `file:` with a protocol whitelist, leading `-` and schemes refused, overlays from timestamps and letters only, no `-y`, pixel caps, actual excerpt timing. The spec media requirement is rewritten. |
| A1-13 | major | `playwright cli list` lists sessions, not browsers, and the command surface was unchecked. | accepted | D7 browser check through the cache path and an open/close probe. The doctor parses `--help --json` against the smoke's command list. Fixture test of real help output. |
| A1-14 | minor | Smoke process groups, `kill-all` fallback, timeouts and output caps. | accepted | D7 detached spawn, imported `terminateProcessTree`, session `kill-all` fallback, timeouts, `1 MiB` caps, no distance assertion. |
| A1-15 | minor | Pose drift between variants under wall-clock simulation. | accepted | D5 capture protocol pauses with `P` and checks the sidecar pose tolerance. Spec "A drifted pose is rejected". |
| A1-16 | minor | The new skill's `.claude/skills` link was unchecked. | accepted | Task 5.2 adds a link check for every project skill. Clean-architecture scenario. |
| A1-17 | nit | Code-unit order, Zod cursor, entity uniqueness, same-origin callers. | accepted | D2. |
| A1-18 | nit | The summary and graph disagree mid-swap. | accepted | Spec: camera fields and rectangles are null while warming. Task 2.3 warming test. |
| A1-19 | nit | ESLint Node globals for `scripts/playtest/`. | accepted | The tasks preamble requires confirming before relying on them. |
| A1-20, A3-16 | nit/minor | Offline smoke, and eval reaching non-contract page calls such as stage-lab saves. | accepted | D7 route blocks external requests. The play workflow allows contract-only page calls and no lab saves (spec, play passes). |
| A2-03 | major | The degraded rule contradicted the spec, and there was no media-helper check. | accepted | D7 core/capability table. Spec doctor requirement rewritten with the roll-up. |
| A2-04 | major | Skill docs referenced the library, smoke and matrix created later. | accepted | Reordered: group 4 (library, doctor, smoke, matrix) precedes group 5 (skill). |
| A2-06 | major | Stable canary versus shipped launch was undefined. | accepted | D7: they coincide until a second pack or fixture selection exists, so one recorded run. The matrix `canary` field is defined. |
| A2-07 | major | The entry schema contradicted the decline rule and lacked the seed and mapping. | accepted | D8 schema: letter-only `owner_pick`, `shuffle {seed, order}`, scope, status, preference and round kinds. Task 4.1 rejects `none`. |
| A2-08 | major | The baked-specimen variant conflicted with the Non-goals and needed a bake harness. Two scenes did not match "one scenario". | accepted | D5: a procedural `DataTexture` in a throwaway edit, inspired by a licence-checked study, with no external pixels. One scenario (yard), and the hall as an optional second sheet. |
| A2-09 | major | Owner-judged tasks lacked exit paths, and 5.2 was not a judge round. | accepted | Group 6 preamble: pick, decline and defer outcomes with commit shapes. 6.3 is a single-variable round with play and media before it. 6.2 is conditional. |
| A2-10 | major | The config context says "links all ten workflows". | accepted | Task 4.4 rewords it to "every project workflow" under document integrity and re-measures the budget. |
| A2-11 | major | The one-skill deviation was under-justified, and the AGENTS trim was bundled with the skill. | accepted | D1 states routing as the reason and flags the departure for owner approval. Task 5.1 is a separate trim with a no-loss map. |
| A2-13 | major | `analyse` wrapper, malformed-input and media argument tests were missing. | accepted | Tasks 3.1 and 3.2 test lists. |
| A2-14 | major | The parked list, Where-facts-live, the design README scope and the commit type. | accepted | Task 4.1 edits all three. Commit `feat(design)`. |
| A2-15 | minor | `docs_truth.test.ts` was edited in three tasks. | accepted | New `playtest_boundary.test.ts` and `playtest_tooling.test.ts`. |
| A2-16 | minor | The size justification was partly false. | accepted | The tasks preamble is rewritten, offering a pilot split as an alternative. |
| A2-17 | minor | The official Playwright skill install was dropped. | accepted | Task 1.1 and D10 add `install --skills agents --global`, with no Playwright test config needed. |
| A2-18 | minor | Several scenarios had no evidence, or only conditional evidence. | accepted | Task 7.1 G6 matrix with not-applicable reasons. Synthetic withhold and decline tests in 3.3. 6.4 checks the try-case handoff. |
| A2-19 | minor | Citation rules forbid roadmap ids in new live guidance. | accepted | Tasks preamble and D11 note. |
| A2-20 | minor | The roadmap row note goes stale, and the scope is outdated. The inbox should stay untouched. | partly accepted | Task 1.1 updates the scope and removes the note at the first apply commit (the proposal workflow does not edit the roadmap, following `05d-locomotion-footprint`). Non-goal "inbox stays unprocessed". |
| A2-21 | nit | The smoke hard-coded `w`. | accepted | D7: the key is read from the matrix `controls` surface. |
| A2-22 | nit | `finding-inventory.md` did not exist. | accepted | This file. |
| A3-01 | major | The sheet viewing path was undefined, it was downscaled, and the readings primed the pick. | accepted | Spec "comparison sheet is viewable without loss". D5: local offline HTML, `2×2` at the owner's screen size, full and 1:1 links, readings folded until reveal. |
| A3-02 | major | The shuffle and bias handling were under-specified, and bundle picks were unattributable. | accepted | D5 `crypto.randomInt` seed written before the sheet, neutral labels, reveal command. Attribution round 6.2. `preference_kind`. Review-process rule against citing an unconfirmed preference. |
| A3-05 | major | HUD in captures, warming, lab mode and display scale contamination. | accepted | Spec "Judging captures match what the owner sees". D5 canvas-only `--hires` captures at the owner's device scale, sidecar gating. |
| A3-06 | major | The instruments were weaker than framed: bbox dilution, palette resemblance, WCAG misuse, three bands mirroring the ramp. | partly accepted | Accepted: medians and percentiles, surround excluding other rectangles, `ΔL` labelled descriptive with no thresholds, five bands by default with three also reported, CVD and greyscale views. Deferred: per-entity silhouette masks need an off-screen render pass, which conflicts with the read-only contract. Revisit when a debug-views capability ships. |
| A3-07 | major | Recipe loss: picks could not be rebuilt, and specimen pixels clashed with the no-external-pixels rule. | accepted | D8 variant patches against `build_commit`, with parameters. The procedural texture is agent-authored, so no external pixels exist. Spec "A picked variant can be rebuilt". |
| A3-08 | major | The library could not support growth or supersession. | partly accepted | Accepted: scope, status, supersedes, preference kind and capture parameters. Status changes only by owner instruction recorded in the superseding entry. Partly: pruning is an owner-instructed archive, not an automatic retention rule. |
| A3-09 | major | The governance rule had no teeth. | partly accepted | Accepted: an architecture test requires the proposal section on active changes and blocks completed tasks under `unverified`. The matrix gains path globs. Deferred: automatic diff-to-glob classification remains a reviewer duty, because the checks cannot see a proposal's future diff. Revisit if reviews miss a surface. |
| A3-10 | major | Licence and provenance were asserted, not verified, and installers were unpinned. | partly accepted | Accepted: per-file source, commit, author and licence in studies. Specimens are used as inspiration only. External skills are pinned by commit in the matrix and the doctor compares them. Rejected: checksums for Homebrew and Playwright installers. These are owner-run developer installs outside the repository, and pins plus the doctor catch drift. |
| A3-11 | major | The variant set was too narrow for "best out of Three.js". | partly accepted | Accepted: a five-band ramp variant, a follow-up round list (tone mapping, fog, key and rim, outline, antialiasing at measured cost, a real-game target still for private study), and `threejs-postprocessing` added to D10. Not in this change: running every follow-up round; they run on request. |
| A3-12 | major | Accessibility was absent from the loop, and the readability link was thin. | partly accepted | Accepted: greyscale and deutan/protan views, a visual-condition question to the owner, tier and reserved-hue readings consumed by the readability change. Deferred: reduced-motion judging needs motion capture; stills state that motion was not assessed. |
| A3-13 | minor | Contract extension as content scales. | partly accepted | Accepted: a `lights` query and exported TypeScript types. Rejected: `minAgentVersion` negotiation; the major version plus capability discovery already serves that purpose. |
| A3-14 | minor | The owner loop was proven only at the end, after the schema was frozen. | accepted | Task 3.3 owner dry-run sheet before 4.1 fixes the library schema. |
| A3-17 | nit | "No owner wording" was stated too strongly. | accepted | Proposal and inbox context say "found in the repository". Round one asks the endorsement question. |

## Delta audit

The delta audit (D) reviewed the owner-requested additions O-06 and O-07, on `sonnet`.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| D-01 | major | The circle rule ("radius against half the larger bounds side") gives false mismatches for conservative circles, octagonal cylinders and non-uniform scale. | accepted | D12: circles are tested for containment, and spare radius is a descriptive reading. Spec "A conservative circle". Fixtures in 4.3. |
| D-02 | major | Per-prop bounds were compared with per-part footprints, and yawed boxes with world-axis bounds. | accepted | D2 per-part `drawnExtent` from transformed vertices, joined by `partIndex`. D12 compares rectangles in the footprint's local frame. Spec "A yawed box". |
| D-03 | major | The overhead-gap classification was backwards: overhead parts over-block. | accepted | D2 per-part `heightRange` and entity height. D12 classifies parts above head height as known overhead blocking. Spec scenario. Proposal wording fixed. |
| D-04 | major | The walk-stop procedure was undefined for yawed faces, off-centre approaches, camera-relative keys, other obstacles and exact clipping. | accepted | D12 walk pass: planned approach within `0.1` m, camera-relative keys from the summary, first contact at below `0.1` of walk speed, signed clearance by the movement formula, `nearestLimit` obstruction, sub-step band. Spec "Clearance at first contact" and "Contact with something else". |
| D-05 | major | `requestPortal` cannot be reached from the page, and door changes contradicted the contract-only and no-edit claims. | accepted | D12 door pass clicks the door's screen rectangle in the player view (the game's own input), cycles states, waits a frame, restarts paging after crossing, and reloads at the end. The spec play-pass rule allows game changes only through real input. `closed` and `barred` are not distinguished. |
| D-06 | major | Stale mesh matrices after a state change give false door mismatches. | accepted | D2 `drawnTick`, with drawn fields null while lagging. D12 compares only at equal ticks, with retries. Spec "Mesh extents behind a state change". |
| D-07 | major | The new queries did not fit the paging and record requirement or the join key. | accepted | Spec queries requirement covers footprints and doors with `(propId, partIndex)` order. D2 cursor shape. `propId` equals the prop placement id. Resident-space only. |
| D-08 | major | The footprint tests were tautological, with slop possibly counted twice. | accepted | Task 2.1 equivalence test (walk into the placed shape, clearance `0.22` m plus a sub-step, for each hinge state) and a slop-once assertion. D2 states that extents include the slop. |
| D-09 | minor | Door targets come from blueprints, the floor is pre-inset, and `index.ts` was uncounted. | accepted | D2 targets via `coordinator.getRegistry()`. `getWalkableFloor` documented as inset. Task 2.1 lists `src/domain/index.ts`. |
| D-10 | minor | The probe cap contradicted "every prop", and there was no ledger path. | accepted | D12 continuation runs until nothing is unreached. Task 6.5 split from 6.4, with `npm run defects -- add` and reconcile. |
| D-11 | minor | The numeric comparison was manual, with no fixture evidence. | accepted | `probe-core.mjs` pure functions with mismatch fixtures (task 4.3). Spec "Synthetic mismatches are detected". The ajar-leaf blocking case is noted as a real content finding. |
| D-12 | minor | No consumer until 2.3, and the claim that the hot path was unchanged was slightly false. | accepted | Task 2.1 notes the interim state. The helper returns the object `blockerLimit` needs. Step timing is measured before and after, and D11 says "behaviour unchanged". |
| D-13 | minor | Stale labels, counts and pointers. | accepted | O-06 label, task counts (now twenty), proposal-reviews task list, this section, and the Impact code list fixed. |
| D-14 | major | The D13 reveal-fold differences had no builder or test, and the fairness target was undefined with a reference. | accepted | D13 round `targets` and `tuning_target`. Task 3.3 test. Spec "Differences from reference targets". |
| D-15 | minor | Reference analysis: no-palette mode, clip-frame aggregation, letterbox, colour handling. | accepted | D4 optional palette and `ignore` regions. D13 named frames per shot with a pooled median, sRGB BT.709 extraction, HDR refused, scene-cut flags. Tests in 3.1 and 3.2. |
| D-16 | minor | The rules for storing reference pixels were scattered. | accepted | D13 single storage rule. The spec prototypes requirement forbids committing reference pixels. Task 6.5 checks `git ls-files`. |

## Task 1.1 review

Two independent task reviewers on `sonnet` (Claude list step 1, no fallback): R1 correctness, edges, safety and document fidelity; R2 architecture, spec adherence, coverage and document coherence. The owner added a requirement during the task: what is written and installed must work for any agent harness. The primary agent checked the harness claims against the [Codex skills documentation](https://developers.openai.com/codex/skills) (user folder `$HOME/.agents/skills`) and the [Cursor skills documentation](https://cursor.com/docs/skills) (reads `~/.agents/skills`, `~/.cursor/skills` and, for compatibility, `~/.claude/skills`). The README snippets were syntax-checked in bash and zsh and run twice against a throwaway home folder.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T11-R1-01 | major | The `<pinned commit>` placeholder is a shell redirect and the README had no source for the pin. | fixed | The script reads `THREEJS_SKILLS_PIN` and stops when it is unset (tested, exit 1). The README says the matrix will record the pin and that until then it is in the installing change's evidence. Pin used here: `0e181866f095b5f06d005133876e926515390d95`. |
| T11-R1-02 | major | The fixed clone path fails on a rerun or upgrade. | fixed | Clone into `mktemp -d`, removed afterwards. Two consecutive runs pass. |
| T11-R1-03 | major | `cp -R` into a missing `~/.agents/skills` silently copies contents into the wrong folder. | fixed | `mkdir -p ~/.agents/skills` before the loop; each skill folder is removed before its copy, so upgrades replace rather than merge. |
| T11-R1-04 | minor | `ln -sfn` nests a link inside an existing real folder. | fixed | The link loop skips a real folder with a message (tested). |
| T11-R1-05 | minor | The upgrade wording left the delete targets and dangling links unclear. | fixed | The upgrade reruns the copy script, which replaces only the six Three.js folders; the Playwright skill reinstall names its folder. |
| T11-R1-06 | minor | Harness folder claims, the system Chrome fallback and the GPU brands were unsubstantiated. | fixed | Harness claims checked against vendor documentation (above). Cursor reads the shared and Claude folders, so the Cursor links created earlier in this task were removed from this machine and the README warns against duplicate links. The system Chrome remark and GPU brands were removed ("an integrated and a discrete GPU"). |
| T11-R1-07 | minor | The roadmap scope omitted attributed patterns, the with/without comparison, the canary and the reference study. | fixed | Roadmap scope extended to name them. |
| T11-R1-08 | nit | Other checks (flags against the 1.65.1 help, anchor slug, ffprobe bundled, `.gitignore`) are clean. | no change | — |
| T11-R2-01 | major | The shared-copy-plus-links layout is not recorded in design D7, D9 and D10 or in tasks 4.2 and 4.4, so the doctor and matrix could check Claude only. | accepted | Planning follow-up for the owner, before task 4.2, via the update-change workflow: D10 states the shared copy and the README's harness folder list; the doctor checks the shared copy, then each listed harness link (a missing link is `degraded`); the matrix `harness locations` lists the shared folder plus each linked folder; 4.4 records the Three.js pin. Not applied in this task, which is limited to setup docs. |
| T11-R2-02 | minor | `~/.cursor/skills` in the README could be read as contradicting the project rule against `.cursor/skills`. | fixed | The Cursor links are gone, and the README says these are per-user folders outside the repository and that project skills stay in the repository's `.agents/skills`, linking the agent guide. |
| T11-R2-03 | minor | Rerunnability gaps in the copy block (as R1-02, R1-03). | fixed | Same fix as R1-02 and R1-03. |
| T11-R2-04 | minor | The maintenance matrix and look library are referenced before they exist. | fixed | Both are now marked "planned and not yet present". Tasks 4.1 and 4.4 already edit the matrix and library homes; R2-01's planning update adds a check that they update this README section, and that 4.2 and 5.2 add command pointers here. |
| T11-R2-05 | minor | The GPU brand claim is unsourced. | fixed | As R1-06. |
| T11-R2-06 | nit | The proposal Impact still says "this row's scope and note"; the parked art-surface row is owned by task 4.1. | accepted | The note removal is what the task asked for; the wording is left to the R2-01 planning update. Task 4.1 owns the parked row. |
| T11-R2-07 | nit | No test asserts the `agent-playtesting-tools` anchor exists (G6 gap). | deferred | Owner: task 4.4, whose playtest reference checks cover README pointers; added to the R2-01 planning update. |

**Task 1.1 evidence (2 Dec 2026).**

- **Installed:**
  - Playwright 1.65.1 (global npm);
  - Chromium build 1255 and its headless shell;
  - the `playwright-cli` skill in `~/.agents/skills`;
  - six Three.js skills copied at `0e181866f095b5f06d005133876e926515390d95`, linked into `~/.claude/skills`;
  - Homebrew 7.0.19.
- **Not yet installed:** FFmpeg. Homebrew is compiling it and its dependencies from source on macOS 26.6.2 x86_64. The owner chose to let it finish and move on. Its version is recorded by task 3.2, which first needs it.
- **Checks:**
  - `docs_truth` 17/17;
  - `roadmap:next` shows the change as active;
  - final `npm run verify` has four PASS. An earlier run during the compile failed two loopback HTTP tests, which passed in isolation (35/35); the cause is attributed to load;
  - `defects reconcile --check` ok, with 23 active and 59 resolved;
  - the README snippets were checked as above;
  - G5 used the bootstrap inventory.

**Task 1.1 supplement: planning update (2 Dec 2026).** At the owner's request, after task 1.1 was committed, the update-change workflow folded the harness-neutral layout into the plan. It resolves T11-R2-01, R2-04, R2-06 and R2-07:

- design D7 (harness links row), D9 (shared folder first, the Three.js pin, two new rules) and D10 (the any-harness layout);
- the doctor requirement and its "A dangling harness link" scenario;
- the playtest reference checks and their two new scenarios;
- tasks 4.1, 4.2, 4.4 and 5.2 (tests and README pointers);
- the proposal's Impact and specialist-skills wording.

The rows above stay as committed.

## Task 2.1 review

Two independent task reviewers ran on `sonnet` (Claude list step 1, no fallback):

- **R1:** correctness, edges and performance.
- **R2:** architecture, spec adherence, coverage and docs.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T21-R1-01 | minor | `getPlacedCollisionFootprints` exposed live `halfExtents` and `getWalkableFloor` the live floor, so a consumer could mutate movement geometry. | fixed | The accessors return copies (rectangle extents and floor). The new session test "returns copies…" mutates both results and rereads. The domain helper still shares the stored extents, which is deliberate (no copy on the hot path) and pinned by the domain identity test. |
| T21-R1-02 | minor | The equivalence window (one sub-step at 1.4 m/s, about 0.023 m) let a 0.02 m rectangle inflation pass. | fixed | The test walks at 0.1 m/s (window about 0.0017 m). A scratch mutation inflating rectangles by 0.02 m now fails the test. The file was restored and its rerun passes. |
| T21-R1-03 | nit | The circle path allocates one extra short-lived object per circle per sub-step. | no change | The measured cost is within noise (evidence below), and the limits array keeps its previous shapes. |
| T21-R1-04 | nit | Non-finite blocker fields are not validated. | no change | They are unreachable: geometry comes from schema-validated stage and shape data, and movement already behaved this way. Task 2.3's serialiser must treat non-finite values as an error. |
| T21-R1-05 | nit | The session door test checks only the yaw change. | no change | The domain equivalence test covers placement against movement. |
| T21-R2-01 | minor | The step timing evidence was not recorded. | fixed | Recorded below. |
| T21-R2-02 | minor | The design names `centre` and `yaw`; the code uses `center` and `yawRadians`. The yaw convention is unstated. | fixed | Design D2 has an implementation note with the field names, the radians unit, the mapping of local +X to world `(cos yaw, -sin yaw)`, and the copy behaviour, for task 2.3 and D12. |
| T21-R2-03 | nit | The application README sentence on portal leaves read ambiguously. | fixed | It now reads "that accessor does not expose portal leaves…". |
| T21-R2-04 | nit | `partIndex` counts blockers, not shape parts. | no change | The two are identical, because the geometry has one blocker per part in part order and the renderer has one mesh per part. Task 2.3's part-mapping contract test pins the join. |

**Task 2.1 evidence (2 Dec 2026, reference Mac).**

- **Step timing:** a scratch benchmark (not committed) ran 2000 `stepDirectLocomotion` calls at 1/60 s, with three direct bodies and 40 blockers, half rectangles and half circles. Each run reports the median of 9.
  - **First refactor:** the placed shape carried `propId`. The median rose from 0.105–0.119 ms to 0.135–0.171 ms, so `propId` was removed from the domain shape.
  - **Interleaved re-measure:** the previous code (stashed) gave medians of 0.117, 0.135 and 0.140 ms; the final code gave 0.115, 0.121 and 0.144 ms. There is no measurable change against a 16.7 ms frame.
- **Checks:** domain and application tests pass, including 8 new tests (one added after review); `npm run verify` passes all four checks; `defects reconcile --check` is ok; G5 uses the bootstrap inventory.
- **Interim state:** the new accessors have no runtime consumer until task 2.3, as planned.

## Task 2.2 review

Two independent task reviewers ran on `sonnet` (Claude list step 1, no fallback):

- **R1:** correctness, edges and performance.
- **R2:** architecture, spec adherence, coverage and docs.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T22-R1-01 | minor | No test separated nearest-rank p95 from `floor(0.95n)` or `ceil(0.95(n-1))`. | fixed | A new test pins n = 20 (shuffled 1..20: median 10, p95 19), n = 2 and n = 1. A scratch mutation to `floor(0.95n)` failed it. The file was restored and its rerun passes. |
| T22-R1-02 | minor | The publish-throttle test derived its expected text from `windowStats()`, the code under test. | fixed | It now uses the literal window `{2, 16, 50, 50}`. The PlayInput DOM round-trip keeps the derived value, because it checks only the text sink. |
| T22-R1-03 / R2-01 | minor | `swap(null)` on an empty residency increments `generation`, but the docs said "released or replaced". | fixed | The semantics are kept: every effective swap counts, and a spurious increment only restarts paging. The source comment and README were reworded. The test now starts with `swap(null)` on an empty residency. |
| T22-R1-04 | nit | A swap to the same non-failed stage rebuilds the stage and increments `generation`. | no change | Deliberate and conservative. |
| T22-R1-05 / R2-04 | nit | The header comment wrapped unevenly. | fixed | Rewrapped. |
| T22-R2-02 | minor | The spec's literal windows (16,16,17,17,50 and 16,17,18,40) were not asserted. | fixed | Added the test "matches the spec windows, including duplicate values". |
| T22-R2-03 | minor | Each call also allocates a result object and a subarray view; do not claim zero allocation. | no change | AGENTS says only "never allocate a sample array". The D11 wording "reused scratch" stays accurate. |
| T22-R2-05 | nit | The skipped-interval test also depended on time eviction. | fixed | The skipped interval is now inside the window: the expected samples are 2, the median is 16, and 900 is absent. |

**Task 2.2 evidence (2 Dec 2026).**

- **Task Verify:** FrameReadout and StageResidency run 34 tests, all passing.
- **Full gate:** `npm run verify` passes all four checks, and `defects reconcile --check` is ok.
- **Spec coverage:**
  - **Supported here:** the windowed percentile scenarios (odd, even, refilled, empty, skipped).
  - **Left for task 2.3:** the contract readings, draw calls, triangles, the GPU string and the `unrepresentative` flag.
- **Intermittent failure (not caused by this change):** one full run failed `LocalDiskBridgeHttp/storage.test.ts`, "rejects substituted root links over HTTP without touching outside data". The suite passed alone (20/20), and the next full run passed all four checks. In task 1.1, two other loopback HTTP tests failed once under load. This is reported to the owner as a candidate defect, not fixed here.

## Task 2.3 review

Two independent task reviewers on `sonnet` (Claude list step 1, no fallback): R1 correctness, trust boundary, cost and containment; R2 architecture, spec adherence, coverage and docs.

**Amendment found during implementation (recorded here, R2-04).** `worldTick` advances only with discrete effects; bodies move every fixed step without a tick, and a door change dispatches without one. The change's own ADDED requirements assumed otherwise. Revised in the same task:

- the play-shell summary now lists the discrete tick and the elapsed simulation time;
- the scenario "Focus moves under real input" expects advanced simulation time instead of an advanced tick;
- the drawn-extents requirement nulls drawn fields while the drawn frame lags the simulation state (tick, simulation time or a door's state);
- design D2 gained two implementation notes;
- D12's timing rule and the task 2.3 and 4.3 bullets were reworded to match.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T23-R2-01 | major | The DEV-block check counted braces up to the import, so an `else` branch or a later arrow body could pass. | fixed | `devBlocks` matches braces from each block start, and the import must lie inside a block. New fixtures cover after-block, `else` and later-arrow escapes. |
| T23-R2-02 | minor | The import regexes missed template-literal and chained dynamic imports and had no re-export or multi-line fixtures. | fixed | Any `import(` whose argument names the module is counted; a `typeof import(...)` is a static type import. Fixtures cover chained, template, `export *` and multi-line forms. |
| T23-R2-03 | minor | The top-level scan is a heuristic. | fixed | Documented in the test as erring towards flagging. |
| T23-R2-04 | major | The spec amendment was not recorded, and D12 still gated on tick equality. | fixed | See the amendment paragraph above. Records carry `drawnSeconds`. |
| T23-R2-05 | minor | The deviations from D2 (cursor, handles, loader, hidden-GPU flag, sort keys) were undocumented. | fixed | A D2 implementation note lists them. |
| T23-R2-06 | minor | The footprint join test was tautological. | fixed | Each crate-stack box footprint centre equals its drawn extent centre, and its half-extents equal the drawn half-extents plus 0.03 m. Each prop's part count equals its footprint count. |
| T23-R2-07 | minor | The entity height assertion was weak, the warming test covered props only, and off-screen was tested only on `VertexBounds`. | fixed / accepted | The height range is bounded and `drawnSeconds` is pinned. Off-screen stays a `VertexBounds` unit test, because the shipped camera rarely sees a prop off screen. |
| T23-R2-08 / R1-05 | minor | The page's drawn-frame recording was re-implemented in the test harness, not exercised. | fixed | `createDrawnFrameRecorder` is exported from `browserMain` and used by both the page and the harness. |
| T23-R2-09 | minor | Non-finite values were not rejected (T21-R1-04 follow-up). | fixed | `plain()` rejects non-finite numbers as `port_failed`, and a test covers it. |
| T23-R2-10 | minor | `spaceId` and the lists followed the session's next stage while `stageId` and `generation` followed the residency, for one frame. | fixed | Every list follows the residency's stage through a `stages` handle. A test covers the window between a focus change and the swap. |
| T23-R2-11 | nit | Test guides do not mention the new suites. | deferred | The tests README and AGENTS are owned by task 3.1 onwards, which already lists them. |
| T23-R1-01 | minor | Geometry partly behind the camera gave a rectangle that was too small. | fixed | Any vertex at or behind the camera plane makes the rectangle null (documented). A long-slab test covers it, with new centring and canvas-clipping assertions. |
| T23-R1-02 | minor | A `null` request threw, and object cursors were echoed and frozen. | fixed | A `null` request is accepted, and the cursor is echoed as `String(...)`. A test covers both. |
| T23-R1-03 | minor | Sorting, slicing and cloning ran outside the failure boundary. | fixed | All of it now runs inside `try`. A test covers a non-array port. |
| T23-R1-04 | minor | Paging skipped records that share a sort key. | fixed | Keys break ties with the record id. A test pages three props sharing one semantic id at limit 1. |
| T23-R1-06 | minor | Session view changes between frames left a stale camera. | fixed | The recorded view is compared with the current one, and a test covers a zoom toggle while paused. |
| T23-R1-07 | minor | Entity position is world state, but its drawn rectangle comes from the interpolated pose. | accepted | Documented in the interfaces README; the gap is at most one fixed step. |
| T23-R1-08 | minor | The purity test could not detect matrix or bounds calls. | fixed | Spies on `updateMatrixWorld`, `updateWorldMatrix`, `computeBoundingBox`, `computeBoundingSphere` and `Box3.setFromObject` must record no calls during each read sweep. |
| T23-R1-09 | minor | The generation clause was not isolated, and screen conversion was loosely checked. | fixed | A paused away-and-back swap leaves only the generation different. Scratch mutations removing the generation clause or the view clause each failed one test, and the file was restored. A centred box maps to the canvas centre. |
| T23-R1-10 | nit | Production builds recorded drawn frames for nothing. | fixed | The recorder is created only when `import.meta.env.DEV` is true. |
| T23-R1-11 | nit | A loader that throws synchronously could escape. | fixed | The load is wrapped in `Promise.resolve().then(load)`, and a test covers it. |
| T23-R1-12 | nit | The boundary checks are heuristic, and the design said Zod for the cursor. | fixed | Both are documented: the heuristic in the test, the hand validation in the D2 note. |
| T23-R1-13 | nit | Prop `yawRadians` excludes the hinge. | accepted | Documented. Footprints carry the effective yaw. |

**Task 2.3 evidence (3 Dec 2026).**

- **Contract and boundary suites:** the contract suite passes 30 tests and the boundary suite 4.
- **Production build:** `npm run build` produced a single bundle (`index-*.js`). `grep -rl "__UPLIFT_AGENT_PLAYTEST__\|agentPlaytestContract" dist/` exited 1, so neither string is present.
- **Live check:** in `npm run dev`, a headed `playwright cli -s=uplift-contract` session read `summary()`, `frameTiming()` and `props({limit:2})` through `eval`. It reported:
  - **Stage:** `stage_player_chambers` drawing at generation 1, focus `char_player_operative` at `[8,0,1]`, camera `tracking_volume`, stage origin `[7,0,-0.5]`.
  - **GPU:** `ANGLE (Intel, ANGLE Metal Renderer: Intel(R) UHD Graphics 630, Unspecified Version)`.
  - **Frame timing:** 283 samples, median 16.7 ms, p95 17.7 ms, max 175.6 ms, 23 draw calls, 304 triangles.
  - **Props:** prop records with drawn part extents.
  - **Capabilities:** the seven unavailable ones.
  - **Console:** only a pre-existing `favicon.ico` 404.

  That run predates the review fixes (no `drawnSeconds`). A second run on the final code, shortly after load, reported generation 1 drawing at `simulationSeconds` 1.52 with `drawnSeconds` 1.52 on the operative and a barrel part; the operative's height range was 0.67 to 1.84 m. Frame timing was 79 samples, median 16.8 ms and p95 33.1 ms, early in the window. A rebuilt production bundle again contained neither string (`grep` exit 1). The session was closed and port 5173 checked free.
- **Full gate:** `npm run verify` passes all four checks, and `defects reconcile --check` is ok.

## Task 3.1 implementation findings

The calibration walk was the first time an agent played the build through the contract. Every movement used held keys, as a player would: one Playwright `run-code` call per hold presses the key, waits on a contract condition every animation frame, and releases it. This follows the owner's instruction of 3 Dec 2026: "no taps, key holds only unless the task specifically calls for small adjustments". It surfaced the following.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T31-P-01 | minor | The `doors` query reports a door's blueprint target even when the resident room is that target. From the chambers, `prop_chambers_door` named the chambers. | open defect | `RDAP-DOOR-TARGET-01` in the ledger, owned by this change. Task 3.1 is at its file cap, so the fix is unplanned work for the owner to schedule: a small follow-up commit or the closing task 7.1. |
| T31-P-01 (update) | minor | As above. | fixed | The owner scheduled it as task 2.4 on 3 Dec 2026 ("do 2"). The doors adapter now names the far side, and the defect is in progress, then verified with the task 2.4 evidence. The earlier row is kept unchanged.
| T31-P-02 | major (process) | `playwright cli screenshot canvas` includes the development HUD drawn over the canvas (waypoint buttons, readout text), which would distort every reading. The design calls for canvas-only captures. | accepted | The calibration captures hid `[data-shell-layer="dev-hud"]`, waited two frames, captured the canvas and restored the layer. The README now warns about the HUD. Owners: task 4.2 (smoke capture), task 3.3 (sheet captures) and task 5.2 (`play.md` capture procedure) must use the same hide-capture-restore step. |
| T31-P-03 | minor (process) | Polling the contract through separate CLI calls (about a second each) overshot targets while a key was held, and the operative ended pinned in a corner. Taps would fix the overshoot but do not play like a player. | accepted | Holds are released from inside the page with `page.waitForFunction(..., { polling: 'raf' })`, so a release lands within a frame. Task 5.2's `play.md` documents this hold pattern, and task 4.3's probe uses it. |
| T31-P-04 | minor (content observation) | The record hall doorway's jambs stand at z = -2.6 inside the chambers, whose floor runs to z = -5.28. The operative could walk around the doorway and end up behind the ajar leaf, still in the chambers. | recorded | Content geometry for the collision probe (task 4.3) and the pilot room probe (task 6.5) to report. Not changed here. |
| T31-P-05 | info | Captures through Playwright are at the browser's device scale (2400×1978 for a 1200×989 canvas), so a capture exceeds 4 megapixels and dominant colours use a stride. | recorded | The summary's canvas sizes let tools convert. Task 3.3 fixes capture scale for judge sheets. |

**Task 3.1 evidence (3 Dec 2026).**

- **Tool:** FFmpeg and ffprobe 9.1 (Homebrew), completing the task 1.1 install record.
- **Route:** the headed `uplift-cal` session at http://127.0.0.1:5173 walked from the chambers to the yard, back to the chambers, then to the record hall. It used held keys only: A until x ≤ 6.05, S until the yard, W until the chambers, D until x ≥ 6.95, W until the hall.
- **Captures:** each room was captured with the HUD hidden. The files stay under `.playtest/calibration/` (ignored).

| Room | SHA-256 (first 12) | p99 L | L std | median L | bands over 2 % (of 5) |
| --- | --- | --- | --- | --- | --- |
| chambers | a9808b632277 | 0.2921 | 0.0217 | 0.284 | 1 |
| yard | 65badc6d981f | 0.2921 | 0.0326 | 0.284 | 1 |
| record hall | 3b04626451d2 | 0.2921 | 0.0212 | 0.284 | 1 |

- **Thresholds:** half the lowest room value gives blank 0.146 (from p99 L 0.2921) and flat 0.0106 (from L std 0.0212). With these thresholds `npm run playtest:analyse` flags none of the three captures.
- **Value observation:** every room puts its pixels in a single one of five lightness bands around L 0.28. This is a descriptive reading for the owner's base-look round (task 6.1), not a verdict.

## Task 3.1 review

Two independent task reviewers ran on `sonnet` (Claude list step 1, no fallback): R1 covered correctness, numerics, trust boundary and cost; R2 covered architecture, spec adherence, coverage and docs. Both verified the Oklab constants and the Machado 2009 matrices against their sources. R2 also reproduced the calibration readings and hashes.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T31-R1-01 | major | `out === absolute` was a string comparison, so a case-folded `--out` on APFS replaced the source image. `--out` could also overwrite the input JSON or any other file. | fixed | A report must be a `.json` file under `<cwd>/.playtest/`. This is checked lexically before any directory is created, then by real path to catch links. An existing target is compared with the image and the input by device and inode. Tests cover output outside `.playtest`, a non-JSON output, and a case-folded output onto the input JSON. |
| T31-R1-02 | major | ffmpeg's image2 demuxer expanded `%d` in a `file:` name, so it decoded a different file from the one hashed. | fixed | The image is read once and hashed, then the same bytes go to ffprobe and ffmpeg on stdin (`-f image2pipe`, `-protocol_whitelist pipe`, `pipe:0`). A test checks that no file name reaches a tool argument and that stdin carries the hashed bytes. A real-FFmpeg check analysed a black `a%d.png` next to a white `a1.png` and read black. |
| T31-R1-03 | major | Autorotation reflowed EXIF-rotated pixels into the probed geometry with exit 0. | fixed | `-noautorotate`, so the pixels are read as stored, and the report notes that orientation is ignored. A test asserts the flag. A real rotated-JPEG check was not run, because no EXIF writer is installed (limit recorded). |
| T31-R1-04 | major | Dominant-colour sampling above 4 MP aliased against even row widths. | fixed | The sampling grid's column offset steps with each row. A 64×64 alternating-column test with a 2,048-pixel full-scan option (an even stride of 2, as above 4 MP) reads a 50/50 split, and a scratch mutation back to linear stepping failed it before being restored. A first 2048×2048 version timed out under parallel verify, so the full-scan limit became an analysis option. |
| T31-R1-05 | minor | Per-pixel `ignore.some`, `signals.some` and a quadratic ring check, with unbounded arrays. | fixed | Ignore, signal and rectangle coverage are rasterised once. Every input array is capped at 64 entries, and a schema test covers the cap. |
| T31-R1-06 | minor | The whole file was read before any size cap, and the JSON input had no cap. | fixed | `lstat` size caps apply before reading: 256 MiB for images, 1 MiB for input JSON. |
| T31-R1-07 | minor | HDR and wide gamut were not refused (D13), and alpha was silently dropped. | fixed | ffprobe reports transfer, primaries and pixel format. PQ, HLG and BT.2020 sources are refused with exit 2. Alpha and palette formats are noted in the report. Tests cover both. |
| T31-R1-08 | minor | A fully ignored frame passed with null readings. | fixed | Exit 2, "ignore regions cover the whole frame", with a test. |
| T31-R1-09 / R2-01 | major / minor | The real runner was untested: missing-tool mapping, overflow, stdin, timeout. There was no stderr in messages and no timeout. | fixed | `runTool` gained a 60 s kill and is tested with Node child processes for ENOENT (with the setup pointer), overflow, stdin echo and a timeout. Refusal messages carry a short stderr tail. Exit 3 is tested for both ffprobe and ffmpeg. |
| T31-R1-10 | nit | LUT and allocation costs, the lower-middle median convention, achromatic reserved hues, stale tmp files, `--` prefix, `a:b.png` false positive, format sniffing. | partly fixed | The median convention is now documented in the core. Image-only demuxing (`image2pipe`) closes the format-sniffing point. Cost stays acceptable: the reviewer measured 14 s and 1.46 GB at 16 MP. The other points are accepted as safe or negligible. |
| T31-R1-11 | minor | Test gaps: the blank boundary, deutan, the tiers sum, hue wrap, stride, output cases, `%d` names, a short frame. | fixed | Tests were added for the 98.5 % and 99 % blank boundary, exact deutan red, exact greyscale red, exact tier bands, a negative-angle hue match, stride, the output cases and the stdin-only arguments. |
| T31-R2-02 | minor | `--out` was unconfined and undocumented. | fixed | As T31-R1-01, and documented in the README. |
| T31-R2-03 | minor | Undecodable and over-cap messages did not name the input. | fixed | Every refusal names the input, and the tests assert the name for each case. |
| T31-R2-04 | minor | Weak assertions: deutan, greyscale, ignore not checked for every reading, tiers, over-cap decode, untested D6 paths. | fixed | Ignore is now tested against figure-to-ground, tiers and reserved hues. Over-cap is tested to never call ffmpeg. There are new tests for symlinks, directories, non-JSON input and the schema limits. |
| T31-R2-05 | minor | The stride is applied only to dominant colours. That was undocumented. | fixed | Documented in the core. Every other reading uses every counted pixel, which is the more accurate reading of D4. |
| T31-R2-06 | nit | README `--out` wording, the test guides' claim about injected fs, and the wording on room values. | fixed | README, tests README and AGENTS reworded. Calibrated thresholds are named as the one exception. |
| T31-R2-07 | nit | Whole-file read, `%` names. | fixed | As T31-R1-02 and R1-06. |
| T31-R2-08 | info | `RDAP-DOOR-TARGET-01` is well formed, but not yet a task. | open | The owner was asked whether to schedule it as recorded task 2.4 or under the closing task 7.1. |
| T31-R2-08 (update) | info | As above. | closed | Recorded as task 2.4, which `tasks.md` lists, with the task count raised to twenty-one.

**Supplementary evidence (3 Dec 2026, after the fixes).** The rewritten wrapper reproduced the three calibration readings exactly (identical hashes, p99, standard deviation, no flags; pixel format rgb24). The suite has 19 tests.

## Task 2.4 review

Two independent task reviewers ran on `sonnet` (Claude list step 1, no fallback): R1 covered correctness and consistency with movement; R2 covered architecture, spec, coverage, docs and process. R1 traced the coordinator's portal edges and `tryPortalCrossing`. From the authored room, crossing lands on the blueprint target. From the target room, it lands on the blueprint's own space and waypoint. That is what the fix reports.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T24-R1-01 / R2-01 | minor | Design D2, the play-shell door requirement and task 2.3 wording still said "blueprint targets". | fixed | D2 has a task 2.4 implementation note. The requirement now says "the space on its far side from the resident space", and a new scenario, "A door read from either side", was added. Task 2.3's bullet stays as committed history; task 2.4 records the change. |
| T24-R1-02 | minor | A blueprint with only one target id was reported as linked, though movement creates no edge for it. | fixed | A blueprint missing either target id reports no target, matching `portalEdgesFromRegistry`. Documented in the README and D2. |
| T24-R1-03 | nit | `blueprint.spaceId` and `waypointId` may differ from the registry's waypoint-to-space lookup that movement uses. | accepted | They coincide for every starter prop. A mismatched blueprint is a content error for registration validation, not the contract. |
| T24-R1-04 | nit | The changed door assertion (`not.toBe(CHAMBERS)`) would pass on null. | fixed | It also asserts that both target fields are non-null. |
| T24-R2-02 | nit | The neither-side null branch is untested. | accepted | It cannot occur for a resident stage in the starter pack. It is documented as defensive in D2. |
| T24-R2-03 | minor | Task 2.4 was not in `tasks.md`, and the counts were stale. | fixed | Task 2.4 is added after 2.3. The task count reads twenty-one in `tasks.md` and `proposal.md`, and task 7.1 names the fix. |
| T24-R2-04 | minor | Ledger sequence: open, then in progress, then verified with evidence; resolved only at archive. | accepted | `RDAP-DOOR-TARGET-01` moves to `in_progress` with this commit, and to `verified` in a follow-up commit citing the fix commit and this evidence. |

**Task 2.4 evidence (3 Dec 2026).**

- **Contract suite:** 31 tests pass. The new test reads the chambers and the yard: `prop_chambers_door` gives the yard and `wp_glass_yard_threshold` from the chambers, and the chambers and `wp_player_chambers_threshold` from the yard. `prop_record_hall_door` gives `space_record_hall` and `wp_record_hall_entry` from the chambers. `prop_record_hall_postern` gives `space_record_hall` and `wp_record_hall_postern` from the yard.
- **Old code:** on the old code, `prop_chambers_door` read from the chambers named `space_player_chambers`, which is the defect as observed live in task 3.1.
- **Full gate:** `npm run verify` passes all four checks. `npx tsc --noEmit` and eslint are clean.

## Task 3.2 implementation findings

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T32-P-01 | minor | The Homebrew `ffmpeg` 9.1 formula has no `drawtext` filter (no FreeType), so timestamp overlays (D6) cannot be burnt in on this machine. | accepted | `--stamp` checks `ffmpeg -filters` first and exits 3 with the README pointer, and the README says why. The judge sheet (task 3.3) shows timestamps and letters in the page, not in the pixels. The doctor (task 4.2) should report drawtext as a capability, not a requirement. |
| T32-P-02 | minor | Reading untagged video as BT.709 shifted a small BT.601-encoded red test clip to `#ff1700`. | fixed | Untagged sources follow the usual convention: BT.709 from 720 lines up, BT.601 below. The test clip then read `#fd0000` and `#0000fe`, and a test pins the filter for both heights. |
| T32-P-03 | minor | The image2 demuxer expands `%d` in `file:` names (task 3.1 finding T31-R1-02). A video helper cannot use stdin, because seeking needs the file. | accepted | Media source names containing `%` are refused before any spawn, with a rename hint. A test covers it. |
| T32-P-04 | info | Media output directories must be fresh, so `-n` and a fresh directory together make overwriting impossible. | recorded | The output check runs before any spawn, so a source-equal or outside output never starts a tool. |

**Task 3.2 evidence (3 Dec 2026).**

- **Test clips:** two generated clips, kept only under `.playtest/references/`.
  - A 160×90, 4 s clip with a red-to-blue cut at 2.0 s and no audio. Its name has spaces, `$(x)` and quotes.
  - A 1280×720, 3 s `testsrc2` clip with a 440 Hz tone.
- **Probe:** it reported the first clip silent with `soundAssessed: false`, and the second clip with one audio stream, also with `soundAssessed: false`.
- **Frames:** `--count 4` gave frames at 00:00:00.500, 00:00:01.500, 00:00:02.500 and 00:00:03.500. A cut at 2.0 s (score 0.4) was flagged before the third frame. `playtest:analyse` read the first and last frames as `#fd0000` and `#0000fe`.
- **Excerpt:** `--start 2.5 --duration 500` was capped at 120 s and reported an actual start of 2.0 s (the keyframe) and a duration of 2 s. The 720p clip gave 3 frames and a 1 s excerpt.
- **Refusals:** `--stamp` exited 3 (no drawtext), and `--out` equal to the source exited 2 before any tool ran. The source SHA-256 was unchanged after every operation.
- **Not assessed:** sound content, which is never assessed; real owner references, none supplied yet; HDR sources, refused by probe tags and tested only through the injected runner; stamped output, blocked by the missing drawtext filter.
- **Tests:** `PlaytestMedia.test.ts` passes 7 tests.

## Task 3.2 review

Two independent task reviewers on `sonnet` (Claude list step 1, no fallback): R1 correctness, trust boundary, edges and cost, ran the real ffmpeg 9.1 against generated files. R2 covered architecture, spec, coverage and docs.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T32-R1-F1 | major | Frames past the end of the video were listed in the manifest with exit 0 (ffmpeg writes nothing and exits 0), because sampling used the container duration. | fixed | Sampling uses the shorter of the video stream and container durations. Every frame file must exist, or the run exits 2 and removes its folder. A real 4 s video with 10 s of audio gave 4 frames on disk. Tests cover a missing frame and a long container. |
| T32-R1-F2 | major | A text source sniffed as HLS or ffconcat read other local files through the `file` protocol. | fixed | Every source read carries `-format_whitelist` (video containers only), and the probed format must be in the list. Live, `.m3u8` and `.ffconcat` sources were refused with "Format not on whitelist". A test covers both formats. |
| T32-R1-F3 | major | `mkdir` ran before the real-path escape check, so a link inside `.playtest` created folders outside. | fixed | The new shared `makeDirectoryInside` in `analyse.mjs` refuses a linked `.playtest` and resolves the deepest existing ancestor before any `mkdir`. Both tools use it. Live, `--out .playtest/lnk/escaped` exited 2 and the outside folder stayed empty, and a test checks this. |
| T32-R1-F4 / R2-2 | major | Display P3 and other non-709 gamuts passed, the conversion handles only matrix and range, and the PNG tags were no-ops. | fixed | The shared `colourRefusal` allows only sRGB-compatible primaries and transfers. The ineffective PNG tags were dropped, and the README and manifest state what is converted. Tests cover PQ, HLG, BT.2020 and P3. |
| T32-R1-F5 | minor | The probe and ffmpeg could pick different video streams, for example cover art. | fixed | The probe skips attached pictures, and every ffmpeg call maps that stream index. A test checks `-map 0:1` when cover art comes first. |
| T32-R1-F6 / R2-9 | minor | Full-resolution scene detection could time out and fail the whole run, with an unclear cause. | fixed | Detection runs at 320 pixels wide. A timeout or overflow records the reason and nulls `sceneCutBefore` without failing. Messages carry the stderr tail or the cause. A test covers a timeout. |
| T32-R1-F7 / R2-7 / R2-8 | minor | Failed runs left folders, and `%` in `--out` was accepted. | fixed | A folder is removed on failure, and `--out` containing `%`, existing, outside `.playtest` or equal to the source is refused before any spawn (tests). |
| T32-R1-F8 | minor | The excerpt container came from the source extension, and nothing capped its size. | fixed | The extension maps from the probed format (falling back to `.mkv`), with `-fs 2 GiB`. Tests assert `.mp4` and `-fs`. |
| T32-R1-F9 | minor | The actual start ignored the container `start_time`, and an empty keyframe list read as 0. | fixed | Times are relative to `start_time`, and an unknown start is null with a note. Tests cover an offset clip and an empty keyframe list. |
| T32-R1-F10 / R2-3 | minor / major | The pixel cap applied to probe and excerpt and was untested. | fixed | It now applies only to `frames`, and probe reports `overPixelCap`. A test covers 8000×4000. |
| T32-R1-F11 | nit | No font check for drawtext, generic messages, a name race, `--count 0`. | fixed / accepted | Messages carry the stderr tail. Default names use a non-recursive `mkdir` loop on EEXIST. `--count` must be a whole number of at least 1 (test). Drawtext font resolution is unverifiable here (no drawtext), and stays in the evidence limits. |
| T32-R2-1 | major | The missing-tool pointer was tautological, because the fake supplied the message. | fixed | The test routes the missing tool to the real `runTool` with a nonexistent executable and asserts `SETUP_POINTER` from production. |
| T32-R2-4 | major | The manifest, file names, flags and CLI shape were undocumented for task 5.2. | fixed | The README documents the subcommands, defaults, file names, manifest fields and `sceneCutBefore` semantics, and design D6 has an implementation note. |
| T32-R2-5 / R2-6 | minor | Source protection and safe arguments were checked only for `frames`. | fixed | One test runs all three operations, asserts that `-y` is absent, that `-n` is on every writer, that every output is inside the fresh folder, and that the source bytes and mtime are unchanged. |
| T32-R2-10 | minor | The stamp path is unverified on a real ffmpeg. | accepted | Recorded as an evidence limit. It is carried to tasks 3.3 and 4.2 (T32-P-01). |
| T32-R2-11 | minor | Colour constants were duplicated across the tools. | fixed | `colourRefusal` and `makeDirectoryInside` are exported from `analyse.mjs` and used by both tools. This makes `analyse.mjs` the third tooling file in this task. |
| T32-R2-12 / 13 / 14 | nit | `--count` edge cases, `%` in `--out`, evidence gaps. | fixed | As above, and the gaps are listed in the evidence. |

**Supplementary evidence after the fixes (3 Dec 2026).**

- **Real-tool rerun:** `frames` on the red-to-blue clip again flagged the cut before the third frame, and the excerpt again reported a start of 2.0 s with the duration capped at 120 s. `frames` on a 4 s video with 10 s of audio wrote all four frames inside 4 s. The `.m3u8` and `.ffconcat` sources were refused, and the link escape was refused with nothing created outside.
- **Suites:** the media suite has 13 tests and the analysis suite still passes 19.

## Sequence revision approved 6 Dec 2026

The owner approved revising the sequence after task 4.2 exposed missing prerequisites. This is a planning-only supplement; completed-task evidence above remains unchanged. No new task is added and no checkbox is changed.

| ID | Kind / gate | Finding | Disposition and retained outcome |
| --- | --- | --- | --- |
| SEQ-01 | process/document; G1/G6 | Doctor/smoke need the matrix from 4.4 and repository skill/link from 5.2, but the old order put 4.2 first. A missing core skill must be incompatible, so its required real readiness check could not pass. | Fixed in the approved plan: pending order is 5.1 → 5.2 → 5.3 → 4.2 → 4.3 → 4.4 → pilot/closing. Initial matrix data/schema move to 5.2; full reference resolution and governance remain in 4.4. Actual implementation and doctor verification remain unrun future tasks, not claimed delivered here. |
| SEQ-02 | process/document; G2/G4 | D7 called for `kill-all` scoped by session, but installed `playwright cli kill-all --help` describes forcefully killing all browser sessions. | Replaced that assumption in D7, proposal, smoke spec and task 4.2 tests: establish ownership at launch, session-close with a timeout, fallback only to the owned browser process tree, terminate only owned Vite, verify own session is gone and preserve unrelated sessions. Global cleanup is forbidden even with a session flag. A new spec scenario names unrelated-session survival; the existing 500 ms escalation remains. |
| SEQ-03 | process/document; integrity | Moving skill delivery earlier would leave the config's fixed ten-workflow count and README's missing-matrix wording stale. | Move the generic workflow-count wording/budget measurement to 5.1 and the canonical matrix-pin pointer to 5.2. The proposal rule and review guidance stay in 4.4. No root guide/config implementation changes are made by this planning revision. |

### Fidelity / no-loss map

- Completed task blocks 1.1 through 4.1: byte-for-byte retained, with all nine checkbox states and commit subjects unchanged. Original references to old delivery tasks inside completed evidence are historical, not rewritten.
- Pending task ids, checkbox states and commit subjects: unchanged for all twelve pending tasks. The existing 5.1–5.3 block moves intact in purpose before 4.2, with the prerequisite configuration and wording work explicitly reassigned above. Total remains 21 tasks, 9 complete.
- Matrix contract version, source/commit pins, exact Three.js commit, shared-folder-first harness locations, all surfaces/globs, skill/check/canary fields: retained in 5.2/D9. A concrete `movement_key` on the controls surface supplies the input already required by D7. Full stale-file/command/test/glob rejection scenarios stay in 4.4.
- Skill routing, study/play/prototype/judge content, diagnostic guides, attribution, references, owner questions, follow-up rounds and no-loss/budget requirements: retained. Early guides explicitly mark future workflow files/commands unavailable, and owning tasks update availability; they do not invoke missing tools. Full routing coverage is available after 5.3, before 4.2.
- D7's readiness semantics, headed/real-input checks, occupied-port refusal, strictPort, 30 s startup / 120 s total / 10 s contract timeouts, 1 MiB output cap, 1000 ms movement and 500 ms teardown escalation: retained. Route setup explicitly precedes navigation. The obsolete global-cleanup instruction is superseded by the owner's approved cleanup correction; its containment goal is preserved and made testable.
- Proposal intent/non-goals, the other spec deltas, pilot tasks, archived evidence and source/tests: unchanged. The cleanup isolation requirement is separated from the original smoke requirement so strict validation remains warning-free.
- DESIGN_NOTES status/fact-home/dispositions, design navigation, roadmap ordering and notes/inbox.md: checked unchanged because this only repairs execution order within one active change. Root AGENTS and config context are unchanged, so their existing budgets are unaffected.

### Review attempts and primary adjudication

Both lenses were dispatched before restructuring with high reasoning to the canonical Codex model `GPT-5.6-Sol`. Both launches returned `Unknown model GPT-5.6-Sol` without starting an agent; no Codex fallback exists. The canonical exhausted-chain exception permits primary adjudication; neither is claimed as an independent pass.

- **Fidelity/no-loss brief:** compare original task/design/proposal/spec wording with the proposed move; preserve every task id/state/subject, completed block, numeric limit, pin, skill scope and pilot condition. **Primary result:** the comparison above and automated task-map/completed-block assertions pass; all original required work is retained, reassigned or explicitly superseded by approved cleanup isolation.
- **Coherence brief:** verify prerequisite order, intermediate green commits, source/tooling caps, authoritative homes, CLI first-pending selection and safe owned-process teardown. **Primary result:** 5.1 handles the one config wording edit; 5.2 has two parsed YAML files plus the skill/link/docs/tests; 4.2 keeps its three-tooling-file cap; 4.4 resolves all final references only after they exist. The checkpoint selects 5.1. Runtime isolation and readiness scenarios remain implementation evidence to obtain in 4.2, not producer-only proof from this document.

Strict OpenSpec validation passed with no warnings. Full verification and checked defect reconciliation are recorded after completion of this planning checkpoint. The owner requested a sequence revision; this supplement authorizes no implementation, task completion, commit or archive.

**Planning checkpoint result:** strict OpenSpec validation passed without warnings; `npm run verify` passed format (3,043 ms), lint (20,356 ms), typecheck (4,802 ms) and tests (55,771 ms). These are observations, not timing assertions. Checked defect reconciliation is ok (25 active / 59 resolved), and `git diff --check` is clean. OpenSpec reports 9/21 complete and selects 5.1, `docs: condense the root agent guide`, as the next task. Automated comparison confirms all 9 completed task blocks and all 21 id/state/subject bindings are unchanged; the pre-existing finding inventory is retained verbatim before this append-only supplement. Nothing is staged or committed.

## Task 4.3 prerequisite findings

Task 4.3 is paused before implementation. The [reviewed blocker and proposed correction](task-4.3-blocker.md) retains the counterexamples, independent briefs/results and proposed prerequisite scope. These are planning/observation sufficiency gaps, not faults in the shipped AABB consumer contract.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T43-P-01 | major | D12 cannot compare actual yawed/radial mesh containment from only the contract's world AABB; empty AABB corners create false undersize findings. | blocked | Owner-pending proposal: separate prerequisite task exposing actual-vertex footprint-frame extrema and maximum radius, retaining AABB/freshness/read-only behavior and adding genuine geometric regressions. |
| T43-P-02 | minor | D12 derives key direction from drawn camera yaw, while input uses the unsmoothed control yaw; the current matrix names only the smoke forward key. | blocked | Proposed prerequisite also exposes actual control yaw and binds directional controls to maintained input mappings. Slop/substep source constants and measured free-walk speed are viable, not extra blockers. |

## Approved probe prerequisite planning revision — 7 Dec 2026

The owner approved revising the plan after the two-reviewer diagnosis above. Current disposition of T43-P-01 and T43-P-02 is **accepted, scheduled in task 2.5**, not fixed or verified. The earlier blocked rows and [diagnosis snapshot](task-4.3-blocker.md) are retained as evidence of the pre-revision state. Implementation remains pending.

The revision inserts 2.5 after completed 4.2 and before 4.3, with a two-file implementation scope (contract and matrix), tests and related guidance. It preserves the world AABB, adds constant-sized actual-vertex footprint-frame extrema/maximum XZ radius and actual input control yaw, and source-validates four directional bindings while retaining the smoke key. Probe verdicts and real walking remain in 4.3. The change now has twenty-two tasks, thirteen already complete. No existing task ID, checkbox state or commit subject changes.

**No-loss and canonical-home map:**

- Proposal retains every owner quote, non-goal, layer and existing capability; its observation/probe summary and count now include the prerequisite.
- D2 retains the current world AABB/height API and freshness/production/plain-data rules. An explicitly planned extension adds comparison measurements and input evidence; it claims no current implementation. D9 retains the smoke key and deferred full reference validation; directional bindings are a prerequisite addition.
- D12 replaces only the invalid AABB-corner and smoothed-camera assumptions with exact actual-vertex readings and observed control yaw. All thresholds, slop semantics, heights, timing retries, walking/contact/obstruction/unreachable, doors, cleanup, twelve-prop bound and filing requirements remain.
- The play-shell delta retains all existing requirements/scenarios and extends the summary plus exact measurement scenarios. The probe delta refines the ambiguous extent terms and adds clean rotated/radial and control-transition regressions; it retains genuine undersize, spare circle, overhead, contact, obstruction, doors and bounded-run outcomes.
- Tasks preserve all completed blocks verbatim, add 2.5, bind 4.3 to it and extend closing evidence to both findings. Existing source/tooling counts and future pilot/governance scope remain.
- DESIGN_NOTES status index, Where-facts-live, roadmap row, design navigation and design disposition remain unchanged: this refines an already-planned observation/probe capability and ordering within its change, not game design or roadmap order. Root/scoped shipped guidance remains unchanged until implementation; inbox owner wording and snapshots are untouched.

The three-layer/over-eight-task justification remains: one bounded interface correction is kept separate from probe tooling so each implementation cycle stays within the three-file cap. The correction adds no runtime authority, dependency or game feature. Existing review history is retained verbatim; this is a supplementary planning decision, not a rewrite of historical evidence. Independent fidelity/coherence results and final validation are appended below after adjudication.

**Independent revision reviews.** Read the canonical reviewer-model policy before dispatch. Both lenses first attempted `GPT-5.6-Sol` with high reasoning; the harness rejected the unavailable slug. Each then launched a fresh isolated reviewer with `fork_turns: none`, inheriting the parent model/reasoning by omitting overrides. The harness exposed no more precise inherited identity. Neither saw the other's conclusions.

- **Fidelity/no-loss — `/root/probe_plan_fidelity_fallback`: PASS.** Brief: compare the approved amendment with HEAD and the blocker evidence; verify geometry/control sufficiency against source, owner wording/threshold retention, task identity/completed-block preservation and three-file scope. Independently confirmed all 21 old id/state/subject bindings, all 13 completed blocks, 22 total and new 2.5 directly between 4.2 and 4.3. Verified exact actual-vertex geometry, retained AABB/freshness/read-only/production semantics, correct control yaw, validated bindings and unchanged historical inventory prefix. No implementation claim.
- **Architecture/coherence — `/root/probe_plan_coherence_fallback`: PASS.** Brief: independently check cross-artifact consistency, feasibility and source consumers, input null/latch semantics, matrix backward compatibility, source cap, test split, counts/navigation and planned/shipped boundaries. Confirmed constant-size exact measurements, preserved existing consumers, smoke-key agreement, two implementation files, contract-query proof in 2.5 and real probe proof in 4.3. Confirmed historical diagnosis versus current scheduled disposition is explicit; no source edits or premature capability claims.
- **Shared minor finding `T43-PLAN-01`: fixed.** Both reviewers identified a missing closing backtick after `planApproach` in the revised D12 walk-pass sentence. Primary restored it and checked the scoped diff. No substantive findings remain, and no review result is substituted by primary self-review.

**Planning checkpoint:** `openspec validate 05d-reference-driven-agent-playtesting --strict` passed without warnings after long requirement paragraphs were split into focused scenarios without losing behavior. `npm run verify` passed format (2,722 ms), lint (4,046 ms), typecheck (3,315 ms) and tests (50,896 ms); these are observations, not assertions. Defect reconciliation passed, 25 active / 59 resolved. `git diff --check` is clean. Automated comparison confirmed 21 existing task bindings and 13 completed blocks unchanged. `apply:checkpoint` selects 2.5 with subject `feat(interfaces): expose exact probe geometry and control yaw`. No checkbox was completed, no code changed and nothing was staged or committed. Next action is the ordinary apply cycle for 2.5, then 4.3 after its approved commit.

## Task 2.5 — exact probe observations (7 Dec 2026)

T43-P-01 and T43-P-02 are **fixed in task 2.5**: the contract exposes actual-vertex footprint-frame readings and the input control yaw, and the matrix binds the four movement keys. Their probe-side verification remains in 4.3. Evidence: [task-2.5-evidence.md](task-2.5-evidence.md).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T25-R1-01 | minor | The circle check in `expectExactFootprintBounds` had only an upper bound, so a shrunk or zero radius would pass. | fixed | Added a lower bound of `0.9 × (radius − slop)`. |
| T25-R1-02 | nit | All-coincident vertices give a non-null zero-size reading, so "never zero-size" over-claims. | fixed | Doc comment now says null rather than an invented zero-size reading. |
| T25-R1-03 | nit | NaN vertices would give NaN fields. | accepted | Same as existing `ground()`; the core's `assertFinite` turns a non-finite result into `port_failed`. |
| T25-R1-04 | nit | The live `ps` assertion depends on host output. | accepted | Intended: it exercises the user's locale; no flake observed. |
| T25-R2-01 | minor | The task block named two source/tooling files and did not record the owner's smoke fix. | fixed | Owner-addition line in task 2.5. |
| T25-R2-02 | minor | Query cost was not yet recorded. | fixed | Recorded in task-2.5-evidence.md. |
| T25-R2-03 | nit | New private `VertexBounds` fields sat before the public bounds. | fixed | Moved after the existing private field. |
| T25-R2-04 | nit | `props()` builds a footprint map per call. | accepted | O(blockers), query only, same as `footprints()`. |
| T25-R2-05 | nit | Design sentence replaced. | accepted | The implementation note supersedes the planning-only sentence; no owner wording lost. |
| T25-R2-06 | nit | D9 bullet mentions both keys. | accepted | Consistent with the shipped matrix. |

## Task 4.3 — collision and bounds probe (8 Dec 2026)

T43-P-01 and T43-P-02 are **verified in task 4.3**: the probe compares actual-vertex `drawnFootprintBounds` and chooses keys from summary `controlYawDegrees` with the matrix `movement_keys`. Evidence: [task-4.3-evidence.md](task-4.3-evidence.md).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T43-R1-01 | major | A mid-run throw lost every row. | fixed | Rows accumulate on the context; a failed run writes a partial table marked incomplete. Driver test. |
| T43-R1-02 | major | The probe installed no route guard, unlike smoke. | fixed | Smoke's `guard` is exported and run before the first navigation. Driver test checks the order. |
| T43-R1-03 | major | The chambers door was never exercised (under the dev HUD); the row read as a game defect. | fixed | Owner-approved HUD pass-through per click, restored after; `click_covered` distinguished from `click_no_effect`. Live run: all four states clean on both yard doors. |
| T43-R1-04 | minor | `Unreached` listed earlier pages after `--cursor`. | fixed | Lists only props after the page's last record. |
| T43-R1-05 | minor | A doorway walk timeout was read as blocking. | fixed | `timeout` outcome, unassessed. |
| T43-R1-06 | minor | A diagonal's first key could stay down if the second keydown threw. | fixed | Key-downs inside the `try`. |
| T43-R1-07 | minor | The final reload could mask the original error. | fixed | The reload's error is kept only when nothing failed earlier. |
| T43-R1-08 | minor | Oblique approach to yawed props is untested at driver level. | accepted | Verdicts stay honest through `limitedByTarget`; a yawed driver fixture is deferred to 4.4's matrix audit or later probe work. |
| T43-R1-09 | nit | Walk speed floored at the guess; yaw compared without wrap; duplicated find. | fixed | Measured speed returned separately; wrapped yaw difference; single find. Other nits (category naming, repeated unreachable paths, per-point full reads) accepted as cosmetic or performance-only. |
| T43-R2-01 | major | No design note recorded the owner-directed deviations from D12. | fixed | D12 implementation note (task 4.3). |
| T43-R2-02 | minor | Door crossing axis assumes the portal prop's local -Z. | accepted | Matches the movement code's portal sides; recorded in the D12 note. |
| T43-R2-05 | minor | No assertion that keys are released. | fixed | Driver tests assert no held keys after success and failure. |
| T43-R2-06 | minor | README said the probe reads only the contract. | fixed | README names the canvas box, cover check and HUD pass-through. |
| T43-R2-07 | minor | Tests deleted globals unconditionally. | fixed | Saved and restored. |
| T43-R2-03, 04, 08, 09 | nit | Hardcoding audit clean; duplicated source constants are source-bound; cosmetic items. | accepted / fixed | Comment lengths wrapped; duplicated find removed. |
| T43-SPEED-01 | major | Primary, found live after the review fixes: counting doorway-walk samples into walk speed took the portal jump as walking, inflating speed so later legs timed out early and both door starts read unreachable. | fixed | Pairs spanning a room change are skipped. Core regression; the driver fixture's crossing is too short to show it, so the live yard run is the consumer proof. |
| T43-SMOKE-01 | major | An interrupted smoke or probe run could crash on a synchronous `EPERM` from the process-tree terminator, before cleanup, leaving an owned browser. Observed live twice. | fixed | Owner folded into 4.3: the terminator's throw becomes the call's failure. Regression fails against the old script. |

## Task 4.4 — maintenance matrix and review governance (8 Dec 2026)

Evidence: [task-4.4-evidence.md](task-4.4-evidence.md).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T44-R2-01 | major | `uplift-playtest/SKILL.md` still said matrix resolution and impact governance arrive later. | fixed | Restated as shipped, keeping the routing caveat. |
| T44-R2-02 | minor | No dedicated assertion that docs verification passes without `.playtest/`. | accepted | The docs check now excludes a local `.playtest` and lists it as optional, so local and clean runs use the same allow-set; a clean clone run is recorded in the evidence. |
| T44-R2-03 | minor | "A new system fits no matrix surface" is guidance, not a check. | accepted | Matches the spec's SHALL classify wording and the task's tests; enforced by proposal audit (delivery reference and config rule). |
| T44-R2-04 | minor | The tracked-path test needs git. | accepted | The repository's architecture suite already requires git. |
| T44-R2-05 | nit | Impact class matched by prefix. | fixed | Whole-word match; `modifiedish` fixture. |
| T44-R2-06 | nit | Study-snapshot surface uses the smoke canary. | accepted | Consistent with the other documentation surfaces; its check is the governance test. |
| T44-R1-01 | major | No failing fixture for a surface canary, the canary command or routing cases. | fixed | Three fixtures added. |
| T44-R1-02 | major | A stray local file (such as `.DS_Store`) in `notes/explorations` would fail locally but not in a clean checkout. | fixed | Only folders are snapshots; `.DS_Store` fixture. |
| T44-R1-03 | minor | Snapshot index check is textual. | accepted | The spec asks that snapshots appear in the index; dangling links are covered by the documentation link checks. |
| T44-R1-04 | minor | CRLF, whitespace-only blank lines and prefix classes mis-parsed. | fixed | Normalised line endings, tolerant blank lines, whole-word classes; fixtures. |
| T44-R1-05 | minor | Fenced checkboxes counted as tasks; symlinked change folders skipped; no reason fixture for `modified`. | fixed | Fences stripped, `statSync`, fixtures for `modified` without a reason and a stray file. |
| T44-R1-06 | minor | Only root `.playtest/` was checked. | fixed | Any path segment named `.playtest` fails; nested fixture. |
| T44-R1-07, 08 | minor / nit | Check vocabulary, link forms, README heading in a fence. | accepted | Defensible against the shipped matrix schema and documentation conventions. |

## Task 6.1 — base-look round (8 Dec 2026)

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T61-R2-01 | medium | A pick that is not direction matches none of the three group-6 outcomes. | fixed | Outcome note under 6.1 in `tasks.md`; evidence names the deviation from the file list. |
| T61-R2-02 | medium | 6.2's disposition was unrecorded. | fixed | Evidence names it an owner decision at this checkpoint. |
| T61-R2-03 | low | Library notes could read as an entry or requirement. | fixed | Both notes state they are not entries or requirements; the stale evidence pointer removed. |
| T61-R2-04, 05, 06, 07 | low | Owner-named options, sidecar correction source, identical medians, verify and review records. | fixed | Evidence lines added. |
| T61-R1-01, 02, 03 | low | No-entry decision stated as settled; file-list deviation; 6.2. | fixed | Evidence says the primary read the words as declining an entry and the owner can still order one. |

## Task 6.3 — wardrobe round (8 Dec 2026)

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| RDAP-SHUFFLE-01 | major | Judge-sheet shuffle reaches 12 of 24 orders; both real rounds were unshuffled. | open (ledger) | Filed through `npm run defects -- add`; fix needs an owner-approved unplanned task before archive. |
| T63-R2-01 | major | No fixing plan for RDAP-SHUFFLE-01 in the change. | fixed | 6.3 outcome records the pending task; owner asked at this checkpoint. |
| T63-R2-02 | minor | 6.3 checkbox unticked. | accepted | Ticked in the approved commit, as for every task. |
| T63-R1-01 | minor | Identity-order count depends on the seeds sampled. | fixed | Evidence states the seed range and the independent count. |

## Task 2.6 — unbiased judge-sheet shuffle (8 Dec 2026)

`RDAP-SHUFFLE-01` is **verified**: fix `9a85e2e`, evidence [task-2.6-evidence.md](task-2.6-evidence.md), ledger transition with [verify-rdap-shuffle-01.json](verify-rdap-shuffle-01.json). Both task reviewers reported no findings; one trivial nit (a redundant identity bound) was kept. Resolution happens at archive.

## Task 6.5 — collision probe and reference targets (8 Dec 2026)

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| RDAP-PROBE-THROUGH-01 | minor | Probe door pass misread the crossable chambers door (ajar blocking, open timed out). | open (ledger) | Not a content defect: headless repros cross in both states. Fix needs an owner-approved unplanned task before archive. |
| T65-R1-01 | medium | The "brushes the leaf" mechanism was unsupported; the reviewer's repro on the probe line crosses without contact. | fixed | Evidence and ledger entry (`defects update`) now state the cause is not isolated. |
| T65-R2-01 | major | No fixing plan for the new probe defect. | fixed | Evidence records the pending owner decision; asked at this checkpoint. |
| T65-R2-02, 03 | minor | Unassessed walk rows unexplained; overhead gap wording. | fixed | Evidence classifies them; overhead gap described as already recorded. |
| T65-R1-02, 03, 04 | low | Repro start point, through-mode scope, speculation on the open row. | fixed | Covered by the reworded finding section. |

## Task 2.7 — probe door walks from the room interior (8 Dec 2026)

`RDAP-PROBE-THROUGH-01` diagnosed and fixed: door walks were planned from the body's side of the doorway plane. Evidence [task-2.7-evidence.md](task-2.7-evidence.md); ledger summary updated to the diagnosis before the fix.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T27-R1-01 | low | A doorway through the floor centre gives side 0, silently defaulting. | fixed | Falls back to the body's side; comment narrowed to rectangular floors. |
| T27-R1-02 | low | Regression covers only room A and not `returnHome` from past the plane. | accepted | The real chambers run exercises both doors and walk-backs; the shipped floors all keep their centres inside. |
| T27-R2-01, 02, 03 | low | 7.1 list comma; stale ledger hypothesis; ambiguous "reviewer's repro". | fixed | Comma restored; ledger summary and sources updated through `defects update`; evidence names both 6.5 repros. |
| T27-R2-04 | low | `proposal.md` still says twenty-two tasks. | accepted | Already stale before 2.6; left for the closing task. |

## Task 7.1 — closing evidence (8 Dec 2026)

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T71-R1-01 | medium | "A drifted pose is rejected" cited a lightness test and a viewport rejection. | fixed | Row now says no test covers pose drift; listed under honest gaps. |
| T71-R1-02 | medium | HUD and diagnostics rows cited nonexistent smoke test titles. | fixed | HUD row marked manual with a partial test; diagnostics row is guidance and manual. |
| T71-R1-03 | low | "A missing core tool" cited the wrong doctor case. | fixed | Cites the core-tool case. |
| T71-R1-04, R2-04 | low | G5 omitted the parked `RDAP-HTTP-FLAKE-01`. | fixed | Named as parked with no owning change. |
| T71-R1-05 | nit | Loose citations. | fixed / accepted | The no-agent-surface row names the fixtures. |
| T71-R2-01 | low | `design.md` large-change risk still said twenty tasks. | fixed | Now twenty-four, with the unplanned fixes. |
| T71-R2-02, 03 | low | G3 figures imprecise. | fixed | Exact ranges and their source runs. |
| T71-R2-05, 06, 07 | info | 2.5 row wording; D11 Zod claim; chambers-only re-probe. | fixed | Row says inventory only; D11 notes manual validation; re-probe scope stated in gaps. |

## Delivery reviews (8 Dec 2026)

Six independent read-only reviewers on `sonnet` (Claude list step 1, no fallback), each over `d726fc2^..0bff8d9`: adversarial, architecture and adherence, performance, testing, logic and simulation, design coherence. No blockers. Every finding was checked against the code or files before disposition; corrections to the frozen task 7.1 evidence are recorded here.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| D-ADV-01 | minor | Contract request reads and cursor echo ran outside the try; a hostile getter or unprintable cursor threw out of the contract; echo unbounded. | fixed | Request reads contained; cursor echoed as bounded text (512); regression in AgentPlaytestContract. |
| D-ADV-02 | minor | Smoke and probe could drive a foreign server binding the port between check and Vite startup. | parked | `RDAP-PORT-RACE-01`. |
| D-ADV-03 | minor | A failing ownership capture after a failed browser open masked the launch error. | fixed | `withBrowser` keeps the launch error; regression in PlaytestSmoke. |
| D-ADV-04 | minor | Media `--out` checked then created recursively, so a concurrent run's folder could be shared and deleted on failure. | fixed | Final folder created non-recursively; EEXIST refuses; regression in PlaytestMedia. Judge-sheet already used a fresh non-recursive folder. |
| D-ADV-05 | minor | Concurrent `reveal` runs race on the first pick. | accepted | Reveal is a single owner action per round; the owner's words are kept and the round file records the pick. |
| D-ADV-06 | minor | Interrupted media and non-probe doctor leave children and partial output. | parked | `RDAP-MEDIA-SIGNAL-01`. |
| D-ADV-07 | minor | No production-bundle test; the source-shape check could miss a refactor. | accepted | Manual bundle searches in 2.3 and 2.5, repeated by this reviewer (contract absent); the architecture check pins the single DEV dynamic import. |
| D-ADV-N | nit | `%` in cwd, hardlinked inputs, pid temp names, git in skill folders, `toString` helpers, no `.playtest` retention. | accepted | Local owner-run tools in an ignored folder; recorded for the next tooling change. |
| D-ARC-01 | minor | A dated exploration snapshot cited the change id. | fixed | Names the capability; snapshot otherwise unchanged. |
| D-ARC-02 | nit | Claude skill entry might not be a link. | no change | Confirmed symbolic link to `.agents/skills/uplift-playtest`. |
| D-PERF-01 | minor | "Zero per frame" is false for DEV builds: the drawn-frame recorder allocates a few small objects per frame. | accepted, corrected here | Correction to D11 and 7.1 G3: a few small allocations per frame in development builds, none in production (contract absent from the bundle). |
| D-PERF-02 | minor | `props()` scans vertices twice. | accepted | Query-only; 0.26–0.29 ms on the starter hold. Revisit if an agent polls `props()` in a loop. |
| D-PERF-03, 04 | minor/nit | `props()` timings are headless; a 16.7 ms vsync median shows missed frames, not headroom. | accepted, corrected here | Correction to 7.1 G3: the `props()` figures are headless (500 calls after 50 warm-up); frame-timing medians are smoke signals, not GPU headroom. |
| D-PERF-05 | nit | Circle blockers allocate one more object per step. | accepted | 2.1 benchmark shows no measurable change. |
| D-TEST-01 | major (claimed) | No test covers judge-sheet pose drift. | rejected, corrected here | `refuses %s sidecars before publishing a sheet` refuses position, yaw, camera, target and fov drift. Correction to the 7.1 matrix: "A drifted pose is rejected" is tested (pass). Added a within-tolerance acceptance case. |
| D-TEST-02 | minor | HUD-hiding style not asserted. | fixed | Smoke test asserts the screenshot hides the HUD layers. Correction to the 7.1 matrix: "The HUD stays out of the picture" now has a test. |
| D-TEST-03 | minor | Door-walk recovery from room B not driven. | accepted | As T27-R1-02. |
| D-TEST-04, 05, 06 | minor/nit | Process-spawning timing tests; loose shuffle band; `setTimeout(0)` flush. | accepted | Outcomes asserted, not wall time; the shuffle test pins regression seeds. |
| D-LOGIC-01 | minor | Through-mode legs stop at first contact; a brushing ajar leaf could read as blocked. | parked | `RDAP-PROBE-CONTACT-01`. |
| D-LOGIC-02 | minor | An inward-authored crossing normal would read as `block`. | accepted | Recorded with the interior-point limitation in `doorPlan`; a door finding is checked by a second walk before filing. |
| D-LOGIC-03 | nit | `frameTiming` does not age the window at query time. | accepted | The skill protocol reads timing only on a visible, settled page. |
| D-LOGIC-04 | nit | A 32-bit seed cannot reach every order beyond 12 variants. | accepted | Rounds allow at most four variants. |
| D-DES-01 | major | The inbox art-direction entry still said the round's pick informs it, and omitted the owner's non-endorsement. | fixed | Dated agent note after the owner's unchanged words, quoting the owner verbatim; entry stays unprocessed. |
| D-DES-02 | major | Look-library status and the status index name this change as owner of planned entries. | fixed | Both now say entries arrive only when the owner runs a real round; no roadmap row is invented. |
| D-DES-03 | minor | Stage-paint chiaroscuro reads as accepted direction. | fixed | Dated status note under the bullet; existing text unchanged. |
| D-DES-04 | minor | No status-index row for the tooling. | accepted | The status index tracks design files; the tooling is documented in the root README and section guides. |
| D-DES-05 | minor | Snapshot index line still awaited a proposal. | fixed | Index line updated; snapshot unchanged. |
| D-DES-06 | nit | New status rows not column-padded. | no change | Prettier output. |
