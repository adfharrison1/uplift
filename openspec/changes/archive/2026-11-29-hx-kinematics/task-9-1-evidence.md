# Task 9.1 closing evidence — kinematics hardening

Status: delivery evidence after tasks **1.1–8.1** commits (`9279baa` through `bc9806d`). Five owned defects are **verified** in the ledger with `task-9-1-evidence/*.json`; owner commit approval for task **9.1** still pending.

## Fix, test, and reviewer binding

| Owned defect | Fix commits (primary) | Consumer proof |
| --- | --- | --- |
| S3-10 | `299bb13`, `c1b57b0` | Mode hooks, `cognitivePhaseTransitions.ts`, schema prune; `WorldStateCodec.test.ts`, golden parity after refactor |
| S3-11 | `6e693f7` | `simulation.test.ts` blocked telemetry; golden `proving-slice-portal-truncate`; matrix truncation rows |
| S3-12 | `3958bdc` | `simulation.test.ts` replan/live anchor; `WaypointNavigator` `withLivePositionOnFirstHop` |
| S3-15 | `7b5b179` | Reducer `zero_speed_locomotion`; `simulation.test.ts` `zero_speed` status |
| S3-17-hop | `bc9806d` | `hopMeters`, portal `spaceId`, `teleportEntityIds`; `Kinematics.test.ts`, golden hop probe |

## G1–G6

| Gate | Result and limit |
| --- | --- |
| G1 Consumer trace | `requestWaypointMove` / `dispatchEffects` → reducer `move_entity_to_waypoint` → `stepKinematics` / `tick` → arrivals, locomotion transitions, telemetry → golden digests and coordinator pose snapshots for render interpolation. |
| G2 Trust boundary | Zero-speed and unknown-entity paths reject without mutation; non-finite `tick` rejects; portal truncation emits `Blocked` instead of silent dwell. |
| G3 Performance | Fixed-step cap unchanged; hop metadata is O(path) on assign. **Unverified:** reference Mac verify under 5s and 60 FPS browser presentation. |
| G4 Failure containment | Barred portal, zero speed, and failed requests preserve pre-call state in covered coordinator tests; golden portal fixture documents truncation trail. |
| G5 Defect reconciliation | Five owned defects **open** → **verified** via checked transitions with `task-9-1-evidence/*.json`; [finding-inventory](finding-inventory.md) updated; `npm run defects -- reconcile --check` at checkpoint. |
| G6 Scenario traceability | [Matrix](task-9-1-scenario-matrix.md) **45/45** consumer rows (**17+14+14** in section tables; intro rollup follows delta requirement headings); focused consumer vitest **81/81** in **12 files**. |

## Verification

- `openspec validate hx-kinematics --strict` — at checkpoint
- `npm run verify` — PASS at checkpoint
- `npm run defects -- reconcile --check` — after transitions

## Process notes

- Tasks **1.1–8.1** each obtained two task reviews per uplift apply gates before owner commit.
- No unplanned source fixes beyond task-scoped kinematics hardening commits listed above.

## Limits

Golden hop-metre checkpoint wording is satisfied via post-dispatch hop probe plus digest stability, not per-checkpoint hop reads inside `runScenario`. Cross-space `waypoint_arrival` telemetry `spaceId` is covered indirectly via `arrivals` and domain tests, not a dedicated telemetry assertion. Parent **S3-17** siblings (`step`, `save`, `clamp-rng`) remain outside this change scope.