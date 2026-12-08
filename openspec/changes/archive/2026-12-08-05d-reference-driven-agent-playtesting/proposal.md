# Proposal

## Why

Agents can edit Uplift's Three.js presentation but cannot reliably judge it. Images reach a model downscaled, so fine detail, banding and motion are lost. Without comparisons an agent settles on whatever looks plausible.

The owner has said they cannot convey art direction "down to the pixel level", has doubts about "an agents abilty to understand what the huma eye sees", and worries that "an agent on its own without visual queues and comparisons" would not get the best out of Three.js (inbox, 2 Dec 2026, verbatim there). The owner agreed to judge short pick-from-variants rounds.

No owner wording for the shipped base look was found in the repository. The three-band toon ramp, box kitbash and chiaroscuro palette first appear in agent co-authored commits (`6e8a1fb`, `cbab6df`).

The roadmap orders this change after direct locomotion, which is archived, so the build can now be played through its real controls. It also orders it before `05d-arrival-hold-readability`, the first change driven by perception. The time-bounded context in `notes/explorations/2026-11-30-reference-driven-agent-playtesting/README.md` was revalidated on 2 Dec 2026 (design, Context), and three proposal audits revised this plan (finding-inventory.md).

## What Changes

- **Playtest skill (new, `.agents/skills/uplift-playtest/`).** One project skill routes four workflows:
  - **study** an owner-supplied reference, then stop;
  - **play** the shipped build through real controls and show the result;
  - **prototype** a requested idea by changing the smallest reversible variable;
  - **judge** a round in which the owner picks between variants.

  It ships four diagnostic guides and a routing case list with near-miss prompts. One skill rather than the exploration's three is a departure for the owner to approve. The reason is routing: one skill can state and test its own routing table (design D1).
- **Fair, owner-judged rounds (new).**
  - **Size:** a sheet shows two to four variants of one scenario. Each changes one named variable, unless the round is a declared bundle.
  - **Fairness:** every challenger gets a recorded tuning pass so its lightness distribution is comparable to the incumbent's.
  - **Capture:** captures are of the canvas only, at the owner's display scale, with the simulation paused at a checked pose.
  - **Blindness:** letters are shuffled from a seed fixed before viewing. Descriptions and readings stay folded until the owner picks.
  - **Viewing:** the sheet is a local offline page the owner opens, with full-size and 1:1 views and greyscale and colour-blindness views.
  - **Confirmation:** a bundle pick is a preference among options until a single-variable round confirms it.
- **Look library (new, `design/look-library.md`, `design/look/`).** Only owner picks are recorded, with:
  - the owner's words, copied byte-for-byte;
  - the scope and status (current or superseded);
  - the capture parameters and shuffle;
  - each variant's parameters and a patch against the build commit, so a pick can be rebuilt.

  It becomes the project's owner-sourced art direction, which later briefs cite.
- **Visual instruments (new, local tooling).** Readings use perceptual lightness:
  - histogram, value bands and percentiles;
  - figure-to-ground contrast;
  - palette distance to the resident theme;
  - optional tier occupancy and reserved-hue collisions, for `05d-arrival-hold-readability`;
  - blank, flat and uniform flags, calibrated on the shipped rooms.

  The readings are labelled descriptive and are never a verdict.
- **Frame timing (modified `frameReadout`).**
  - **Readings:** median, 95th percentile, maximum, draw calls and triangles.
  - **Hardware:** the GPU string is read per call, and software renderers are flagged.
  - **Protocol:** headed, settled runs.

  This is a smoke signal for missed frames, not a GPU budget.
- **Agent playtest observation contract (new, development builds only).** `globalThis.__UPLIFT_AGENT_PLAYTEST__` is a versioned, read-only surface with:
  - capability discovery;
  - a summary of the player's current view;
  - frame timing;
  - paginated, code-unit-ordered entity, prop and light queries with screen rectangles;
  - per-part world drawn extents and height ranges, plus actual-vertex footprint-frame extrema and maximum XZ radius for exact comparison;
  - the input control yaw, separate from the smoothed view yaw;
  - every collision footprint the movement step uses, door leaves included, with the walkable floor;
  - door states.

  It is loaded through a development-only dynamic import, checked by architecture tests, and absent from production builds. Unshipped capabilities report unavailable. The stage inspector mirror is unchanged.
- **Collision and bounds probe (new, owner request, `playtest:probe`).** A tested script, run on request and in the pilot, checks that what blocks matches what is drawn:
  - **Parts:** each prop part's footprint against actual-vertex measurements in that footprint's frame, at matching tick and simulation time. World AABB corners are not mesh points. Under-size is a finding, and spare clearance of the deliberately conservative circles is a reading.
  - **Walking:** the operative walks at each part with real, camera-relative input, and the clearance at first contact is measured. Contact with another body or the floor edge counts as obstructed, not as a mismatch.
  - **Doors:** clicked through their states in the player view and walked through.

  The page is reloaded afterwards. Findings go to the defect ledger. Parts that block above head height are classed under the overhead-blocking gap the roadmap already records.
- **References as targets (new, owner request).** The owner can still supply images or clips to match or take themes from.
  - **Measurement:** the study measures named frames with the same instruments, ignoring letterbox bars, and they become descriptive numeric targets.
  - **Rounds:** a matching round can tune toward them, and shows each variant's difference after the pick.
  - **Storage and reuse:** owner-supplied media and derived reference pixels stay in the fully ignored, local `.playtest/` directory. Curated reference metadata has no `source` or `license` properties. Useful findings are retained as concise, tracked, noncanonical text snapshots indexed under `notes/explorations/`; they preserve owner impressions separately from observations and hypotheses, and do not become requirements until adopted through the design/spec workflow. Chosen Uplift look captures remain in the look library as owner-pick evidence.
- **Tooling (new, `scripts/playtest/`).** Six `npm` commands:
  - `playtest:analyse`;
  - `playtest:media`: file-protocol only, with no shell and bounded output;
  - `playtest:judge`: the sheet, shuffle and byte-exact reveal;
  - `playtest:doctor`: reports `compatible`, `degraded` or `incompatible`, from a core/capability roll-up;
  - `playtest:smoke`: headed, real input, blocks external requests, cleans up its own isolated session and processes on interruption, preserving unrelated browser sessions.

  The root README documents setup. `npm run verify` uses fakes only.
- **Maintenance governance (modified review process).**
  - **Classification:** every active proposal has an "Agent workflow impact" section, and an architecture test enforces it. An `unverified` change cannot complete a task.
  - **Matrix:** a machine-readable matrix maps surfaces (with path globs) to skill parts, checks and the canary, and pins external skills by commit.
  - **Look work:** it cites current library entries or plans a round.
  - **Discoverability:** tracked guidance and reusable investigation snapshots have a canonical home and parent index. Local-only paths are explicitly optional; a clean checkout without `.playtest/` remains verifiable, and `.playtest/` contents are never allowlisted into Git.
- **Attributed external patterns (no runtime dependency).**
  - **Trail of Bits web-game workflow:** the input-burst loop.
  - **`gokayfem/shader-skills`:** debug views on a fixed scale, black-frame checks, median-of-N timing, and skill evals with and without the skill plus near-miss tasks.

  GLSL Lab and `glsl-studies` may be cited as references after their per-file licence is checked. Their tiers are noted as measured on an Apple M6. Specialist skills (Playwright CLI, six Three.js r186 skills) are installed on the developer's machine in one shared skill folder, linked only for harnesses that need it, and pinned in the matrix.
- **Pilot (owner-judged).**
  - **Round one:** base looks: the shipped toon, a softer five-band ramp, tuned smooth shading, and tuned smooth shading with a procedural surface.
  - **Round two:** attribution of the pick.
  - **Round three:** a wardrobe distinction.

  Then routing checks, the with/without-skill comparison and the canary, and finally a collision probe of all three rooms and a reference-target study.

## Capabilities

### New Capabilities

- `reference-driven-agent-playtesting`: covers:
  - skill routing and workflows;
  - fair owner-judged rounds, the comparison sheet and the look library;
  - the instruments, media helper, doctor and smoke;
  - prototype patches;
  - the maintenance matrix.

### Modified Capabilities

- `play-shell`: development builds expose the read-only agent playtest contract, including collision footprints, door states and per-part world extents and exact comparison readings, plus input control yaw; the frame readout reports distribution, cost and hardware representativeness.
- `review-process`: proposals classify agent-workflow impact, an unverified impact blocks task completion, and look work cites owner picks or plans a round.
- `clean-architecture-and-quality-gate`: architecture checks keep the contract out of production paths and validate the matrix, library, skill links and routing cases; ordinary verification needs no global tools.

## Agent workflow impact

modified: this change creates the agent playtest workflow, its contract, matrix, skill and checks.

## Impact

- **Layers:** three runtime layers, plus `scripts/` tooling, project skills and documentation:
  - **domain:** one exported footprint-placement helper, with no behaviour change;
  - **application:** two `PlaySession` read accessors;
  - **interfaces:** the contract and readout.
- **Size:** twenty-four tasks. The owner approved seventeen. Tasks 2.1, 4.3 and 6.5 come from the owner's collision-probe and reference requests, and task 2.4 is an unplanned defect fix the owner scheduled during implementation. The owner approved prerequisite task 2.5 after the probe investigation demonstrated the observation gaps in T43-P-01/P-02; it runs after 4.2 and before 4.3, preserving all existing task IDs. Tasks 2.6 and 2.7 are unplanned fixes the owner scheduled on 8 Dec 2026 for defects found in the pilot (`RDAP-SHUFFLE-01`, `RDAP-PROBE-THROUGH-01`).
- **Code:**
  - **Domain:** `src/domain/simulation/DirectLocomotion.ts`, `src/domain/index.ts`.
  - **Application:** `src/application/shell/PlaySession.ts`.
  - **Interfaces:** `src/interfaces/composition/browserMain.ts`, `frameReadout.ts`, `stageResidency.ts`, new `agentPlaytestContract.ts`, new `src/interfaces/vite-env.d.ts`.
  - **Scripts:** new `scripts/playtest/{analysis-core,analyse,media,judge-sheet,doctor,smoke,probe-core,probe}.mjs`.
  - **Manifest:** `package.json` scripts.
  - **Tests:** under `tests/unit/interfaces/` and `tests/unit/tooling/`; new `tests/architecture/playtest_boundary.test.ts` and `playtest_tooling.test.ts`.
- **Docs and workflow:**
  - **Guides:** root `README.md` and `AGENTS.md` (trimmed, then linked); the interfaces and tests README/AGENTS.
  - **Skill:** `.agents/skills/uplift-playtest/` and its link.
  - **Review workflow:** the uplift-review-gates delivery reference; an `openspec/config.yaml` rule and the context's workflow-count wording.
  - **Design:** `design/look-library.md`, `design/look/` and `design/README.md`; the `DESIGN_NOTES.md` status index, Where-facts-live and parked list.
  - **Roadmap:** this row's scope (its stale note removed), and a parked art-surface pipeline row.
- **Dependencies:**
  - **Predecessor:** archived `05d-locomotion-footprint`.
  - **Dependent:** `05d-arrival-hold-readability`, which consumes the tier and reserved-hue readings.
  - **Packages:** none new. Versions are read from `package.json` and `.nvmrc`.
  - **Machine tools:** observed on 2 Dec 2026 that Playwright 1.65.1 `playwright cli` is present. FFmpeg, ffprobe and a Playwright-managed browser are not yet installed.
- **Offline:** runtime and tests use no external API keys or cloud inference. The playtest skill is a developer workflow run by the agent harness, not part of the game or its tests. The smoke run blocks external requests.

## Non-goals

- **Look changes:** no change to the shipped renderer, materials, lights, theme or spec `chiaroscuro-stage-and-kitbash-renderer`. Any change of look follows the owner's picks as a later rendering change.
- **Assets:** no custom GLSL, texture loading, baking pipeline or committed texture pack. That is the parked art-surface pipeline row. Pilot variants are throwaway edits saved only as patches.
- **Replay and control:** no replay engine, deterministic stepping, fixture selection, setters, teleports, GPU timer queries or a second page, canvas, renderer or simulation driver.
- **Dumps:** no full-world state dumps or enumeration of every asset.
- **Agent judgement:** agents do not judge taste. Screenshots are not proof of comprehension, preference, motion feel or sound.
- **Generality:** the proving pack is not hard-coded as the permanent workflow.
- **Vendoring:** shader-skills, GLSL Lab, Playwright's skill and the Three.js skills are not copied into the repository. Reference images from real games are never committed.
- **Inbox:** the inbox art-direction entry stays unprocessed by this change.
