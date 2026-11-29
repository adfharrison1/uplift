# Task 9.1 closing evidence — determinism harness

Status: delivery evidence after tasks **1.1–8.1** commits. Owned defects transitioned to **verified** in the ledger; owner commit approval for task **9.1** still pending.

## Fix, test and reviewer binding

| Owned defect | Fix commits (primary) | Consumer proof |
| --- | --- | --- |
| S3-07-golden | `c84b4d3`, `17bc5d3`, `b4330b5`, `7b08524`, `ec92953` | `hashWorldState.test.ts`, `tests/golden/**`, [scenario matrix](task-9-1-scenario-matrix.md) rows 1–9 |
| S4-04 | `d5dee27` | Application ESLint determinism block; matrix rows 12–13 |
| S4-05 | `ccfc769` | `layer_boundaries.test.ts` import-shape extensions; matrix rows 14–15 |
| S4-07-order | `7b08524`, `ccfc769` | Shuffled golden variant + `findUnsortedEntityIterationViolations` fixtures (helper not full-tree enforced) |

## G1–G6

| Gate | Result and limit |
| --- | --- |
| G1 Consumer trace | Script fixtures → `runScenario` → `SimulationCoordinator.tick` / save-load → `hashWorldState` + RNG digest → golden expectations; slice walk via save codec in harness-contract. |
| G2 Trust boundary | Golden throws before coordinator uses ambient globals; non-finite `tick` rejects without world mutation in covered tests. |
| G3 Performance | Hash O(n) in entities; golden suite bounded frames; arch scan linear in file count. **Unverified:** reference Mac verify under 5s and 60 FPS browser presentation. |
| G4 Failure containment | Throwing-stub and non-finite scripts preserve prior digests where asserted; load rollback tests remain in coordinator suites. |
| G5 Defect reconciliation | Four owned defects **open** → **verified** via checked transitions with `task-9-1-evidence/*.json`; [finding-inventory](finding-inventory.md) updated; `npm run defects -- reconcile --check` at checkpoint. |
| G6 Scenario traceability | [Matrix](task-9-1-scenario-matrix.md) **16/16** scenarios; focused consumer vitest **69/69** in **12 files**. |

## Verification

- `openspec validate hx-determinism-harness --strict` — valid
- `npm run verify` — PASS at delivery checkpoint
- `npm run defects -- reconcile --check` — after transitions

## Process notes

- Tasks **3.1–6.1** landed before per-task two-review gate was fully enforced; delivery records honest limits. Process guardrails **`985d1cb`** added before task **8.1** completion.
- Unplanned commit **`985d1cb`**: OpenSpec apply approval package + commit-msg hook (not in original harness scope).

## Limits

Sorted-entity iteration helper is **fixture-only** (documented in tests/AGENTS); bare `require()` arch detection remains deferred (application ESLint only). Parent defects **S3-07**, **S4-07** may retain sibling open children outside this change scope.