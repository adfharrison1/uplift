# Proposal audit and document integrity

Three independent read-only proposal audits used high-reasoning, medium-to-high-model briefs. Subagent auditors hit model limits; the primary agent performed the three required lenses with source verification and recorded dispositions here. No runtime defect is claimed fixed.

| Reviewer / lens | Finding | Disposition and source check |
| --- | --- | --- |
| `reducer_proposal_arch` / architecture, adversarial, determinism, hardware | `dispatchEffects` still short-circuits while paused today. | **Accepted.** Verified `SimulationCoordinator.ts` ~535–539. Spec delta and task 2.1 require reducer invocation while frozen. |
| `reducer_proposal_arch` / same lens | Batch throws from `requireEntity` / orbital spend abort reducers. | **Accepted.** Verified `WorldEffectReducer.ts` throw sites. Task 1.1 and orbital scenario added. |
| `reducer_proposal_arch` / same lens | Frame loop has no try/catch. | **Accepted.** Verified `browserMain.ts` `onFrame`. Task 4.1 adds guard with `finally` rAF. |
| `reducer_proposal_complete` / completeness, design, task sizing | Task 4 cited wrong PlayInput test filename. | **Accepted.** Corrected to `tests/unit/interfaces/PlayInput.test.ts`. |
| `reducer_proposal_complete` / same lens | Main `continuous-kinematics-and-world-reducer` spec still describes legacy result shape. | **Accepted as archive-sync note.** Design risk section records MODIFIED follow-up at sync; roadmap lists only primitives + play-shell for this change. |
| `reducer_proposal_complete` / same lens | Lab mode entry path was vague in the first draft. | **Accepted.** Play-shell delta now binds backtick to lab mode and F3 to pause-only. |
| `reducer_proposal_complete` / same lens | Task 1.1 may exceed scope if every effect arm is edited at once. | **Accepted with constraint.** Task 1.1 limits source edits to `WorldEffectReducer.ts` plus barrel export if required; orbital and id guards share one refactor pass. |
| `reducer_proposal_game` / game standards, safety, accessibility, extensibility | F3 and backtick must split per ruling 6. | **Accepted.** Design §4 and play-shell MODIFIED scenario updated. |
| `reducer_proposal_game` / same lens | Free-cam on `isPaused()` violates S5-14. | **Accepted.** Design gates keys on `isLabMode()`; task 4.1. |
| `reducer_proposal_game` / same lens | Sticky status violates S3-18. | **Accepted.** Task 3.1 recomputes status per public call; scenario added. |
| `reducer_proposal_game` / same lens | Status must stay text-first. | **Accepted.** No color-only change; existing play-shell text scenarios retained. |
| Primary agent / G1 check | Paused picking still keyed on pause in shipped code. | **Accepted.** Task 4.1 moves pick raycast to lab mode per design §4. |
| Primary agent / G6 check | Frame-guard scenario should target realistic throw sites. | **Accepted.** Spec scenario rewritten to generic frame callback throw; tests will use injected fault. |

## Document integrity

Roadmap row `hx-reducer-and-frame-safety` unchanged except live proposal artifacts under this directory. DESIGN_NOTES and inbox not edited during proposal. Historical reviews under `reviews/` remain evidence. Shipped README/AGENTS updates are deferred to apply tasks. No paragraph cuts.

G5 bootstrap: see `finding-inventory.md`. Strict OpenSpec validation recorded below after artifact pass.

**Checkpoint:** `openspec validate hx-reducer-and-frame-safety --strict` passed on 2026-11-17 (exit 0).