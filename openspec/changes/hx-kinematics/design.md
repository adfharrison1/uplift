# Design

## Context

Waypoint locomotion ships in domain `KinematicsEngine.ts` (continuous integration, cognitive phases, separation) and `WaypointNavigator.ts` (BFS planning, portal truncation). `SimulationCoordinator.stepFrame` truncates paths, calls `stepKinematics`, and logs arrivals. Golden harness scripts already exercise move-dispatch and fixed-step ticks but not portal closure mid-route or replan-from-mid-hop. Ledger findings **S3-10**–**S3-12**, **S3-15**, and **S3-17-hop** anchor this change.

## Goals / Non-goals

**Goals:** Mode-split refactor under golden parity; structured locomotion outcomes; correct portal/truncation/replan/zero-speed behavior; headless tests and at least one golden fixture for portal edges.

**Non-goals:** Player input, renderer portal hinges, eval runner packaging, new packs, or render-frame performance (**S3-16**).

## Decisions

### Golden-first refactor

1. Add a committed golden fixture that moves through a portal and bars the door mid-route **before** large `KinematicsEngine` edits.
2. After each refactor task, `npx vitest run tests/golden` must match digests (or update expectations only when behavior intentionally changes per spec).

### `KinematicsStepContext`

Introduce an internal context (not exported from domain index initially) carrying:

- frame `dtSeconds`, `deliberationScale`, mutable arrival/transition arrays
- `SeparationContext` for presence
- per-entity scratch for segment anchors

Split `advanceEntityPath` into:

- **commit** — zero-length arrivals, path dequeue, `spaceId`/`waypointId` updates, `LocomotionTransitionEvent` with `Arrived`
- **steer** — partial segment integration, yaw, hop consumption
- **presence** — existing `separationSlide` path only on steer branch

### Phase transition helper

Extract `transitionCognitivePhase(entity, toPhase, leftoverDt, transitions)` (name TBD) to replace duplicated pushes in dwell/deliberation branches. Remove unused/stale fields on `EntitySimulationState` identified in **S3-10** (exact fields determined during apply from schema grep; save codec round-trip required).

### `LocomotionTransitionEvent`

```ts
export type LocomotionOutcome = 'Arrived' | 'Blocked' | 'Interrupted';
export interface LocomotionTransitionEvent {
  readonly entityId: string;
  readonly behaviourId?: string;
  readonly outcome: LocomotionOutcome;
  readonly residualDtSeconds: number;
}
```

`stepKinematics` returns these in `KinematicsStepResult`. Coordinator logs under `category: 'kinematics'` with `action: 'locomotion_transition'`. `behaviourId` optional until behavior modules attach it.

### Replan anchor (**S3-12**)

`requestWaypointMove` shall pass an anchor waypoint derived from:

1. `entity.waypointId` when position is within snap epsilon of that waypoint's registry position in current `spaceId`, else
2. nearest waypoint in current `spaceId` by XZ distance (deterministic tie-break: ascending id), with hop planning from that id while retaining live `position` for first-hop `hopMeters`.

Document in domain AGENTS; implementation may extend `planWaypointPath` with optional `fromPosition` or a coordinator-local pre-hop without breaking BFS id order.

### Truncation dwell (**S3-11**)

When truncation empties `activePath` at a portal threshold, **`stepKinematics`** emits `outcome: Blocked` (domain owns the outcome; coordinator logs only). Proving-slice entities default to `idle`. Replan replacing a path emits `Interrupted` once. No silent dwell via `enterPerformingDwell` on an empty path after a bar.

| Trigger | Outcome |
| --- | --- |
| Portal closed/barred truncation | `Blocked` |
| Successful replan replacing `activePath` | `Interrupted` |
| Terminal hop complete | `Arrived` |

### Stale fields (**S3-10**)

Clear on transitions (enforced via phase helper tests): incompatible `phaseRemainingSeconds` on `idle`/`moving`; `pendingDwellSeconds` / `pendingCooldownSeconds` when entering `idle`; stale `activeBehaviorId` when behavior completes. Exact removals finalized in task 3.1 with codec table tests.

### Portal `spaceId` and render teleport

`spaceId` flips at commit/arrival snaps aligned with `WaypointArrivalEvent`. When `spaceId` changes in a substep, coordinator SHALL add the entity to `teleportEntityIds` for that render frame (same rule as waypoint arrivals) so dev play does not lerp across resident stages.

### Glossary

**Kinematics presence mode** (XZ separation hook) is not the campaign **presence function** (**cm-presence-and-materialize**).

### Zero speed (**S3-15**)

Reject at reducer dispatch: `move_entity_to_waypoint` with `walkSpeedMetersPerSec === 0` on entity returns rejected outcome; coordinator maps to failure status without mutation. Kinematics guard remains as belt-and-suspenders.

### Hop metres

Add optional `hopMeters` on `WaypointTarget` (Zod + codec). Reducer fills on path assign from prior anchor distance. Tests assert distances on proving slice.

## Layer placement

| Piece | Layer |
| --- | --- |
| Mode split, events, phase helper | `src/domain/simulation` |
| Truncation / plan anchor tweaks | `WaypointNavigator.ts` or coordinator |
| Telemetry | `SimulationCoordinator` (application) |
| Golden fixtures | `tests/golden` |

## G1–G4 notes

| Gate | Trace |
| --- | --- |
| G1 | `runScenario` / coordinator `tick` → `stepFrame` → truncate → `stepKinematics` → domain state + telemetry NDJSON port in tests |
| G2 | Invalid speeds, unknown waypoints, closed portals — no silent mutation |
| G3 | Same O(entities) per frame; no extra allocations beyond transition arrays (measure on reference Mac during apply; not a proposal gate) |
| G4 | Truncation + blocked outcome leaves consistent `spaceId`/phase; golden save/load unaffected on non-kinematics fields |

## Risks / trade-offs

- Golden digests may require expectation updates when blocked-outcome semantics change—acceptable when spec-backed.
- Replan anchor heuristic must stay deterministic and documented to avoid eval drift.

## Testing plan

- Extend `tests/unit/domain/Kinematics.test.ts` for zero-speed, truncation outcomes, hop metres.
- Extend `tests/unit/application/SimulationCoordinator/simulation.test.ts` for retarget mid-hop and portal bar.
- New golden fixture `proving-slice-portal-truncate.fixture.json` (or similar) with committed digests.

## Documentation

Update `src/domain/README.md`, `src/domain/AGENTS.md`, `src/application/README.md`, `src/application/AGENTS.md`, and `tests/README.md` when behavior exports change.