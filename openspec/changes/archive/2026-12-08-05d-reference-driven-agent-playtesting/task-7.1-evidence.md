# Task 7.1 evidence: closing evidence and delivery readiness

This report covers task 7.1, `chore(playtest): close reference-driven agent playtesting evidence`, written on 8 Dec 2026 at build `41f8204`. It gathers the change's closing records; the six delivery reviews follow it, before archive. This file is frozen once committed; later notes go in `finding-inventory.md`.

## Unplanned fixes

| Task | Defect | Found during | Fix | Ledger |
| --- | --- | --- | --- | --- |
| 2.4 | `RDAP-DOOR-TARGET-01`: door targets named the resident room from the far side | 3.1 calibration walk | `8f720d0` | verified |
| 2.5 | `T43-P-01`, `T43-P-02`: the probe could not compare yawed or radial parts exactly, and had no input control yaw | 4.3 diagnosis | committed with 2.5; verified by 4.3 | not ledger defects; inventory only |
| 2.6 | `RDAP-SHUFFLE-01`: the judge-sheet shuffle reached 12 of 24 orders | 6.3 wardrobe round | `9a85e2e` | verified |
| 2.7 | `RDAP-PROBE-THROUGH-01`: door walks planned from the body's side of a doorway plane | 6.5 room probes | `41f8204` | verified |

Owner-requested additions folded into tasks: the `ps` locale fix (2.5), the interrupt-cleanup fix in `smoke.mjs` and dev-HUD pass-through for probe clicks (4.3), continuous page-side legs with diagonal keys (4.3). Each is recorded in its task block and evidence.

## Scenario matrix (G6)

"Test" names a suite and case; "Manual" names task evidence; "Guidance" means a skill or document rule that the workflow follows and the routing evidence exercises, with no automated check.

### clean-architecture-and-quality-gate

| Scenario | Evidence | Result |
| --- | --- | --- |
| A machine without media tools | Test: PlaytestAnalysis › exits 3 … when ffprobe or ffmpeg is missing; PlaytestMedia › exits 3 …; PlaytestDoctor › makes missing FFmpeg … degraded | pass |
| The global leaks into another module | Test: playtest_boundary › keeps the global name inside the contract module | pass |
| A static import of the contract | Test: playtest_boundary › loads the module only through one dynamic import … | pass |
| A valid library, matrix and skill set | Test: playtest_tooling › validates the repository library …; resolves every shipped matrix file …; resolves the Claude link for every real project skill | pass |
| A skill without its link | Test: playtest_tooling › checks a %s harness link through real files | pass |
| An external skill outside the shared folder | Test: playtest_tooling › requires real pins and shared-first … harness locations | pass |
| The README setup section is missing | Test: playtest_tooling › requires the README agent-playtesting-tools section | pass |
| A study snapshot is not indexed | Test: playtest_tooling › indexes every exploration snapshot and fails an unindexed one | pass |
| Local media is accidentally tracked | Test: playtest_tooling › keeps .playtest/ untracked | pass |
| Clean checkout has no local playtest directory | Manual: 4.4 clean-clone run; docs_truth ignores a local `.playtest` | pass |
| New workflow documentation has no canonical route | Test: playtest_tooling › reaches every workflow document from SKILL.md … | pass |

### play-shell

| Scenario | Evidence | Result |
| --- | --- | --- |
| Production build omits the contract | Manual: 2.3 and 2.5 `npm run build` bundle searches | pass |
| Reading the contract does not change the game | Test: AgentPlaytestContract › leaves the world, render frames and camera unchanged … | pass |
| Unshipped capabilities are reported unavailable | Test: AgentPlaytestContract › reports its version and every capability … | pass |
| Load failure is contained | Test: AgentPlaytestContract › records a failed load or install and keeps the frame loop running | pass |
| Summary fields | Test: AgentPlaytestContract › summarises the drawing view | pass |
| Focus moves under real input | Test: AgentPlaytestContract › reports a moved focus body …; Manual: every smoke run | pass |
| Room change while warming | Test: AgentPlaytestContract › reports the new room with null camera fields while it warms … | pass |
| Record identity and position | Test: AgentPlaytestContract › pages props … lists only resident records | pass |
| Paging covers every resident record once | Test: AgentPlaytestContract › pages in code-unit order …; pages records that share a semantic id … | pass |
| A limit above the cap | Test: AgentPlaytestContract › clamps a limit of 500 to 64 … | pass |
| A cursor from an earlier residency | Test: AgentPlaytestContract › marks a cursor stale after a swap away and back … | pass |
| A malformed cursor | Test: AgentPlaytestContract › rejects a cursor from another generation as stale, and malformed or foreign cursors | pass |
| Screen rectangles while warming | Test: AgentPlaytestContract › reports the new room with null camera fields while it warms … | pass |
| Footprints match the movement geometry | Test: AgentPlaytestContract › reports footprints equal to the movement geometry … | pass |
| A door read from either side | Test: AgentPlaytestContract › names the far side of a door from either room | pass |
| A door changes state | Test: AgentPlaytestContract › reports doors with world state … and follows a state change | pass |
| Mesh extents while warming | Test: AgentPlaytestContract › reports the new room … while it warms | pass |
| Mesh extents behind a state change | Test: AgentPlaytestContract › withholds drawn fields while the drawing lags …; follows a door leaf … until redrawn | pass |
| A yawed box | Test: AgentPlaytestContract › takes a 30 degree yawed box extent from its transformed vertices | pass |
| A rotated rectangle preserves exact local bounds | Test: AgentPlaytestContract › keeps a 45 degree box at its true local half-extents … | pass |
| A radial mesh reports actual radius | Test: AgentPlaytestContract › reports a radial mesh at its actual radius … | pass |
| Comparison readings are unavailable | Test: AgentPlaytestContract › withholds footprint readings without a footprint, while warming or lagging … | pass |
| Fresh and read-only comparison data | Test: AgentPlaytestContract › reads footprint bounds as fresh frozen copies … | pass |
| Control yaw differs from the rendered camera yaw | Test: AgentPlaytestContract › reports the input control yaw, not the smoothed view yaw … | pass |
| Percentiles over a known window | Test: FrameReadout › reports the lower-middle median, nearest-rank p95 and max …; matches the spec windows … | pass |
| Even count and a refilled window | Test: FrameReadout › uses only the live samples of an even window … | pass |
| Empty window | Test: FrameReadout › gives null statistics for an empty window … | pass |
| Software renderer | Test: AgentPlaytestContract › reports frame timing … flagging software and hidden GPUs | pass |

### reference-driven-agent-playtesting

| Scenario | Evidence | Result |
| --- | --- | --- |
| Studying a still stops after analysis | Manual: 6.4 routing (study-still) | pass |
| Showing an approach observes without editing | Manual: 6.4 routing (play-approach); tree clean | pass |
| Trying an idea composes the workflows | Manual: 6.4 routing (try-reference), reaching the apply handoff | pass |
| A near-miss request does not trigger the skill | Manual: 6.4 routing (four `none` cases); Test: playtest_tooling › validates real routing cases … | pass |
| A specimen measured on other hardware | Guidance: `study.md` hardware caveats; Manual: 6.4 with-skill eval states unassessed Intel performance | pass (guidance) |
| A specimen whose file licence differs | Guidance: `judge.md` and `study.md` code-reuse terms | not exercised: no code specimen was considered |
| The local reference folder is absent | Manual: 4.4 clean clone; snapshots readable without `.playtest/` | pass |
| A visual reference is identified | Manual: 6.5; reference sidecars carry no `source`/`license` | pass |
| An external code specimen is considered | — | not applicable: no code specimen was considered in this change |
| A useful study is retained | Manual: 6.5 snapshot indexed; Test: snapshot index check | pass |
| A reference gives numeric targets | Manual: 6.5 reference targets | pass |
| Unassessable qualities are stated | Manual: 6.4 eval, 6.5 snapshot ("motion, sound and timing are not assessed") | pass |
| A capture that was not inspected | Manual: every round and probe lists opened captures (6.1, 6.3, 6.4, 6.5) | pass |
| Player view and diagnostics stay apart | Guidance: `play.md` labels diagnostic passes separately; Manual: rounds captured with lab mode off (the judge builder refuses lab mode) | pass (guidance and manual) |
| A footprint smaller than its mesh | Test: PlaytestProbeCore › finds a rectangle under-size by 0.04 m … | pass |
| A conservative circle | Test: PlaytestProbeCore › reports an icosahedron circle with spare radius as descriptive only | pass |
| A rotated or round part fits correctly | Test: PlaytestProbeCore › keeps a 45 degree rectangle …; keeps a unit-radius radial part clean … | pass |
| Comparison measurements cannot be matched | Test: PlaytestProbeCore › retries a part with null readings, another basis, or a different drawn tick or time | pass |
| Direction selection during a camera transition | Test: PlaytestProbeCore › chooses camera-relative keys at four observed control yaws …; retries without control yaw … | pass |
| A part that blocks above head height | Test: PlaytestProbeCore › classifies a part starting above the operative …; Manual: 6.5 (four lintels per room) | pass |
| Clearance at first contact | Test: PlaytestProbeCore › accepts body radius plus half a sub-step and flags 0.30 m; Manual: 6.5 (every contact 0.220 m) | pass |
| Contact with something else | Test: PlaytestProbeCore › names another body as the nearest limit …; Manual: 6.5 obstructed rows | pass |
| Door states as the controls reach them | Test: PlaytestProbe › clicks doors at their screen rectangle …; Manual: 6.5 yard and hall, 2.7 chambers | pass |
| Synthetic mismatches are detected | Test: PlaytestProbeCore numeric fixtures | pass |
| Probes stay bounded | Test: PlaytestProbe › prints the continuation cursor and the unreached props … | pass |
| The HUD stays out of the picture | Test (weak): PlaytestSmoke › orders headed open … asserts a canvas-element screenshot, not the hiding style; Manual: every 6.1, 6.3 and smoke capture opened shows no HUD | pass (manual; test is partial) |
| A drifted pose is rejected | Code: `judge-sheet.mjs` refuses a sidecar whose pose drifts beyond tolerance (`sidecar pose drift; recapture`); every 6.1 and 6.3 capture matched to 1e-9 m | not exercised by a test: no case covers pose drift |
| The base-look round | Manual: 6.1 | pass (skill test; owner: not direction) |
| A bundle pick is followed by attribution | Manual: 6.2 marked not applicable on the owner's words | not applicable: the pick was not direction |
| An untuned challenger is held back | Test: PlaytestJudgeSheet › lists unfair or untuned challengers for retuning … | pass |
| A blank variant is withheld | Test: PlaytestJudgeSheet › … refuses unexplained bad frames | pass |
| The owner declines every variant | Test: PlaytestJudgeSheet reveal tests (`none` gives no entry draft) | pass (synthetic; no owner declined) |
| Differences from reference targets | Test: PlaytestJudgeSheet › withholds reference differences until reveal … | pass |
| Pictures before numbers | Test: PlaytestJudgeSheet › … exposes only neutral images and controls | pass |
| Entry contents | Test: playtest_tooling › accepts a complete fixture entry … | pass |
| A picked variant can be rebuilt | Manual: 6.1 and 6.3 patches replay with `git apply --check` | pass |
| A brief cites the library | — | not applicable: the library has no entries |
| An entry references a missing file | Test: playtest_tooling › names the entry and missing %s | pass |
| Report contents | Test: PlaytestAnalysis › reports known bands …; decodes the hashed bytes … writes a report | pass |
| A uniform frame is flagged | Test: PlaytestAnalysis › flags a uniform frame … | pass |
| A dark but valid room is not blank | Test: PlaytestAnalysis › calls a frame blank only when at least 99 % … dark; Manual: every dark-room capture unflagged | pass |
| Palette distance follows the theme | Test: PlaytestAnalysis › measures one frame against two palettes … | pass |
| Reserved hue collision is counted | Test: PlaytestAnalysis › counts reserved-hue pixels … | pass |
| Analysis without a palette or with ignored regions | Test: PlaytestAnalysis › gives dominant colours without roles …; excludes an ignored letterbox … | pass |
| Malformed input is rejected | Test: PlaytestAnalysis › rejects malformed analysis input | pass |
| A path with spaces and metacharacters | Test: PlaytestMedia › reads the source as one confined file … | pass |
| A network or option-like source | Test: PlaytestMedia › refuses bad sources and outputs before any spawn | pass |
| A silent clip | Test: PlaytestMedia › reports a silent clip as silent … | pass |
| A missing tool | Test: PlaytestMedia › exits 3 with the README pointer …; PlaytestDoctor | pass |
| A degraded machine | Test: PlaytestDoctor › makes missing FFmpeg a media failure and overall degraded; Manual: 6.4 doctor (drawtext) | pass |
| A missing core tool | Test: PlaytestDoctor › fails missing or incompatible core %s (the Playwright case exits 1) | pass |
| A dangling harness link | Test: PlaytestDoctor link fixtures; playtest_tooling link checks | pass |
| The smoke reaches the contract's consumer | Test: PlaytestSmoke › orders headed open …; Manual: smoke runs in 4.2, 2.5 and 6.4 | pass |
| Interrupted smoke | Test: PlaytestSmoke › native SIGINT cleanup …; turns a terminator that throws … | pass |
| Occupied port | Test: PlaytestSmoke › refuses an occupied port … | pass |
| An unrelated browser session survives cleanup | Test: PlaytestSmoke › native SIGINT cleanup kills only owned groups … | pass |
| A round ends | Manual: 6.1 and 6.3 (patches saved, tree clean after each revert) | pass |
| A matrix reference goes stale | Test: playtest_tooling › rejects a stale skill path, command, test target and empty glob | pass |

### review-process

| Scenario | Evidence | Result |
| --- | --- | --- |
| A change with no agent-facing surface | Guidance: delivery reference and config rule (auditors check the reason); Test: playtest_tooling › classifies every active proposal … (`bare` and `unreasoned` fixtures fail a class without a reason) | pass |
| An unverified impact blocks progress | Test: playtest_tooling › classifies every active proposal and blocks a completed task … | pass |
| A proposal omits the classification | Test: same case (`missing`) | pass |
| A new system fits no matrix surface | Guidance: delivery reference and config rule | pass (guidance; auditor-enforced) |
| A look change with no library entry | Guidance: `judge.md` and the review-process rule | not exercised: no look change was proposed |

## G1–G5

- **G1 consumer traces:** as D11, confirmed in delivery. Contract → smoke, probe, capture sidecars and judge rounds (4.2, 4.3, 6.1, 6.3, 6.5); footprints → probe tables; analysis → sheets and snapshots; library and matrix → architecture verification.
- **G2 trust boundaries:** as D11 with three corrections from delivery: the contract cursor is validated by hand rather than by Zod (2.3 note); smoke and probe never use a global `kill-all`, only run-owned process groups; the probe's door clicks temporarily make the dev HUD ignore pointer events (owner-approved, restored after each click).
- **G3 cost:** the contract adds no per-frame work (2.3, 2.5 measurements); `props()` 0.26–0.29 ms per call on the starter hold, measured on the owner's 2019 MacBook Pro (2.5). The probe took 216–304 s per room in the 6.5 pilot runs (139–227 s in 4.3's yard runs); checkpoint-only.
- **G4 failure containment:** contract port errors are typed; smoke and probe tear down on failure and signals (interrupt crash fixed in 4.3); a failed probe writes a partial table.
- **G5 findings:** every finding and disposition is in `finding-inventory.md`; ledger defects of this change: `RDAP-DOOR-TARGET-01`, `RDAP-SHUFFLE-01` and `RDAP-PROBE-THROUGH-01`, all verified. `RDAP-HTTP-FLAKE-01` (intermittent loopback HTTP tests, recorded during 2.2, not caused by this change) is parked with no owning change. `npm run defects -- reconcile --check` is ok.
- **Honest gaps:**
  - Model routing was evidenced at decision level, with agents told not to launch browsers or edit.
  - The study-skill eval is a single pair.
  - No owner-direction library entry exists, by the owner's choice.
  - The two judge rounds before 2.6 had unshuffled letters.
  - No test covers judge-sheet pose-drift rejection, and the HUD-hiding style is asserted only manually.
  - Door-walk recovery is not exercised from room B in the driver tests.
  - After the 2.7 fix only the chambers was re-probed (0 findings, every door state clean); the yard and record hall keep their 6.5 runs, which had no door finding.

## Discoverability audit

- **Skill files:** every playtest workflow document is reachable from `SKILL.md` (architecture check).
- **Snapshots:** the three exploration snapshots and the new 8 Dec reference snapshot are indexed (architecture check).
- **Look library:** `design/look-library.md` is linked from `DESIGN_NOTES.md` (Where-facts-live and status index), `design/README.md` and the root README. `design/look/entries.yaml` is linked from the library guide.
- **No tracked dependence on `.playtest/`:** the clean-clone run (4.4) passed; `git ls-files -- .playtest` is empty.
- **Reference metadata:** no `.reference.json` has a `source` or `license` property.

## Roadmap and proposal

- **Readability row:** a `note` on the dependent readability row records that `playtest:analyse` already reports lightness tiers and reserved-hue collisions; `npm run roadmap:next -- --json` validates.
- **Proposal and design:** the proposal's size line and the design's large-change risk now count twenty-four tasks, including unplanned fixes 2.6 and 2.7; D11's cursor entry notes it is validated by hand.

## Checks

| Command | Outcome |
| --- | --- |
| `npm run verify` | passed: format, lint, typecheck and tests |
| `npm run defects -- reconcile --check` | ok |
| `npx openspec validate 05d-reference-driven-agent-playtesting --strict` | valid |

## Before archive

Six independent delivery reviews (adversarial; architecture and adherence; performance; testing; logic and simulation; design coherence), then the owner's archive instruction and `npm run change:archive`.
