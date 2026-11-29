# Tasks

Use the default checkout. Each task is one green Conventional Commit touching at most three source/tooling files plus tests and related documentation. **Nine** implementation tasks plus one closing task exceed eight only because proposal audits split adversarial golden, load continuity, lint, and architecture work into atomic commits; the spine remains one harness. At every checkpoint run the named tests, `npm run verify`, `npm run defects -- reconcile --check`, two independent task reviews (read `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md` before dispatch), and pause for owner approval before commit.

## 1. World state hash

- [x] 1.1 Add domain `hashWorldState` with sorted keys, float quantisation, slice snapshot inclusion, and explicit exclusion of non-persisted and render-only fields. Add domain unit tests for insertion-order independence, quantisation stability, and render-only non-influence. Update domain README/AGENTS. **Verify:** `npx vitest run tests/unit/domain`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `feat(domain): add canonical world state hash`

## 2. Headless runner

- [x] 2.1 Add `src/application/headless/runScenario` (versioned script fixture, seed, pacing) driving `SimulationCoordinator.tick` with in-memory save repo, deterministic clock, and checkpoint digests (world hash plus RNG envelope fields). Export types from application index. Add unit tests for scripted ticks. Update application README/AGENTS. **Verify:** `npx vitest run tests/unit/application`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `feat(application): add headless scenario runner`

## 3. Golden baseline

- [x] 3.1 Add `tests/golden/` committed fixtures and expectation digests for a short proving-slice script on fixed-step ticks; ensure `vitest` includes `tests/golden` so `npm run verify` runs the baseline golden suite. **Verify:** `npx vitest run tests/golden`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `test(golden): add baseline fixed-step golden run`

## 4. Golden adversarial variants

- [x] 4.1 Extend golden suite with shuffled insertion order, throwing `Math.random`/`Date` stubs, multi-frame catch-up digest equivalence, and non-finite `tick` cases (`NaN`, `±Infinity`). **Verify:** `npx vitest run tests/golden`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `test(golden): add determinism adversarial variants`

## 5. Save load and accumulator

- [x] 5.1 Reset `fixedStepAccumulatorSeconds` on `loadFromSlot`; add golden save/load continuation with RNG-inclusive checkpoint digests, including a script that dispatches past reload with an RNG-consuming effect, and coordinator unit coverage. **Verify:** `npx vitest run tests/golden tests/unit/application/SimulationCoordinator`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `fix(application): reset fixed-step accumulator on load`

## 6. Slice round trip and phase order

- [ ] 6.1 Add harness test walking registered slices through JSON via save codec consumers. Export `SIMULATION_TICK_PHASES` and assert tick phase order once per frame including cognitive pulse after substeps. **Verify:** `npx vitest run tests/golden tests/unit/application/SimulationCoordinator`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `test(harness): add slice round trip and tick phase order`

## 7. ESLint determinism block

- [ ] 7.1 Extend ESLint `no-restricted-syntax` to `src/application/` (time/random, `node:`, `require`, non-literal `import()`), mirroring bracket/indirect `Math.random` bans where feasible. Fix violations within scope in the same commit only if the three-file cap allows; otherwise split fixes into task 8.1. **Verify:** `npm run lint`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `chore(lint): extend application determinism rules`

## 8. Architecture blind spots

- [ ] 8.1 Extend architecture suite with import-shape and sorted-iteration blind-spot fixtures (**S4-05**, **S4-07-order**), including content/scene rule samples where applicable. Complete any remaining application lint violations from 7.1. Update tests README/AGENTS. **Verify:** `npm run test:arch`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `chore(quality): close determinism arch blind spots`

## 9. Closing evidence

- [ ] 9.1 Complete G1–G6 scenario matrix, disposition owned defects (**S3-07-golden**, **S4-04**, **S4-05**, **S4-07-order**) in bootstrap finding inventory, obtain six delivery reviews at archive time, and record any unplanned fixes. **Verify:** `openspec validate hx-determinism-harness --strict`, `npm run verify`, `npm run defects -- reconcile --check`, delivery review manifest, clean scoped diff. **Commit:** `chore(hardening): close determinism harness evidence`

## Workflow follow-up

- Present completed artifacts for owner approval before apply.
- After delivery, obtain separate owner archive approval and run the checked archive wrapper.