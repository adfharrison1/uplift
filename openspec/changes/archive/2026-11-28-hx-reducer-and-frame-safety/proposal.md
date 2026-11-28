# Proposal

## Why

Discrete effect application still throws on bad ids, aborting the rest of a batch; pause skips reducer work entirely; an uncaught frame exception stops the browser loop; play status can stick across unrelated calls; and debug free-cam is tied to the same signal as player pause. Hardening 5 closes those M1 safety gaps before fixed-step tick and the determinism harness depend on trustworthy dispatch and frame recovery.

## What Changes

- Extend batch effect application so each command yields an **applied** or **rejected** outcome with a stable reason code; invalid commands no longer throw out of the batch (throws reserved for contract tests where explicitly required).
- Keep **one domain freeze bit** on `WorldState`: while frozen, continuous time (`stepFrame`, kinematics, cognitive timing) does not advance, but `dispatchEffects` still runs the pure reducer and returns per-effect outcomes.
- Add **`labMode`** on `PlaySession` (inspector / stage-lab ergonomics). Entering lab mode also holds the freeze bit; **free-cam keys** gate on `labMode`, not on pause alone. Split F3/backtick so pause and lab responsibilities match the root-and-branch pause/lab ruling without a second domain pause flag.
- Recompute **`PlaySession` request status** on every public request and frame boundary instead of retaining stale values across unrelated operations.
- Wrap the browser **`requestAnimationFrame` loop** in failure containment that logs or surfaces a recoverable error and re-arms the next frame.
- Align planned **05e** wording so lab mode is not described as a second domain pause flag.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `deterministic-simulation-primitives`: normative batch effect outcomes, reason codes, and freeze-bit dispatch semantics (reducer runs while time is frozen).
- `play-shell`: lab mode versus player pause, free-cam gating, sticky-status fix, and frame-loop failure recovery.

## Impact

Depends on archived save-integrity work. Touches domain `applyWorldEffects`, application `SimulationCoordinator` and `PlaySession`, and interfaces `browserMain` / `playInput`, with headless unit tests and paired README/AGENTS updates. Resolves roadmap-owned findings **S3-04**, **S3-05**, **S3-06**, **S3-18**, and **S5-14**; revisits **HXSLICE-TELEM-DISPATCH-01** when dispatch telemetry on rejected effects is finalized. No player menus, audio freeze, watch clocks, or cloud inference. Runtime and tests remain fully local.