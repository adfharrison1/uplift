# G6 scenario trace (bootstrap)

Maps delta scenarios to intended consumers for task 9.1 matrix authoring.

| # | Capability | Scenario (short) | Consumer |
| --- | --- | --- | --- |
| 1 | continuous-kinematics | Mode order within one entity step | `KinematicsAndReducer.test.ts`, golden baseline |
| 2 | continuous-kinematics | Pause and invalid dt unchanged | `KinematicsAndReducer.test.ts` |
| 3 | continuous-kinematics | Arrived locomotion outcome | `Kinematics.test.ts` + coordinator telemetry |
| 4 | continuous-kinematics | Blocked after truncation | Task 6 domain tests |
| 5 | continuous-kinematics | Interrupted on replan | `SimulationCoordinator/simulation.test.ts` |
| 5b | continuous-kinematics | Locomotion telemetry consumer | Coordinator telemetry port in simulation tests |
| 5c | continuous-kinematics | dt-split mid-hop portal | Golden portal fixture + fixed-step substeps |
| 6 | continuous-kinematics | Deliberating → moving helper | `Kinematics.test.ts` |
| 7 | continuous-kinematics | Fast-eval waterfall | `FAST_EVAL_PACING_CONFIG` tests |
| 8 | continuous-kinematics | Zero-speed rejected | Task 7 tests |
| 9 | continuous-kinematics | Stale fields removed | Save codec round-trip |
| 10 | waypoint-navigation | Hop metres on assign | Reducer + domain tests |
| 11 | waypoint-navigation | Portal mid-hop space flip | Task 8 + golden portal |
| 12 | waypoint-navigation | Truncation keeps near space | `SimulationCoordinator.test.ts` |
| 13 | waypoint-navigation | Door bars on path | Golden portal fixture |
| 14 | waypoint-navigation | Retarget live anchor | Task 5 tests |
| 15 | waypoint-navigation | Blocked request immutable | Existing coordinator tests |
| 16 | waypoint-navigation | Truncate before kinematics | `stepFrame` ordering test |
| 17 | embodied-spatial-steering | Presence start-of-step | `Kinematics.test.ts` |
| 18 | embodied-spatial-steering | No presence on commit snap | Domain separation tests |
| 19 | embodied-spatial-steering | Steer-branch offset cap | Existing separation scenarios |