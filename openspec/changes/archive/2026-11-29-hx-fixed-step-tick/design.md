# Design

## Context

See [proposal.md](proposal.md). Today `browserMain` passes raw `dtSeconds` into `PlaySession.frame`, which calls `coordinator.stepFrame(dtSeconds)` once then `pulseCognitiveScheduler` (`PlaySession.ts` ~205–210). `stepFrame` clamps oversized deltas to `MAX_FRAME_DT_SECONDS` (`0.25`) but still integrates that clamped value in one integration pass (`SimulationCoordinator.ts`). `RenderFrameBuilder` maps `worldState.entities[*].position` directly into poses with no blend state (`RenderFrameBuilder.ts`). Roadmap hardening 6a and **hx-determinism-harness** require repeatable fixed steps and a render seam before golden runs.

Owned defects: **S3-07-raw-dt**, **S3-09-order**, **S3-17-step**, **S5-04**.

## Goals / Non-Goals

**Goals:** Fixed `1/60` s simulation steps with bounded catch-up; single named tick entry point; one cognitive pulse per display frame after substeps; render alpha + teleport markers; headless proof for split equivalence and interpolation.

**Non-Goals:** `hashWorldState`, golden replay files, ESLint determinism lint (**hx-determinism-harness**); queued player commands API beyond what tick needs internally; audio watch freeze; changing domain kinematics integrator math itself (**hx-kinematics** stays later). No cloud dependencies.

## Decisions

### 1. Fixed step and catch-up cap

`define FIXED_SIMULATION_STEP_SECONDS = 1/60`.

Per display frame, add wall `dtSeconds` to an accumulator. While `accumulator >= FIXED_SIMULATION_STEP_SECONDS` and `stepsThisFrame < MAX_CATCHUP_STEPS`, consume one fixed step from the accumulator.

`MAX_CATCHUP_STEPS` defaults to `15` so one frame cannot simulate more than `0.25` s of gameplay without an explicit pacing override—matching today's `MAX_FRAME_DT_SECONDS` clamp intent. `FAST_EVAL_PACING_CONFIG` may allow a higher cap for millisecond headless suites; document in tests only.

When paused or `dtSeconds === 0`, consume no substeps; accumulator may hold remainder without advancing simulation.

### 2. Named `tick` phase order

Add `SimulationCoordinator.tick(frameDtSeconds): TickResult` (name negotiable in implementation) that performs phases in this order:

1. **Validate** incoming `frameDtSeconds` (finite, non-negative); freeze early when paused.
2. **Accumulate** wall time into the fixed-step remainder for this frame.
3. **Snapshot interpolation-from state** (entity positions + focus yaw relevant to render) before any substep mutates `WorldState`.
4. **Repeat fixed substeps** (up to cap): truncate paths at portals → `stepKinematics(FIXED_SIMULATION_STEP_SECONDS)`; record arrivals/teleports for interpolation markers.
5. **Pulse cognition once** per display frame via `pulseCognitiveScheduler` after all substeps (not once per substep).
6. **Snapshot interpolation-to state** and compute `alpha = remainder / FIXED_SIMULATION_STEP_SECONDS` for the partial interval after the last full substep.
7. **Return** `TickResult` with kinematics/cognitive aggregates, `alpha`, `teleportEntityIds`, and both pose snapshots.

`stepFrame` may become a thin wrapper for legacy tests during migration, but **play-shell consumer path** MUST call `tick` only.

### 3. PlaySession and browser wiring

`PlaySession.frame` calls `coordinator.tick(dtSeconds)` instead of separate `stepFrame` + `pulseCognitiveScheduler`. Resident stage resolution and render build stay in `frame` after tick.

`browserMain` continues to compute wall delta; no change to frame-guard, lab, or pause routing.

### 4. Render interpolation seam

Extend `RenderFrameBuilder.buildFrame` inputs with `interpolation: { alpha, fromPoses, toPoses, teleportEntityIds }` (exact shape in implementation). For each drawn entity, when `alpha` is in `[0,1)` and the entity is not in `teleportEntityIds`, lerp position (stage-local) and shortest-arc yaw between snapshots. Teleports and space changes use `to` pose only (no lerp across discontinuity).

`PlaySession` passes snapshots from `TickResult`; when paused with zero substeps, `alpha` is `0` and from/to may match.

### 5. Teleport markers

Mark an entity teleport when a fixed substep reports waypoint arrival, path truncation that snaps position, or focus space change during that frame. Tests assert lerped midpoint for smooth motion and snap for teleports.

## Consumer and gate trace

**G1 fixed step:** rAF → `browserMain` dt → `PlaySession.frame` → `tick` → N× `stepKinematics(1/60)` → observable entity position after known hitch dt in unit test.

**G1 interpolation:** `tick` snapshots → `buildFrame` → entity NDC/camera pose in headless frame snapshot test.

**G1 phase order:** spy or telemetry ordering test: truncate before kinematics; cognitive pulse after last substep.

**G2:** Non-finite dt still rejects; catch-up cap prevents unbounded work on hostile wall clock.

**G3:** Max 15 substeps × kinematics cost per frame; no extra full-world clones beyond two pose snapshots (reference Mac measured in delivery, not asserted in unit tests).

**G4:** Pause zeros substeps; frame guard from hardening 5 unchanged.

**G5:** Bootstrap inventory lists owned defects; verify at delivery.

**G6:** Map play-shell delta scenarios to `SimulationCoordinator.test.ts`, `PlaySession.test.ts`, `RenderFrameBuilder.test.ts`, and browser composition tests where applicable.

## Risks / Trade-offs

- **Changing play-shell SHALL on frame stepping** → MODIFIED requirement replaces raw-dt scenarios; archive sync must merge carefully.
- **Cognitive pulse once per frame vs per substep** → preserves current promotion rate; may shift timing slightly under catch-up; document in tests and revisit if design requires per-substep pulses.
- **Snapshot memory** → two compact pose maps per tick; acceptable on reference hardware for proving slice cast size.

## Migration Plan

Implement coordinator tick + accumulator, rewire PlaySession, add interpolation inputs to render builder, then browser stays on `frame(dt)`, then docs and closing evidence. No save-format change if snapshots are render-only.