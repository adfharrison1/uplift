# Proposal

## Why

The campaign still advances simulation time with one raw animation-frame delta into `stepFrame`, so a long hitch or tab backgrounding can move entities and cognitive clocks by different amounts than replay or the upcoming determinism harness will assume. Renderer poses still snap to discrete kinematic states with no interpolation seam. Hardening 6a pins a fixed 1/60 s simulation step, a named coordinator tick order, and render alpha before the golden-run harness depends on stable stepping.

## What Changes

- Introduce **`SimulationCoordinator.tick`** (or equivalent) with a **documented phase order** that owns portal truncation, fixed `stepKinematics` slices, and a single cognitive pulse per display frame.
- Add a **fixed-step accumulator** (`1/60` s) with **capped catch-up** per animation frame; wall-clock delta feeds the accumulator, not direct kinematic integration.
- Move **PlaySession** simulation stepping out of the raw `frame(dt)` path into the coordinator tick so phase order is centralized (**BREAKING** for callers that relied on `stepFrame` once per raw `dt`).
- Expose **interpolation state** (`alpha`, prior pose snapshot, teleport markers) so **RenderFrameBuilder** lerps entity positions and focus yaw between simulation states.
- Update **browser composition** to drive the accumulator from `requestAnimationFrame` without changing pause, lab, or frame-guard semantics from hardening 5.
- Add headless tests for **equivalent dt splits**, **catch-up caps**, **phase order**, and **interpolated render poses**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `play-shell`: fixed-step simulation accumulator, coordinator tick phase order, and render interpolation between simulation states.

## Impact

Depends on archived **hx-reducer-and-frame-safety**. Touches `SimulationCoordinator`, `PlaySession`, `RenderFrameBuilder`, and `browserMain`, with unit tests and paired application/interfaces README and AGENTS updates. Resolves roadmap-owned findings **S3-07-raw-dt**, **S3-09-order**, **S3-17-step**, and **S5-04**. Does not ship the determinism harness (**hx-determinism-harness**), player menus, audio freeze, or watch clocks. Runtime and tests remain fully local.