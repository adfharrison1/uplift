# Task 4.2 — doctor and headed smoke

## Scope and consumer trace

The new `playtest:doctor` and `playtest:smoke` package scripts call two local modules. Doctor reports component readiness and exits compatible 0, degraded 2 or incompatible 1. It validates core matrix prerequisites before consuming them, checks CLI help, browser files, repository skill/link, contract version, tools, shared skills and harness links. Available Git metadata or `.uplift-source-commit` stamps are compared with matrix pins; unstamped copies are explicitly unattested, not falsely source-verified. Optional `drawtext` reporting fulfils accepted T32-P-01. `--probe` launches/closes a headed browser and confirms a configured device scale is honoured.

Smoke refuses occupied loopback port 5173, starts detached strict-port Vite, opens a unique headed CLI session/profile, installs HTTP/WebSocket origin guards before navigation, polls the contract, holds the configured movement key for one second and releases it, then reads actual movement, captures the canvas with HUD isolation, runs analysis with the contract palette, checks bounded entity pages and fails on console/blocked-request errors. It uses the installed CLI only, no new browser library or dependency.

CLI artifacts, profile, capture, summary and analysis stay under a fresh ignored `.playtest/` run directory. The owner additionally requested keeping `.playwright-cli/` out of Git: its root ignore rule now covers manual CLI runs too. No existing tracked files were removed. This one-line owner-directed ignore change accompanies the three implementation/config files (doctor, smoke, package.json). The matrix edit changes only a prose availability description; no configuration or governance semantics change.

Cleanup requests only the owned session's close, then uses launch-specific daemon/profile markers and retained PID/start-time/group identities for fallback termination. Descendants remain eligible after a root exits; PID reuse is refused. The native regression leaves a resistant child orphaned, interrupts smoke and proves it dies while an unrelated tree survives. Process groups escalate after 500 ms using the existing verification helper. No global browser cleanup is issued.

## Verification and observed limits

- Focused doctor/smoke tests: 35 passed; final observed duration 2.47 s. Earlier 31-case run passed after granting the native process-table access that the sandbox initially denied.
- Focused doctor/smoke/document-truth run: 52 tests / 3 files passed, 6.42 s observed.
- `npx tsc --noEmit`: PASS. `git diff --check`: PASS. Root AGENTS 1,042 → 1,044 words, within 1,050.
- Real `npm run playtest:doctor`: justified `degraded`, exit 2. FFmpeg has no drawtext filter; overlay stamping is unavailable, while frame extraction/excerpts and core components remain available. Shared skills have no Git/stamp, reported explicitly as source-pin unattested.
- Real `npm run playtest:doctor -- --probe`: headed launch/close and deviceScaleFactor probe passed. The later drawtext check correctly changes the ordinary overall result to degraded; it does not disable the headed probe.
- Final real `npm run playtest:smoke`: PASS. Opened the complete capture in `.playtest/smoke-ecd77ded-9dc2-4b7b-b466-de505a85d8f4/canvas.png`: dark but nonblank gameplay geometry/operative, canvas only with no HUD. The generated `.playwright-cli` is inside that ignored run folder. No art-direction preference or hardware performance claim follows from this canary.
- After smoke: `lsof -nP -iTCP:5173 -sTCP:LISTEN` returned no listener; CLI session list was empty. Tests independently exercise unrelated-session preservation on success, assertions, interruption and failed close.
- `git check-ignore .playwright-cli/example.yml` confirms the owner-requested ignore rule; `git ls-files .playwright-cli` was empty.
- Final full verification and defect reconciliation results are reported at the task approval checkpoint. No tests require a real browser, FFmpeg, GPU, cloud service or API key. Native cleanup tests need host process-table access; ordinary HTTP tests still need loopback access.

Initial full verification found generated root CLI YAML formatting and two documentation-reference issues. The CLI cwd is now its ignored run directory, with a command-adapter regression; README uses the complete doctor command and describes optional output folders without claiming nonexistent tracked paths. No architecture assertion or ignore exception was weakened to pass. The native regression's first failure was sandbox `spawn EPERM`; the same test passed with approved host access. Reviewer findings and their fixes are retained in [the paired review record](task-4.2-reviews.md).

Execution is checkpoint-only: no game hot-path changes. Vite readiness is bounded at 30 s, contract/drawing polling at 10 s each, execution at 120 s with abort propagation, child stdout/stderr combined at 1 MiB, and cleanup commands/snapshots have separate bounded timeouts. Durations above are observations, not timing assertions. Native process coverage is POSIX on this Mac; the browser ownership adapter requires POSIX `ps`/groups and does not claim native Windows smoke support.

## Documentation integrity

| Home / existing meaning | Retention and navigation |
| --- | --- |
| Root README workflow availability | All four workflows remain available; only doctor/smoke move from planned to delivered. Probe stays planned. Setup, pins and manual protocols retained. New readiness/canary paragraph owns command usage and limitations. |
| Root AGENTS skill link | Existing link describes doctor/smoke too; every other policy paragraph retained. |
| Test README/AGENTS | Paired append describes fixtures, native process proof and real-browser limits; previous tests and guardrails unchanged. |
| SKILL availability, play cleanup, judge preparation | Replace obsolete helper-unavailable statements with delivered readiness/canary links/commands, retaining manual matching/timing and owned cleanup boundaries. |
| Matrix canary description | Same proving-pack/canary coincidence and future fixture selection; smoke now available, full reference checks still planned. |
| `.gitignore` | Existing entries retained; add only generated CLI directory. |
| Design status index, Where-facts-live, roadmap, disposition and design navigation | Unchanged: approved developer tools ship, no new game design feature, preference or roadmap ordering. Probe/governance/pilot tasks remain pending. |
| Exploration index/snapshots and owner inbox | Unrelated concurrent changes left untouched; no owner wording moved or cut. |

Canonical operational details live in script/schema consumers and root tools guide, with workflow pointers. Captured installed CLI help is a test fixture, not a source pin or second tool manual. Current task leaves its checkbox pending until the approved commit. Review history remains immutable.

## G1–G6

| Gate | Evidence and result |
| --- | --- |
| G1 | npm → actual scripts → CLI/browser contract → real moved focus, analysed and opened capture, bounded pages → clean session/port consumer. Doctor report observed and headed scale consumer verified. |
| G2 | Named axes: malformed matrix, command injection, off-origin network and borrowed sessions. Zod rejects unsafe configuration before dependent reads; trusted argv never uses shell; pre-navigation HTTP/WS routing blocks externals; unique launch markers confine cleanup. |
| G3 | No runtime hot path; checkpoint process caps/deadlines and bounded pages above. No FPS or GPU-headroom claim. |
| G4 | Occupied port, strictPort race/failure, missing contract, failed assertions, missing tools, SIGINT, failed close and resistant orphan covered; unrelated tree/session preserved and owned Vite/browser stopped. Missing local capabilities yield visible readiness states. |
| G5 | Three review findings fixed and independently confirmed in paired record; accepted T32-P-01 now has the promised capability report. Checked reconciliation is part of final checkpoint. |
| G6 | Doctor test cases cover task readiness/link variants, missing core/optional tools, contract/source mismatch, malformed matrix, real-help compatibility and no-shell argv. Smoke cases cover every task failure/ordering/ownership scenario; real headed evidence closes the actual consumer path. Optional helper deficits and Windows-native coverage remain explicit limits. |
