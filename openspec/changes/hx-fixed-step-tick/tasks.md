# Tasks

Use the default checkout. Each task is one green Conventional Commit touching at most three source/tooling files plus tests and related documentation. Seven implementation tasks plus one closing review task target coordinator, session, render, and composition layers. At every checkpoint run the named tests, `npm run verify`, `npm run defects -- reconcile --check`, two independent task reviews (read `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md` before dispatch), and pause for owner approval before commit.

## 1. Coordinator tick and fixed step

- [x] 1.1 Add `FIXED_SIMULATION_STEP_SECONDS`, accumulator, `MAX_CATCHUP_STEPS`, and `tick(frameDtSeconds)` with the named phase order (truncate → kinematic substeps → single cognitive pulse). Preserve pause and pacing-config behavior; add coordinator tests for catch-up cap, equivalent splits, and pause zero-substep. Update application simulation README/AGENTS. **Verify:** `npx vitest run tests/unit/application/SimulationCoordinator.test.ts`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `feat(application): add fixed-step coordinator tick`

## 2. PlaySession wiring

- [x] 2.1 Route `PlaySession.frame` through `coordinator.tick`, remove direct `stepFrame` / `pulseCognitiveScheduler` pairing, and pass tick interpolation output toward render build. Update PlaySession unit tests for phase order observability. Update application shell README/AGENTS. **Verify:** `npx vitest run tests/unit/application/PlaySessionControls.test.ts tests/unit/application/PlaySessionStage.test.ts`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `refactor(application): drive session frame from coordinator tick`

## 3. Render interpolation seam

- [x] 3.1 Extend `RenderFrameBuilder` inputs with alpha, pose snapshots, and teleport markers; lerp stage-local positions and focus yaw when allowed. Add render-builder tests for lerp and teleport snap. Update application rendering README/AGENTS. **Verify:** `npx vitest run tests/unit/application/RenderFrameBuilder.test.ts`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `feat(application): interpolate render poses between ticks`

## 4. Browser composition

- [ ] 4.1 Keep `browserMain` wall-clock dt feeding `session.frame`; add or extend composition/unit coverage that a large hitch triggers capped substeps without breaking the frame guard. Update interfaces README/AGENTS only if behavior wording changes. **Verify:** `npx vitest run tests/unit/interfaces`, `npm run verify`, `npm run defects -- reconcile --check`, two task reviews, clean scoped diff. **Commit:** `fix(interfaces): align campaign loop with fixed-step tick`

## 5. Closing evidence

- [ ] 5.1 Complete G1–G6 scenario matrix, disposition owned defects (**S3-07-raw-dt**, **S3-09-order**, **S3-17-step**, **S5-04**) in bootstrap finding inventory, obtain six delivery reviews at archive time, and record any unplanned fixes. **Verify:** `openspec validate hx-fixed-step-tick --strict`, `npm run verify`, `npm run defects -- reconcile --check`, delivery review manifest, clean scoped diff. **Commit:** `chore(hardening): close fixed-step tick evidence`

## Workflow follow-up

- Present completed artifacts for owner approval before apply.
- After delivery, obtain separate owner archive approval and run the checked archive wrapper.