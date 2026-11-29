# Tasks

Use the default checkout. Each task is one green Conventional Commit touching at most three source/tooling files plus tests and related documentation. **Nine** implementation tasks plus closing evidence exceed eight because golden-first oracle, mode split, transition events, and five ledger defects fan into atomic commits under the three-file cap; the spine remains one kinematics hardening change. At every checkpoint run the named tests, `npm run verify`, `npm run defects -- reconcile --check`, two independent task reviews (read `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md` before dispatch), and pause for owner approval before commit.

## 1. Golden portal oracle

- [x] 1.1 Add a committed golden fixture and expectation digests for proving-slice portal move plus mid-frame portal bar/truncation, run through `runScenario` fixed-step ticks, before kinematics refactors. **Verify:** `npx vitest run tests/golden`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `test(golden): add portal truncation kinematics oracle`

## 2. Kinematics mode context

- [ ] 2.1 Introduce internal step mode context and split `advanceEntityPath` into commit, steer, and presence hooks without changing golden digests on the existing proving-slice baseline. **Verify:** `npx vitest run tests/golden tests/unit/domain/Kinematics.test.ts`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `refactor(domain): split kinematics step modes`

## 3. Phase helper and schema prune

- [ ] 3.1 Extract shared cognitive phase transition helper and remove stale `EntitySimulationState` fields blocked by **S3-10**, with save-codec round-trip tests. **Verify:** `npx vitest run tests/unit/domain`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `refactor(domain): unify cognitive phase transitions`

## 4. Locomotion transition events

- [ ] 4.1 Add `LocomotionTransitionEvent` to `KinematicsStepResult`, emit on arrive/block/interrupt paths, and record coordinator telemetry. **Verify:** `npx vitest run tests/unit/domain/Kinematics.test.ts tests/unit/application/SimulationCoordinator`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `feat(domain): add locomotion transition outcomes`

## 5. Retarget anchor

- [ ] 5.1 Fix `requestWaypointMove` replanning to anchor from live body position / nearest waypoint (**S3-12**) with coordinator and domain tests. **Verify:** `npx vitest run tests/unit/application/SimulationCoordinator`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `fix(application): replan waypoints from live position`

## 6. Truncation dwell

- [ ] 6.1 When truncation clears a blocked portal hop, emit `Blocked` locomotion outcomes from `stepKinematics` and exit silent doorway dwell (**S3-11**); refresh golden portal fixture expectations if spec-backed. **Verify:** `npx vitest run tests/golden tests/unit/domain/Kinematics.test.ts tests/unit/application/SimulationCoordinator`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `fix(domain): emit blocked outcome on portal truncation`

## 7. Zero-speed rejection

- [ ] 7.1 Reject zero-speed moves at dispatch and kinematics guard (**S3-15**) without stalling mid-path. **Verify:** `npx vitest run tests/unit/domain/Kinematics.test.ts tests/unit/application/SimulationCoordinator`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `fix(domain): reject zero-speed waypoint moves`

## 8. Hop metres and portal space

- [ ] 8.1 Add `hopMeters` on path targets, flip `spaceId` at portal commit boundaries, set `teleportEntityIds` when `spaceId` changes, and extend domain tests for mid-hop edges (**S3-17-hop**). **Verify:** `npx vitest run tests/unit/domain/Kinematics.test.ts tests/golden tests/unit/application/SimulationCoordinator`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `feat(domain): add hop metres and portal space flip`

## 9. Closing evidence

- [ ] 9.1 Complete G1–G6 scenario matrix, disposition owned defects (**S3-10**, **S3-11**, **S3-12**, **S3-15**, **S3-17-hop**) in bootstrap finding inventory, obtain six delivery reviews at archive time, and record any unplanned fixes. **Verify:** `openspec validate hx-kinematics --strict`, `npm run verify`, `npm run defects -- reconcile --check`, delivery review manifest, clean scoped diff. **Commit:** `chore(hardening): close kinematics hardening evidence`

## Workflow follow-up

- Present completed artifacts for owner approval before apply.
- After delivery, obtain separate owner archive approval and run the checked archive wrapper.