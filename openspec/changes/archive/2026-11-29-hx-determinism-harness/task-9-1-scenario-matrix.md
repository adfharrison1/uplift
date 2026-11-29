# Task 9.1 delta scenario trace

Two delta specs contribute **16 scenarios** (11 in `deterministic-simulation-primitives`, 5 in `clean-architecture-and-quality-gate`). Each row names a consumer test or check that observes the scenario. Focused harness command: `npx vitest run tests/unit/domain/hashWorldState.test.ts tests/golden tests/unit/application/SimulationCoordinator tests/architecture/layer_boundaries.test.ts` → **69/69** in **12 files** (recorded at delivery). Full `npm run verify` passed after tasks 1.1–8.1. No browser manual walk or reference-Mac wall-clock claims.

## deterministic-simulation-primitives

| Delta scenario | Named consumer | Result |
| --- | --- | --- |
| Insertion order independence | `hashWorldState.test.ts` permuted entity/prop maps | PASS |
| Render-only fields excluded | `hashWorldState.test.ts` render snapshot fields unchanged digest | PASS |
| Float quantisation stable | `hashWorldState.test.ts` epsilon below/above thresholds | PASS |
| Scripted ticks match golden | `golden/baseline.test.ts` vs `expectations/proving-slice-baseline.expectation.json` | PASS |
| Shuffled construction | `golden/adversarial.test.ts` reversed registry build | PASS |
| Throwing Math.random/Date | `golden/adversarial.test.ts` global stubs | PASS |
| Non-finite frame delta | `golden/adversarial.test.ts` NaN/±Infinity scripts; coordinator rejects non-finite `tick` | PASS |
| Multi-frame catch-up drains | `golden/adversarial.test.ts` split vs combined tick scripts | PASS |
| Save load continues digest trail | `golden/save-continue.test.ts` RNG-inclusive checkpoint + post-reload dispatch | PASS |
| Phase list matches implementation | `golden/harness-contract.test.ts` `SIMULATION_TICK_PHASES` tuple | PASS |
| Cognitive pulse follows substeps | `golden/harness-contract.test.ts` single `pulseCognitiveScheduler` per `tick` | PASS |

## clean-architecture-and-quality-gate

| Delta scenario | Named consumer | Result |
| --- | --- | --- |
| Application Math.random fails lint | `eslint.config.mjs` application `no-restricted-syntax`; `npm run lint` on `src/application/**` | PASS |
| Application node/require/import() fails lint | same ESLint block + `no-restricted-imports` `node:*` | PASS |
| Synthetic blind-spot fixtures fail arch | `layer_boundaries.test.ts` guarded import-shape and sorted-iteration synthetics | PASS |
| Production tree remains clean | `layer_boundaries.test.ts` full `src/` scan (zero violations) | PASS |
| Registered slices survive JSON round trip | `golden/harness-contract.test.ts` slice registry walk | PASS |