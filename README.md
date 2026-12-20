# Uplift

**Uplift** is a 100% local, offline-capable covert civilization simulation inspired by Iain M. Banks' Culture stories (_Inversions_, _Matter_, _Use of Weapons_ / _Special Circumstances_) and Fred Saberhagen's _Brother Assassin_.

The current build is a deterministic simulation foundation with a three-room proving pack, waypoint movement, direct keyboard locomotion, portal requests, a volume-framed tracking camera, a stage/wardrobe inspector, guarded local disk bridges and headless tests. The player operative is walked directly with the keyboard (WASD) and crosses open doors on its own; the page's waypoint and floor-click controls are development tools for waypoint bodies such as the yard walker. Browser telemetry and saves currently stay in memory; stage-lab JSON can be saved to disk but is not loaded back into the launch.

The intended game follows covert operatives across a configurable civilizational ladder. The economy, rivals, conversations, generational campaign and local generated-text adapter remain design work. Registry schemas and several reducers exist for these systems; their presence does not imply complete gameplay. [DESIGN_NOTES.md](DESIGN_NOTES.md) distinguishes shipped foundations from planned systems and links their canonical detail.

---

## Hardware Target & Zero-API-Key Guarantee

- **Baseline Hardware**: Designed and budgeted for a **2019 Intel Core i7 MacBook Pro (16GB RAM)** at 60 FPS, running cross-platform on macOS and Windows.
- **100% Offline / Zero Cloud API Keys**: No OpenAI, Anthropic, or cloud inference keys are ever used. All simulation decisions run deterministically in pure TypeScript.

---

## Quick Start (Local Clone)

Use a full Git clone. Roadmap, defect and retained knowledge checks verify evidence stored in earlier commits. If a check reports a missing commit and `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin` from a complete upstream and retry the check. If the required object is still missing, preserve your working changes and use a separate full clone from the project upstream.

```bash
# 1. Activate the Node version selected by .nvmrc
nvm use

# 2. Install pinned dependencies (also configures Husky pre-commit hooks)
npm install

# 3. Verify formatting, lint, types, and the combined architecture/unit suite
npm run verify
```

### Available NPM Scripts

| Command                 | Description                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm run verify`        | Runs format, lint, types and one combined architecture/unit test process concurrently; prints four PASS/FAIL summaries |
| `npm run verify:serial` | Runs the same checks sequentially, keeping separate architecture and unit test commands                                |
| `npm run format`        | Formats repository files with Prettier (`prettier --write .`)                                                          |
| `npm run format:check`  | Verifies Prettier formatting across all files (`prettier --check .`)                                                   |
| `npm run lint`          | Runs ESLint flat config (`eslint src tests vitest.config.ts vite.config.ts eslint.config.mjs scripts`)                 |
| `npm run lint:fix`      | Runs ESLint with automatic fixes                                                                                       |
| `npm run typecheck`     | Strict native TypeScript compiler check (`tsc --noEmit`, zero implicit/explicit `any`)                                 |
| `npm run test:arch`     | Checks architecture, deterministic code, documentation references, roadmap and defect reconciliation                   |
| `npm run test:unit`     | Runs deterministic Node/Vitest unit tests (reference target under three seconds)                                       |
| `npm run logs:query`    | Queries active (`current-session.jsonl`) and compacted session logs by level, actor, tick, or AI                       |
| `npm run dev`           | Starts the local Vite server (`/api/telemetry`, `/api/saves`, `/api/scene-blueprints`, `/api/character-visuals`)       |
| `npm run build`         | Typechecks and builds the local bundle                                                                                 |

Verification buffers each check’s output and prints failure diagnostics together. Output over 1 MiB per check fails that check and stops its process tree. Interrupts stop all check trees, escalating after 500 ms. Timings depend on host and cache state. The test suite needs permission to open ephemeral loopback sockets.

### Editor Format-on-Save & Pre-Commit Hooks

- **Format on Save**: `.vscode/settings.json` enables `editor.formatOnSave` with Prettier (`esbenp.prettier-vscode`) and ESLint fix-on-save (`dbaeumer.vscode-eslint`).

---

## Review history

Browse the [project reviews](reviews/) for findings, decisions and dated evidence.

## Toolchain sources

[package.json](package.json) is the source for exact dependency pins, supported Node engines, scripts and overrides; [.nvmrc](.nvmrc) selects the development runtime. Use `nvm use` before installing or verifying. The native TypeScript compiler and its JavaScript AST compatibility package are pinned there separately. Security attestations are not duplicated in this guide.

## Working and delivering

Dated exploration snapshots preserve their original workflow directions. Use the current [work and proposal policy](AGENTS.md#worktree-and-documentation-policy) when starting work or deciding whether to prepare a formal proposal.

Run `npm run verify` before delivery. The commit guard checks the staged tree before and after lint-staged, checks the prepared commit message and records progress after Git commits. A scoped commit request lets the implementing agent prepare the review records and ordered delivery.

A draft JSON file contains the delivery `id`, full commit ID as `base`, repository-relative paths as `scope`, and ordered `steps`. Each step supplies `kind` (`production`, `test` or `documentation`), `message`, the boolean `testsFollow`, and a Git `patch` against the preceding step. The draft reports the required reviews and binds the evidence to the candidate. Use the reviewed, authorized input for full preparation.

```sh
node scripts/delivery.mjs prepare --draft input.json
node scripts/delivery.mjs prepare input.json
node scripts/delivery.mjs check
node scripts/delivery.mjs commit
node scripts/delivery.mjs recover <id>
```

If a step is blocked, inspect `git status --short` and run the check command. For a changed tree, preserve unrelated changes and send the mismatch to the delivery operator. If the standard Husky hooks are inactive, restore them with `npm run prepare` from the checkout and recheck. Report an incomplete offline dependency cache as a preparation failure.

If a registered delivery was interrupted, wait for the original Git attempt to stop and use the recovery command in the same checkout with the same effective index. Use it even if zero steps committed. It checks recorded progress and prints the next step or finishes archival when all steps have committed. Stop on unexpected staging or divergent history. Give the implementing agent or maintainer the exact error, intent ID and observed Git progress.

## Agent playtesting tools

Agents playtest the browser build with tools installed on the developer's machine, not with project dependencies. These are developer tools: the game itself stays offline and needs no API keys, and `npm run verify` never needs them, because its tests use fakes. The tools are plain command-line programs and agent skills in the open skill format, so any agent harness that can run shell commands can use them.

The [uplift-playtest skill](.agents/skills/uplift-playtest/SKILL.md) routes reference studies, observation of the shipped build, reversible prototypes and owner judging. All four workflows, their diagnostic guides, doctor, smoke and the collision probe are available.

**Readiness and canary.** `npm run playtest:doctor` prints per-component readiness and exits 0 for compatible, 2 for degraded optional capabilities, or 1 for a core failure. It checks installed CLI commands, browser files, repository skill and active harness, contract version, media tools, optional drawtext overlays and shared skill/harness links. Source pins are compared when a skill has Git metadata or a `.uplift-source-commit` text stamp; an unstamped copy is explicitly unattested. It never installs tools. Use `npm run playtest:doctor -- --probe` to launch/close an isolated headed browser and check that context display scale is honoured.

`npm run playtest:smoke` refuses an occupied `127.0.0.1:5173`, starts strict-port Vite and an isolated headed CLI session, blocks requests outside that origin before navigation, moves through real input, checks the contract and bounded entity pages, and analyses a canvas-only capture. Console errors, blocked requests and a blank capture fail. Outputs stay under ignored `.playtest/` in a fresh smoke folder; open and inspect the printed capture before claiming visual evidence. The run has a 120-second limit, 30-second server readiness and 10-second contract polling. Cleanup on success, failure and signals closes its session and stops only owned process groups, escalating after 500 ms. It never invokes global browser cleanup. The proving pack is currently both launch and canary; this is not a headed performance benchmark.

`npm run playtest:probe` compares the resident room's blocking with its drawing, using the same strict-port Vite, owned headed session, cleanup and blocking of requests outside the local origin as smoke. It reads the game only through the contract and acts only through real keys and pointer clicks; for clicks it also reads the canvas box and checks what lies under the pointer, and lets that click pass through the dev HUD. Its options walk through a door into another room first, limit the props per run (at most `12`), and continue a capped run:

```sh
npm run playtest:probe -- --space <spaceId>
npm run playtest:probe -- --limit 4
npm run playtest:probe -- --space <spaceId> --cursor <printed cursor>
```

The probe prints a table and JSON rows in a fresh directory under `.playtest/`. Inspect the table for measured findings and unassessed approaches. Continue a capped run with its printed cursor. Partial failures retain measured rows and mark the run incomplete.

**Setup.** On macOS, install the Playwright CLI and FFmpeg with Homebrew. FFmpeg includes ffprobe.

```bash
brew install playwright-cli ffmpeg
```

Run the npm commands from the Uplift checkout with a working Node on your shell path. On this Mac, use the Node version in [`.nvmrc`](.nvmrc) through nvm. The tooling invokes the Homebrew Playwright CLI with that Node executable, bypassing the Homebrew Node shebang. On Apple silicon the tools are normally in `/opt/homebrew/bin`; on Intel Macs doctor also checks `/usr/local/bin`.

For a checkout-local Playwright setup, place or link the machine's Playwright skill under `.playtest/tools/playwright-cli` with `SKILL.md` and `references/local-browser.json`. With no local setup, Uplift resolves the installed Codex Playwright skill under the Codex skill directory. Keep the machine config local. Its executable must be the verified Chrome for Testing 145.0.7632.6 on this Mac. The tools check its version before launch, carry its browser settings into a per-session config, verify the launched version, and preserve the session viewport and display scale. If that binary is missing or replaced, follow the installed skill's replacement procedure. On other operating systems the Playwright CLI uses its platform browser and the command comes from your shell path.

The MIT-licensed reference skills from [CloudAI-X threejs-skills](https://github.com/CloudAI-X/threejs-skills) cover materials, lighting, textures, shaders, postprocessing and performance. Codex doctor looks for real folders under the configured Codex skills directory. Claude setup keeps real folders in ~/.agents/skills and links to them from ~/.claude/skills. Check that setup explicitly with `npm run playtest:doctor -- --harness=claude`. The [maintenance matrix](.agents/skills/uplift-playtest/references/maintenance-matrix.yaml) records declared source revisions. Doctor reports a matching Git revision or local provenance stamp, an unknown or unattested installation, or a mismatch. The Playwright CLI binary's reported version is separate from the installed skill's source revision.

For optional Three.js setup, check out the declared revision of the source repository in a temporary directory. Copy its six named skill directories into the harness location as real folders. A Claude installation adds links to those folders in its own skill directory. When updating the source, replace only the named installed skill folders and rerun doctor. The shader-art-coding skill from shader-skills is reserved for future shader work.

Run readiness after setup. Doctor defaults to Codex.

```bash
npm run playtest:doctor
npm run playtest:doctor -- --probe
```

**Platform notes.** The target MacBook Pro has an integrated and a discrete GPU. macOS chooses between them, so record which GPU served a timing. Run timed and visual sessions headed, in a visible window, because headless browsers may fall back to a software renderer.

**Capture analysis.** `npm run playtest:analyse` measures one image and writes a descriptive JSON report to .playtest/analysis, named after the image and the first eight hex digits of its SHA-256. An explicit report path must be a .json file under .playtest and may not replace the image or the input file. The tool reads the image once, hashes those bytes and feeds the same bytes to ffprobe and ffmpeg on stdin, so a file name never reaches either tool. Colour profiles and orientation metadata are not applied, alpha is dropped (the report notes both), and HDR or wide-gamut sources are refused. An optional JSON input names a palette, figure rectangles, ignored regions such as letterbox bars, value bands, tier rectangles and reserved hues; the input file's schema is in scripts/playtest/analysis-core.mjs. All lightness is perceptual Oklab L. The report gives a lightness histogram and spread, value-band occupancy, figure-to-ground contrast, dominant colours with their nearest palette role and distance, and blank, flat and uniform flags calibrated on the shipped rooms. Readings describe a frame; they never judge it.

```bash
npm run playtest:analyse -- .playtest/captures/yard.png --input .playtest/round/input.json
```

It refuses a missing, linked or oversized file, a flag-like or URL input, an undecodable image, an image over 16 megapixels, a rectangle outside the frame and ignored regions covering the whole frame with exit 2, naming the input, and a missing FFmpeg or ffprobe with exit 3; neither writes a report. Capture the canvas without the development HUD, which is drawn over it.

**Reference media.** `npm run playtest:media` prepares owner-supplied clips for study. Keep the owner-supplied reference catalog in `.playtest/resources/`, organized by topic with one folder per video and its sidecar/evidence. `.playtest/references/` is a legacy utility-fixture location, not the catalog. Reference media and generated evidence remain local and ignored. Reusable investigation findings belong in tracked, noncanonical snapshots indexed from [notes/explorations/README.md](notes/explorations/README.md); check that index before beginning design or implementation work.

```bash
npm run playtest:media -- probe .playtest/resources/movement-and-interaction/example/example.mov
npm run playtest:media -- frames .playtest/resources/movement-and-interaction/example/example.mov --count 12 --out .playtest/resources/movement-and-interaction/example/evidence/coarse-scan
npm run playtest:media -- excerpt .playtest/resources/movement-and-interaction/example/example.mov --start 30 --duration 20 --out .playtest/resources/movement-and-interaction/example/evidence/excerpt
```

Probe prints the picture stream (never attached cover art), duration, colour tags, whether the clip is over the frame pixel cap and whether it has audio; a clip without audio is reported silent, and sound is never assessed. Frames samples evenly spaced frames (12 by default, at most 48, set with the count option) within the video stream's own duration as full-range RGB PNG files named frame-01.png onwards. It converts the source's YUV matrix and range; untagged video is read as BT.709 from 720 lines up and BT.601 below. Primaries and transfer are not converted, so sources tagged HDR, BT.2020, Display P3 or any other non-sRGB gamut are refused. Scene detection runs on a downscaled copy; a cut (scene score above 0.3) falling after the previous sample and up to a frame marks that frame. If detection times out, the frames are still written and the cut fields are null. Excerpt makes a keyframe stream copy of at most 120 seconds in a container matching the source and reports where it actually starts, relative to the clip's start.

Each run writes a manifest.json into a fresh folder under .playtest/media, or a new folder named with the out option under .playtest. A frames manifest lists the source path, SHA-256, format and colour tags, the audio report, the requested and sampled counts, the scene cuts and, per frame, its file, seconds, timestamp (HH:MM:SS.mmm) and whether a scene cut precedes it. An excerpt manifest gives the requested start and duration, the capped duration and the actual start and duration. A failed run removes its folder. Sources must be a local regular file in a video container (MP4 or MOV, Matroska or WebM, AVI, MPEG-TS, FLV or GIF); playlists and concat lists, which would read other files, are refused, as are names containing a percent sign, which FFmpeg may treat as a frame pattern. The source is never written. The stamp option, with an optional letter, burns a timestamp and a variant letter into extra viewing copies and needs an FFmpeg build with the drawtext filter, which the default Homebrew formula lacks; without it the command exits 3. The media helper shares its input rules and process runner with the analysis tool.

**Blind judge sheets.** `npm run playtest:judge -- .playtest/round.json` validates a round, records its shuffle before publishing, and writes a fresh .playtest/rounds/<id>/sheet.html. Open that local file to compare two to four lettered captures. The page makes no network requests. Its scrollable tiles preserve captured display scale; full-size and centre-crop viewers with zoom controls and an explicit Back to comparison link, crops at one image pixel per display pixel, and Oklab greyscale/deutan/protan views support closer inspection. Descriptions, short brightness summaries and reference differences enter the page only after a pick is recorded; raw readings and the shuffle mapping stay in a separate closed Technical details fold.

Prepare a round against one build with matched capture settings. Use two to four variants, each with a capture, its readings and the replayable patch. The JSON schema is `RoundSchema` in `scripts/playtest/judge-sheet.mjs`. Open the generated sheet and use its lettered views to compare variants before recording the owner's choice.

```sh
npm run playtest:judge -- reveal .playtest/rounds/example A --words-file .playtest/owner-words.txt
npm run playtest:judge -- reveal .playtest/rounds/example none --words-file .playtest/owner-words.txt
```

Reveal copies valid UTF-8 owner words byte-for-byte into the JSON string, including whitespace and line endings. A letter also writes `entry-draft.json` with retained lettered captures and patches; it never edits the library. Set dry_run: true to suppress the draft even for a letter. Saved round records are capped at 16 MiB, separately from the 1 MiB input-file cap. Existing rounds and conflicting second picks are refused. Repeating the same pick and words recovers an interrupted reveal. Exit codes match analysis: 0 success, 2 refused input, 3 missing tool, 1 other failure. Building uses FFmpeg/ffprobe; revealing needs neither. Keep the private `round.json` away from the owner until they pick: blindness applies to the sheet, not to someone browsing its working files.

**Output.** Captures, sheets and probe output go to the .playtest folder at the repository root, which Git ignores. Only owner picks are committed to the [owner look library](design/look-library.md); its home and checks are present, with no entries yet.

---

## Codebase Architecture & Section Guides

The codebase follows strict Clean Architecture inward dependency rules (`interfaces -> application -> domain <- infrastructure`, with plug-and-play content packs in `src/content/`). Each section maintains its own human `README.md` and agent `AGENTS.md`:

| Section            | Human Guide (`README.md`)                                      | Agent Guide (`AGENTS.md`)                                      | Responsibilities                                                                               |
| ------------------ | -------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Root**           | [`README.md`](README.md)                                       | [`AGENTS.md`](AGENTS.md)                                       | Master project overview, setup, and global agent governance                                    |
| **Domain**         | [`src/domain/README.md`](src/domain/README.md)                 | [`src/domain/AGENTS.md`](src/domain/AGENTS.md)                 | Pure TypeScript simulation core, `SeededRandom`, `StateSliceKey<T>`, `CivilizationLegacyState` |
| **Application**    | [`src/application/README.md`](src/application/README.md)       | [`src/application/AGENTS.md`](src/application/AGENTS.md)       | Use-case orchestration, tick coordination, `RenderFrameBuilder`, port interfaces               |
| **Infrastructure** | [`src/infrastructure/README.md`](src/infrastructure/README.md) | [`src/infrastructure/AGENTS.md`](src/infrastructure/AGENTS.md) | Session NDJSON logger & compactor, save/load repository, confined local storage                |
| **Content**        | [`src/content/README.md`](src/content/README.md)               | [`src/content/AGENTS.md`](src/content/AGENTS.md)               | Plug-and-play Eras, Characters (Tiers 1–3), Rivals, Roles, Behaviors, Spaces, Props, Mechanics |
| **Interfaces**     | [`src/interfaces/README.md`](src/interfaces/README.md)         | [`src/interfaces/AGENTS.md`](src/interfaces/AGENTS.md)         | Three.js 60 FPS 3rd-person tracking renderer, Debug Inspector, HUD, composition root           |
| **Tests**          | [`tests/README.md`](tests/README.md)                           | [`tests/AGENTS.md`](tests/AGENTS.md)                           | Architecture boundary enforcement, unit tests, content contract tests, simulation tests        |

## Roadmap and defect status

The ordered roadmap is `project/roadmap.yaml`. The active defect ledger is `project/defect-ledger.yaml`. Read them through the checked commands:

```sh
npm run roadmap:next -- --json
npm run defects -- list --json
npm run defects -- list --include-resolved --json
npm run defects -- list --status open --json
npm run defects -- reconcile --check
```

The roadmap reports eligible work in declared order. Use the listing options to include terminal receipts or filter open defects. An optional proposal leaves roadmap status unchanged.

Defect writes require current revisions and retained evidence. If a resolution is interrupted, give the authorized writer its operation ID. The writer resumes the existing operation with `npm run defects -- reconcile --repair --operation-id <id>` and checks reconciliation again. Keep original receipt bytes. A stale revision, invalid evidence digest or corrupt record selector requires inspection before retry.
