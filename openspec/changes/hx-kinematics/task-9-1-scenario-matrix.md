# Task 9.1 delta scenario trace

Three delta specs contribute **45 scenarios** (continuous-kinematics **17**, waypoint-navigation **15**, embodied-spatial-steering **12**). Each row names an automated consumer and result. Focused harness command: `npx vitest run tests/unit/domain/Kinematics.test.ts tests/golden tests/unit/application/SimulationCoordinator` → **81/81** in **12 files** (recorded at delivery). Full `npm run verify` passed after tasks **1.1–8.1**. No browser manual walk or reference-Mac wall-clock claims.

## continuous-kinematics-and-world-reducer

| Delta scenario | Named consumer | Result |
| --- | --- | --- |
| Mode order within one entity step | `tests/golden/baseline.test.ts`; mode hooks in `KinematicsEngine.ts` | PASS |
| Pause and invalid dt unchanged | `Kinematics.test.ts` freeze and `RangeError` cases | PASS |
| Arrived outcome on terminal snap | `Kinematics.test.ts` locomotion transition residual dt | PASS |
| Blocked when path cannot advance | `Kinematics.test.ts` empty path `Blocked` | PASS |
| Blocked after portal truncation | `simulation.test.ts` barred portal `locomotion_transition` telemetry | PASS |
| Interrupted on replan cut | `fixed-step.test.ts` second path dispatch | PASS |
| Deliberating → moving helper | `Kinematics.test.ts` pacing waterfall | PASS |
| Fast-eval zero-duration waterfall | `Kinematics.test.ts` `FAST_EVAL_PACING_CONFIG` | PASS |
| Continuous integration and delta handling | `Kinematics.test.ts` multi-frame integration | PASS |
| Bounded separation during movement | `Kinematics.test.ts` separation caps | PASS |
| Optional space-kind directory | `Kinematics.test.ts` off-stage / room pair | PASS |
| Multi-waypoint arrival ordering | `Kinematics.test.ts` `wp_zero/wp_mid/wp_end` | PASS |
| Kinematics freeze and invalid dt | `Kinematics.test.ts` pause + `RangeError` | PASS |
| Overlapping movers / lone mover | `Kinematics.test.ts` paired and lone paths | PASS |
| Zero-speed locomotion rejected | `Kinematics.test.ts` + `WorldEffectReducer.test.ts` + `simulation.test.ts` `zero_speed` | PASS |
| Stale extension fields removed | `WorldStateCodec.test.ts` round-trip + reducer phase clears | PASS |
| Locomotion transitions reach telemetry | `fixed-step.test.ts` `locomotion_transition` records | PASS |

## waypoint-navigation-and-portals

| Delta scenario | Named consumer | Result |
| --- | --- | --- |
| Path assignment records hop length | `Kinematics.test.ts` hop metres; `WorldEffectReducer` via `applyWorldEffects` | PASS |
| Golden harness reads hop metres | `portal-truncate.test.ts` hop probe + digest loop | PASS |
| Mid-hop portal crossing updates space | `Kinematics.test.ts` `space_beta`; `simulation.test.ts` `teleportEntityIds` | PASS |
| Truncation before crossing keeps near space | `simulation.test.ts` door bar at lane | PASS |
| Near side only when door bars | `simulation.test.ts` `wp_door` arrival, no far space | PASS |
| Door bars with far hop on path | `simulation.test.ts` at-door truncation idle | PASS |
| Successful move dispatch and cognitive phase | `simulation.test.ts` + `WorldEffectReducer.test.ts` deliberating | PASS |
| No-op and failure immutability | `simulation.test.ts` blocked/paused/unknown | PASS |
| Portal update / unknown prop | `simulation.test.ts` `unknown_prop` | PASS |
| Active path truncation precedes movement | Coordinator `truncateEntityPaths` before `stepKinematics` (indirect via portal tests) | PASS |
| Unknown entity and paused preserve state | `simulation.test.ts` | PASS |
| Blocked request preserves positions | `simulation.test.ts` barred request | PASS |
| Closing door stops at threshold | Golden `proving-slice-portal-truncate` + simulation | PASS |
| Retarget uses current body anchor | `simulation.test.ts` replan from live body | PASS |

## embodied-spatial-steering

| Delta scenario | Named consumer | Result |
| --- | --- | --- |
| Start-of-step neighbor positions | `Kinematics.test.ts` separation from start-of-step grid | PASS |
| Presence does not run during commit snap | `Kinematics.test.ts` snap-radius arrival exact coords | PASS |
| Personal separation weight and cap | `Kinematics.test.ts` weight 0 / weight 1 caps | PASS |
| Target distance and exact arrivals | `Kinematics.test.ts` lateral cap + arrival events | PASS |
| Space isolation and idle pairs | `Kinematics.test.ts` different spaces / idle | PASS |
| Repeatability and lone movement | `Kinematics.test.ts` deterministic repeat + lone path | PASS |
| Freeze errors and motion settings | Same pause/dt cases as continuous spec | PASS |
| Two walkers in one room | `Kinematics.test.ts` indoor room separation | PASS |
| Packed pair spacing | `Kinematics.test.ts` weight `0` pair | PASS |
| Miller slides around packed body | `Kinematics.test.ts` asymmetric weights | PASS |
| Idle body does not stall arrival | `Kinematics.test.ts` walker past idle occupant | PASS |
| Different spaces do not separate | `Kinematics.test.ts` cross-space pair | PASS |
| Arrival snap ignores separation in snap radius | `Kinematics.test.ts` near-target overlap | PASS |
| Lone walker matches unseparated integration | `Kinematics.test.ts` two-hop lone path | PASS |

Indirect coordinator ordering (truncate-before-kinematics) is exercised through portal truncation golden and `simulation.test.ts` barred-door flows rather than a dedicated phase spy.