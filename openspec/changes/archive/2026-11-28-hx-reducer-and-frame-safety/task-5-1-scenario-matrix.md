# Task 5.1 delta scenario trace

The two delta specs contain **22 scenarios** (6 deterministic-simulation-primitives, 16 play-shell). Each row names a test that observes the stated consumer. The focused consumer command passed **72/72 tests in 9 files**. Full `npm run verify` passed after tasks 1.1–4.1. No browser manual frame walk or reference-Mac timing is claimed here.

| Delta scenario | Named test and observable consumer | Result |
| --- | --- | --- |
| Unknown entity rejects without aborting the batch | `WorldEffectReducer.test.ts`: “applies a prefix and rejects unknown ids without aborting the batch” reads applied/rejected arrays and pressure/discovery fields. | PASS |
| Unknown prop rejects with a stable code | `WorldEffectReducer.test.ts`: “rejects an unknown prop after a applied prefix” checks `unknown_prop` and unchanged input world. | PASS |
| Invalid effect shape rejects before mutation | `WorldEffectReducer.test.ts`: “rejects a schema-invalid command and continues the batch” checks `invalid_effect` and one applied pressure delta. | PASS |
| Orbital spend rejects without aborting the batch | `WorldEffectReducer.test.ts`: orbital phase and overspend cases read `rejectedEffects` reason codes and unchanged orbital state after prefixes. | PASS |
| Paused dispatch still reduces explicit effects | `SimulationCoordinator/simulation.test.ts`: “applies set_state_slice while paused with telemetry and frozen kinematics” plus startup paused pressure dispatch. | PASS |
| Paused explicit dispatch does not advance world tick by default | `SimulationCoordinator/simulation.test.ts`: “does not advance world tick on paused dispatch by default”; “advances world tick on paused dispatch when advanceTick is set” covers explicit option. | PASS |
| Lab mode freezes time and enables inspector ergonomics | `PlaySessionControls.test.ts`: “couples lab mode to freeze and de-anchored camera…”; `PlayInput.test.ts`: backtick lab path and `debug_free_cam` frame. | PASS |
| Player pause without lab mode | `PlayInput.test.ts`: F3 pause without lab; `PlaySessionControls.test.ts`: player pause without `getLabMode()`. | PASS |
| Uncaught reducer formatting error does not kill the loop | `PlayInput.test.ts`: “re-arms the animation frame after a tick throws” records error and schedules second rAF. | PASS |
| Authored movement and portal requests | `PlayInput.test.ts`: portal pointer hit and waypoint activation tests observe coordinator dispatch. | PASS |
| Waypoint commands and status vocabulary | `PlayInput.test.ts`: “lists a text command for every waypoint in the active space”. | PASS |
| Paused commands and raycast gating | `PlayInput.test.ts`: “updates a portal… does not raycast… while paused”; `PlaySessionControls.test.ts`: activateWaypoint while paused. | PASS |
| Pause and free-cam controls | `PlayInput.test.ts`: “pauses on F3, toggles lab on backtick, and free-cam keys require lab mode”. | PASS |
| A barred door does not change space | `PlaySessionStage.test.ts`: barred door `blocked` and resident stage unchanged. | PASS |
| A paused click does not move | `PlaySessionControls.test.ts` paused activateWaypoint; coordinator path unchanged. | PASS |
| A distant floor click is not a move | `PlayInput.test.ts`: “does not move a focus entity who has left the drawn stage”. | PASS |
| A nearby floor click selects the waypoint | `PlayInput.test.ts`: floor raycast binding calls `clickFloor` / move status. | PASS |
| A portal click requests a state | `PlayInput.test.ts`: portal pointer-down path updates prop state and status text. | PASS |
| An unknown prop is not a portal change | `PlaySessionControls.test.ts`: unknown_prop status without world mutation. | PASS |
| Pause de-anchors without moving the body | `PlaySessionControls.test.ts` lab free-cam offset with unchanged entity position; `PlayInput.test.ts` lab arrow keys. | PASS |
| Status is text | `PlayInput.test.ts` status on panel children via `data-play-status`. | PASS |
| Request status is recomputed per call | `PlaySessionControls.test.ts`: “refreshes status when a portal succeeds after a blocked move” and focus refresh after blocked. | PASS |

The matrix reports automated consumer results, not measured 60 FPS on the 2019 Intel reference Mac.