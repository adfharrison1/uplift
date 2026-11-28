# Task 2.1 independent reviews

Two Grok reviewers (correctness/logic/edges and architecture/spec/coverage). Controller adjudicated findings; fixes applied before owner approval.

## Correctness — `7cc90574-d6f4-4b9c-9614-cba3765219fc`

| ID | Disposition |
| --- | --- |
| T2.1-01 | **Fixed.** Removed `!frozen` from `advanceTick` gating so explicit `advanceTick: true` increments `worldTick` while paused; docs and tests aligned with design §2. |
| T2.1-02 | **Fixed.** Added paused `set_state_slice` test with telemetry, pose, phase, and elapsed-time assertions; startup test queries telemetry after paused pressure dispatch. |
| HXSLICE-TELEM-DISPATCH-01 | **Deferred.** Rejected outcomes still omitted from telemetry payload; unchanged publication order. |

## Architecture — `e7eae0ad-1dec-41db-9cc1-2cefe319e997`

| ID | Disposition |
| --- | --- |
| T21-DESIGN-TICK | **Fixed.** Same as T2.1-01. |
| T21-G6-SLICE | **Fixed.** `simulation.test.ts` paused slice scenario. |
| T21-G6-TELEM | **Fixed.** Telemetry assertions in startup and slice tests (`toMatchObject({ worldTick })`). |
| T21-G6-COGNITIVE | **Fixed.** `phaseRemainingSeconds` asserted across paused `stepFrame` in slice test. |
| T21-TELEM-ORDER | **Deferred.** Parked for evidence task 5.1; inventory wording corrected at 5.1. |

**G1–G6 (task scope):** G1 freeze dispatch traced reducer → state → telemetry in unit tests. G2 unchanged. G3 O(n) batch only. G4 player verbs still `paused`; batch continues on reject from task 1.1. G5 bootstrap inventory unchanged this task. G6 paused slice, default tick hold, explicit `advanceTick`, telemetry named tests.

Verify: `npx vitest run tests/unit/application/SimulationCoordinator` — 38 passed. `npm run verify` — PASS (format, lint, typecheck, arch/unit). `npm run defects -- reconcile --check` — ok.