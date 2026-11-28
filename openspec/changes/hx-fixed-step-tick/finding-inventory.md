# Finding inventory (bootstrap G5)

Bootstrap record until delivery transitions these rows on the active ledger. Dispositions are proposal-time only unless noted.

| Defect | Fixing change | Disposition | Evidence |
| --- | --- | --- | --- |
| S3-07-raw-dt | hx-fixed-step-tick | open (planned) | proposal/design/play-shell delta; task 1.1 + 4.1 |
| S3-09-order | hx-fixed-step-tick | open (planned) | design §2 phase order; task 1.1 + 2.1 |
| S3-17-step | hx-fixed-step-tick | open (planned) | play-shell scenarios equivalent splits + catch-up cap; task 1.1 |
| S5-04 | hx-fixed-step-tick | open (planned) | render interpolation ADDED requirements; task 3.1 |

Reconciliation result: **bootstrap inventory checked** — `npm run defects -- reconcile --check` at proposal freeze (read-only).