# Tasks

Use the default checkout. Each task is one green Conventional Commit touching at most three source/tooling files plus tests and related documentation. Seven implementation tasks plus one closing review task stay within the roadmap cap; work spans domain, application, and interfaces because frame safety must reach the real browser loop. At every checkpoint run the named tests, `npm run verify`, `npm run defects -- reconcile --check`, two independent high-reasoning task reviews, and pause for owner approval before commit.

## 1. Reducer outcomes

- [ ] 1.1 Extend `WorldEffectReducerResult` with rejected outcomes and stable reason codes; refactor `applyWorldEffects` to continue after rejections. Map unknown entity/prop and schema failures to reason codes without aborting the batch. Add domain unit tests for mixed apply/reject batches and input immutability; update domain README/AGENTS. **Verify:** `npx vitest run tests/unit/domain/WorldEffectReducer.test.ts`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `feat(domain): return per-effect reducer outcomes`

## 2. Dispatch while frozen

- [ ] 2.1 Change `SimulationCoordinator.dispatchEffects` to always invoke the reducer, respect `advanceTick` while frozen, and return rejected commands. Add coordinator tests for paused slice dispatch, tick non-advancement, and telemetry on applied batches; update application README/AGENTS. **Verify:** `npx vitest run tests/unit/application/SimulationCoordinator`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `fix(application): dispatch effects while paused`

## 3. Session lab mode and status

- [ ] 3.1 Add `labMode` APIs on `PlaySession`, recompute status on each public request, and decouple pause from camera de-anchor. Test sticky-status regression, lab freeze coupling, and missing-stage recovery; update application shell docs. **Verify:** `npx vitest run tests/unit/application/PlaySession.test.ts`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `feat(application): split lab mode and refresh status`

## 4. Play input and frame guard

- [ ] 4.1 Gate free-cam on lab mode, map F3 to pause-only and backtick to lab mode in `playInput.ts`, and wrap `browserMain` `onFrame` with recoverable error handling plus guaranteed rAF re-arm. Add composition/input unit tests and a frame-guard test hook; update interfaces README/AGENTS. **Verify:** `npx vitest run tests/unit/interfaces/PlayInput.test.ts tests/unit/application/PlaySession.test.ts`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `fix(interfaces): recover frame loop and gate free-cam`

## 5. Proposal evidence and defects

- [ ] 5.1 Complete G1–G6 scenario matrix, disposition owned defects (**S3-04**, **S3-05**, **S3-06**, **S3-18**, **S5-14**) in bootstrap finding inventory, obtain six delivery reviews at archive time, and record any unplanned fixes. **Verify:** `openspec validate hx-reducer-and-frame-safety --strict`, `npm run verify`, `npm run defects -- reconcile --check`, delivery review manifest, clean scoped diff. **Commit:** `chore(hardening): close reducer frame safety evidence`

## Workflow follow-up

- Present completed artifacts for owner approval before apply.
- After delivery, obtain separate owner archive approval and run the checked archive wrapper.