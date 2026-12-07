# Play the shipped build

Play/show requests exercise current behavior and report inspected evidence. They do not authorize source changes, a prototype or a taste decision. Read the installed `playwright-cli` skill for syntax and use a named, headed session. Inspect the working tree first and leave source unchanged. Do not replace an occupied server/session or close unrelated browser work; record whether you own or merely use an existing local server.

## Observe through the contract, act through controls

Wait with a bounded timeout for `globalThis.__UPLIFT_AGENT_PLAYTEST__`. Read `version`, `capabilities()` and `summary()`; the matrix's `contract_version` is the expected major version. Only read contract methods in page evaluations. Do not reach into the stage inspector, simulation coordinator, lab save API or arbitrary application globals. Fixture selection, deterministic stepping/replay, recent events, trace correlation, debug views and GPU timing remain unavailable unless capability discovery actually says otherwise.

Use real key/mouse input, then inspect the view and a concise summary before deciding the next input. Release held keys in cleanup. Page `entities`, `props`, `lights`, `footprints` and `doors` with their returned cursors and bounded limits; on a stale residency cursor restart rather than mixing rooms/generations. Do not dump the world. For camera-relative movement read summary `controlYawDegrees`, the yaw the next input frame uses, rather than deriving a heading from camera position/target, which blends; it is null when nothing current is drawn, so wait and reread instead of assuming zero. The matrix `controls.movement_keys` names the key for each direction. Input latches its yaw, so release keys before each correction and press again. Positions are world metres and query screen rectangles are canvas CSS pixels; record the frames and scale when comparing pixels or limits.

This short input burst → inspect actual image and concise state → adjust loop credits Trail of Bits' `openai-develop-web-game` workflow: https://github.com/trailofbits/skills-curated/tree/main/plugins/openai-develop-web-game. It imports no second browser client, game driver, permanent progress file or synthetic time-step hook.

## Canvas captures and sidecars

Capture the canvas region, not the entire page. An element screenshot includes overlapping HUD siblings, so use Playwright's screenshot-only `style` option to hide `[data-shell-layer="dev-hud"]` and `[data-shell-layer="diegetic"]` while taking it; Playwright restores those styles. This is capture isolation, not a game-state setter. Keep lab/debug images in a separately labelled diagnostic pass.

Use the owner's actual viewport and device scale in the CLI context config, and confirm the captured dimensions match CSS size × display factor. Keep antialiasing and renderer pixel ratio the same across variants. The drawing buffer alone is not the displayed canvas at a high display scale. A canvas screenshot can be taken through the CLI's `run-code` browser-automation command with `page.locator('canvas').screenshot({ path, scale: 'device', style })`; application state calls remain contract-only.

For a judging capture, pause with real `P` input and read the summary after the stage reports drawing, paused and lab mode off. Save it as the sidecar alongside actual capture parameters; read again after capture to reject warming, residency changes or pose drift. For ordinary motion evidence do not silently pause away the behavior being shown. For matched judging frames take three captures, reloading and restoring the checked pose through controls between them, then keep the median-lightness capture. Retain the matched camera/focus pose and summary, rather than treating a matching tick as proof of the same picture.

The current summary has focus position and camera pose but no focus yaw. A judge round's sidecar also needs separately evidenced `yawRadians`; an untouched, known launch heading can provide it. Otherwise report judging-pose evidence incomplete rather than inventing a zero heading. The judge builder checks the sidecars, settings and image/report bindings; it does not prove that a falsely authored sidecar describes the pixels.

Open and inspect every capture you report, including full frames before crops. Run analysis with a supplied palette from the summary, record its descriptive flags/readings, and separate a dark valid scene from a failed blank capture. A saved path without an opened image is not inspected evidence. Store captures, sidecars and readings in `.playtest/` and retain no prototype edits.

## Headed timing and diagnostics

Use foreground headed Chrome/Chromium. During a timing window do not take screenshots, record video or trace. Discard the first rolling window after load, settle for five seconds and read timing only when `frameTiming()` has at least 250 samples. Record GPU, representativeness, median/p95/max intervals, draw calls and triangles. A software or unavailable GPU reading is not representative. These intervals expose missed frames, not GPU headroom or a 60 FPS guarantee.

Use the relevant [diagnostic guide](../SKILL.md#diagnostic-guides) to distinguish competing causes. Use a separate diagnostic pass for lab/debug views, with its state and purpose recorded. Never use stage-lab save routes as a shortcut for a player-view pass. The collision/bounds probe is planned and must not be invoked yet. Once delivered, run it only on request to compare per-part blockers with drawn extents and real first-contact walking, separate obstructed approaches and known overhead blocking, inspect its table, and file verified mismatches through the checked defect commands. The initial maintenance matrix lists its intended check; that is not an installed command.

## Report and restore

Show the observed result, inspected captures and relevant concise contract readings. State which controls and timing conditions were used and which effects remain unassessed. Release input and close only sessions/processes you own. Do not commit source changes or infer an owner preference. Use `npm run playtest:doctor` for readiness (add `-- --probe` for an isolated headed open/close and display-scale check), and `npm run playtest:smoke` for the real-input canary. Smoke owns its server/session, refuses an occupied port and prints a canvas capture that must be opened and inspected. It is not a timing pass; the manual controls above remain the play procedure.
