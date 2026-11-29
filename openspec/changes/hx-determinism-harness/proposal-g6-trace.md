# Proposal G6 trace (bootstrap)

Maps ADDED delta scenarios to planned tasks and test consumers before apply. Refreshed at task 9.1 into a full scenario matrix.

| Scenario (delta) | Task | Planned consumer |
| --- | --- | --- |
| Insertion order independence | 1.1 | `hashWorldState` unit test |
| Render-only fields excluded | 1.1 | unit test with unchanged world vs render-only tick snapshots |
| Float quantisation stable | 1.1 | unit test |
| Scripted ticks match golden | 3.1 | `tests/golden/` baseline |
| Shuffled construction | 4.1 | golden variant |
| Throwing Math.random/Date | 4.1 | golden variant |
| Non-finite frame delta | 4.1 | golden + coordinator unit |
| Multi-frame catch-up drains | 4.1 | golden script |
| Save load continues digest trail | 5.1 | golden save/load + RNG digest; post-reload dispatch |
| Phase list matches implementation | 5.1 | phase constant + integration test |
| Cognitive pulse follows substeps | 5.1 | same |
| Application Math.random fails lint | 7.1 | `npm run lint` |
| Application node/require/import() fails lint | 7.1 | `npm run lint` |
| Arch synthetic blind spots fail | 8.1 | `layer_boundaries` fixtures + sorted-iteration (**S4-07-order**) |
| Production tree clean | 8.1 | full `npm run test:arch` |
| Registered slices JSON round trip | 6.1 | `harness-contract.test.ts` slice walk |