# Finding inventory (delivery G5)

Delivery dispositions after tasks **1.1–8.1**. Ledger transitions recorded in `task-9-1-evidence/*.json` at task 9.1.

| Defect | Fixing change | Disposition | Evidence |
| --- | --- | --- | --- |
| S3-07-golden | hx-determinism-harness | **verified** @ delivery | `c84b4d3`–`ec92953`; [matrix](task-9-1-scenario-matrix.md); golden + hash tests |
| S4-04 | hx-determinism-harness | **verified** @ delivery | `d5dee27`; application ESLint block |
| S4-05 | hx-determinism-harness | **verified** @ delivery | `ccfc769`; arch import-shape synthetics |
| S4-07-order | hx-determinism-harness | **verified** @ delivery | `7b08524` shuffled golden; `ccfc769` iteration fixtures |

Reconciliation: `npm run defects -- reconcile --check` at task 9.1 checkpoint.