# Task 5.1 closing evidence — reducer and frame safety

Status: delivery evidence after tasks **1.1–4.1** commits. Checked ledger transitions and owner approval for this closing task pending commit. No archive or push implied.

## Fix, test and reviewer binding

| Owned defect | Fix commits | Consumer proof |
| --- | --- | --- |
| S3-04 | `8904645` | `WorldEffectReducer.test.ts` mixed apply/reject; [scenario matrix](task-5-1-scenario-matrix.md) rows 1–4. |
| S3-05 | `2b180f8` | `PlayInput.test.ts` frame loop re-arm; `startCampaignFrameLoop` in `browserMain.ts`. |
| S3-06 | `c41eed8` | `SimulationCoordinator` paused dispatch tests; matrix rows 5–6. |
| S3-18 | `53c0210` | `PlaySessionControls.test.ts` sticky status and focus refresh; matrix row 22. |
| S5-14 | `2b180f8` | `PlayInput.test.ts` lab-gated free-cam; matrix row 13. |
| HXSLICE-TELEM-DISPATCH-01 | — | **Parked** at ledger rev 1; publication-before-telemetry unchanged; revisit when telemetry carries rejected outcomes. |

## G1–G6

| Gate | Result and limit |
| --- | --- |
| G1 Consumer trace | Content/commands → `applyWorldEffects` → `SimulationCoordinator.dispatchEffects` → `PlaySession` status/frame → `createPlayInput` / `browserMain` loop. Headless tests observe world fields, status text, and rAF re-arm. |
| G2 Trust boundary | Effect JSON via `WorldEffectSchema`; rejections expose reason codes only. **Deferred:** non-cloneable prop patches may still throw (G2-BATCH-01). |
| G3 Performance | Batch apply is O(n) in effect count with small outcome arrays. Frame guard adds no success-path allocation in the wrapper. **Unverified:** 60 FPS, large batches, verify wall-clock under 5s on reference Mac. |
| G4 Failure containment | Rejected commands keep batch prefix; player verbs stay `paused` before dispatch; frame catch re-arms rAF. **Deferred:** poisoned frame clock on non-finite `nowMs` (G4-FRAME-01). |
| G5 Defect reconciliation | Five owned defects **open @ 2–3** → checked **verified** with evidence JSON in `task-5-1-evidence/`; bootstrap [finding-inventory](finding-inventory.md) updated; `npm run defects -- reconcile --check` at checkpoint. |
| G6 Scenario traceability | [Matrix](task-5-1-scenario-matrix.md) **22/22** scenarios; `npx vitest run tests/unit/domain/WorldEffectReducer.test.ts tests/unit/application/SimulationCoordinator tests/unit/application/PlaySession tests/unit/interfaces/PlayInput.test.ts` → **72/72** in **9 files**. |

## Verification

- `openspec validate hx-reducer-and-frame-safety --strict` — valid.
- `npm run verify` — PASS (format, lint, typecheck, test).
- `npm run defects -- reconcile --check` — after transitions.

## Unplanned fixes in closing

Interfaces README/AGENTS: lab pointer picking requires **lab mode and pause** (architecture delivery finding DOC-LAB-PICK).

## Limits

No manual browser frame walk recorded for S3-05; headless `startCampaignFrameLoop` test is the automated proof. Reference Mac timing and full-suite duration are not performance claims for this change.