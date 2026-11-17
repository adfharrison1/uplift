# Finding inventory (bootstrap G5)

Bootstrap record until checked ledger commands own reconciliation. Status reflects delivery freeze for task 5.1.

| Defect | Fixing change | Disposition | Evidence |
| --- | --- | --- | --- |
| S3-04 | hx-reducer-and-frame-safety | verified (ledger) | `8904645`, task-5-1-scenario-matrix.md rows 1–4, task-5-1-reviews.md |
| S3-05 | hx-reducer-and-frame-safety | verified (ledger) | `2b180f8`, PlayInput frame-loop test, task-5-1-reviews.md |
| S3-06 | hx-reducer-and-frame-safety | verified (ledger) | `c41eed8`, coordinator paused dispatch tests, matrix rows 5–6 |
| S3-18 | hx-reducer-and-frame-safety | verified (ledger) | `53c0210`, PlaySessionControls sticky/focus tests, matrix row 22 |
| S5-14 | hx-reducer-and-frame-safety | verified (ledger) | `2b180f8`, PlayInput lab free-cam test, matrix row 13 |
| HXSLICE-TELEM-DISPATCH-01 | hx-reducer-and-frame-safety | deferred | Parked on ledger; telemetry still omits rejected outcomes and publish precedes record |

Reconciliation result: **bootstrap inventory checked** — paired with `npm run defects -- reconcile --check` after verified transitions.