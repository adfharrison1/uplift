# Proposal

## Why

The determinism harness can now trust golden hashes; the next M1 hardening slice must make waypoint locomotion safe to extend (hosted commit, steer, and presence modes) and correct under portals, retargets, and blocked routes. Root-and-branch findings **S3-10** through **S3-12**, **S3-15**, and **S3-17-hop** show silent doorway dwell, wrong replan anchors, zero-speed stalls, and missing boundary coverage—behavior the proving-slice path already exercises but does not yet guarantee.

## What Changes

- Refactor **`stepKinematics`** under the existing golden run first: introduce a per-step **mode context** and split integration into **commit** (waypoint snap and path dequeue), **steer** (yaw and segment integration), and **presence** (same-space separation) without changing outward freeze, invalid-`dt`, or pause semantics.
- Centralize **cognitive phase transitions** in one helper and remove **stale phase fields** that block hosted modes (**S3-10**).
- Emit structured **`LocomotionTransitionEvent`** records `{ behaviourId?, outcome: Arrived | Blocked | Interrupted, residualDtSeconds }` for coordinator telemetry and future eval, alongside existing arrival events.
- Fix **closed-door truncation** so entities do not silently dwell in a blocked doorway (**S3-11**); clarify **truncation vs blocked planning** consumers.
- Replan moves from the entity's **current body position and `spaceId`**, not only `waypointId` (**S3-12**).
- Reject **zero-speed** locomotion requests or entity states that cannot complete a hop (**S3-15**).
- Document **hop segment length in metres** on each path target and flip **`spaceId` when a hop crosses a portal plane** at integration time, with golden and unit coverage for mid-hop portal and truncation edges (**S3-17-hop**).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `continuous-kinematics-and-world-reducer`: mode-split `stepKinematics`, shared phase-transition helper, locomotion transition outcomes, zero-speed rejection, and stale field removal.
- `waypoint-navigation-and-portals`: retarget anchoring, truncation dwell semantics, portal mid-hop `spaceId`, hop metres on path targets, and blocked-outcome scenarios.
- `embodied-spatial-steering`: presence stepping hosted in the kinematics mode context without altering separation invariants.

## Impact

Depends on archived **hx-determinism-harness**. Touches `src/domain/simulation/KinematicsEngine.ts`, `WaypointNavigator.ts`, `WorldState.ts` (only if field removal requires schema touch), `SimulationCoordinator.ts`, `tests/unit/domain`, `tests/unit/application/SimulationCoordinator.test.ts`, and new or extended **`tests/golden/`** portal/truncation fixtures. Resolves ledger-owned **S3-10**, **S3-11**, **S3-12**, **S3-15**, and **S3-17-hop**. Does not ship **pre-05d** rendering, **05d** player input, full **05f** eval runner, or new content packs. Runtime and tests remain offline with no API keys. Dev-stage motion and telemetry surface outcomes; there is no diegetic blocked-move feedback until **05d**.

## Non-goals

- Player-facing click-to-move or control-frame input (**05d**).
- Mesh or portal hinge rendering changes.
- Behavior-module AI or utility selection beyond transition event shape.
- Performance rework of render-frame assembly (**S3-16** remains open elsewhere).