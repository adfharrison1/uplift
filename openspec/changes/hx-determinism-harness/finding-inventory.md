# Finding inventory (bootstrap G5)

Bootstrap record until delivery transitions these rows on the active ledger. Dispositions are proposal-time only unless noted.

| Defect | Fixing change | Disposition | Evidence |
| --- | --- | --- | --- |
| S3-07-golden | hx-determinism-harness | open (planned) | proposal/design; tasks 1.1, 3.1, 4.1 |
| S4-04 | hx-determinism-harness | open (planned) | clean-architecture delta; task 6.1 |
| S4-05 | hx-determinism-harness | open (planned) | design §7; task 6.1 |
| S4-07-order | hx-determinism-harness | open (planned) | arch sorted-iteration fixtures + shuffled golden; tasks 6.1, 4.1 |

Reconciliation result: **bootstrap inventory checked** — `npm run defects -- reconcile --check` at proposal freeze (read-only).

Deferred from **hx-fixed-step-tick** delivery folded into this change where they are harness concerns: non-finite `tick` matrix, multi-frame catch-up hash equivalence, accumulator reset on load. Render teleport-marker breadth and reduce-motion lerp remain out of scope.