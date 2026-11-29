# Task 5.1 closing evidence — fixed-step tick

Status: delivery evidence after tasks **1.1–4.1** commits (`d9fb52c`, `f87014d`, `850d71b`, `8b417c1`). Checked ledger transitions and owner approval for this closing task pending commit. No archive or push implied.

## Fix, test and reviewer binding

| Owned defect | Fix commits | Consumer proof |
| --- | --- | --- |
| S3-07-raw-dt | `d9fb52c`, `f87014d`, `8b417c1` | `fixed-step.test.ts`, `PlaySessionControls.test.ts`, `BrowserMainFrameLoop.test.ts`; [scenario matrix](task-5-1-scenario-matrix.md) hitch and single-tick rows. |
| S3-09-order | `d9fb52c`, `f87014d` | `fixed-step.test.ts`: cognitive pulse after substeps; `PlaySessionControls.test.ts`: single `tick` per frame with pulse observability. |
| S3-17-step | `d9fb52c` | `fixed-step.test.ts`: equivalent splits and catch-up cap rows. |
| S5-04 | `850d71b`, `f87014d` | `RenderFrameBuilder.test.ts` lerp/teleport; `PlaySessionControls.test.ts` interpolation forwarded into `buildFrame`. |

## G1–G6

| Gate | Result and limit |
| --- | --- |
| G1 Consumer trace | rAF → `browserMain` dt → `PlaySession.frame` → `coordinator.tick` → render `buildFrame` with interpolation. Headless tests observe substeps, poses, and loop re-arm. |
| G2 Trust boundary | Non-finite frame dt rejects via `tick` (`fixed-step.test.ts`). Catch-up cap bounds hostile wall clock. |
| G3 Performance | At most fifteen fixed substeps per frame; two compact pose snapshots per tick. **Unverified:** reference Mac 60 FPS and verify under 5s wall clock. |
| G4 Failure containment | Pause zeros substeps; frame guard and rAF re-arm (`BrowserMainFrameLoop.test.ts`). |
| G5 Defect reconciliation | Four owned defects **open @ 2** → checked **verified** with evidence JSON in `task-5-1-evidence/`; bootstrap [finding-inventory](finding-inventory.md) updated; `npm run defects -- reconcile --check` at checkpoint. |
| G6 Scenario traceability | [Matrix](task-5-1-scenario-matrix.md) **13/13** scenarios; focused consumer vitest → **34/34** in **6 files**. |

## Verification

- `openspec validate hx-fixed-step-tick --strict` — valid.
- `npm run verify:serial` — PASS before 4.1 commit; full `npm run verify` expected at closing.
- `npm run defects -- reconcile --check` — after transitions.

## Unplanned fixes in closing

None beyond task-scoped work. Root `AGENTS.md` word budget trim shipped with task 4.1 commit for `docs_truth`.

## Limits

No manual browser hitch walk recorded; headless `startCampaignFrameLoop` tests are the automated composition proof. Portal-truncation ordering before kinematics is enforced in coordinator implementation and covered indirectly via tick observability, not a dedicated spy test.