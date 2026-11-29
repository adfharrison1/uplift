# Finding inventory (bootstrap G5)

Bootstrap record until delivery transitions these rows on the active ledger. Dispositions are proposal-time only unless noted.

| Defect | Fixing change | Disposition | Evidence |
| --- | --- | --- | --- |
| S3-07-raw-dt | hx-fixed-step-tick | verified (task 5.1) | `d9fb52c`, `f87014d`, `8b417c1`; [task-5-1-scenario-matrix.md](task-5-1-scenario-matrix.md) |
| S3-09-order | hx-fixed-step-tick | verified (task 5.1) | `d9fb52c`, `f87014d`; [task-5-1-reviews.md](task-5-1-reviews.md) |
| S3-17-step | hx-fixed-step-tick | verified (task 5.1) | `d9fb52c`; `fixed-step.test.ts` rows in matrix |
| S5-04 | hx-fixed-step-tick | verified (task 5.1) | `850d71b`, `f87014d`; `RenderFrameBuilder.test.ts` in matrix |

Reconciliation result: **checked ledger transitions at task 5.1** — `npm run defects -- reconcile --check` after verified transitions; bootstrap rows mirror ledger for migration parity.