# Delivery reviews

Six reviewers completed independent first-pass judgments on task 5.1. The owner authorized available models after the repository-pinned `GPT-5.6-Sol` was rejected by the collaboration harness. Follow-ups below checked fixes with the originating reviewers; they did not replace the six first-pass reviews.

## Adversarial

**Reviewer/model:** delivery adversarial, `gpt-6.2-astra`
**Brief:** G2/G4 malformed and boundary inputs, races, and failure containment; inspect the owned context-menu defect.
**Initial result:** Found two hangs: repeated-subtraction angle normalization for large finite yaw, and direct sub-stepping when finite `dtSeconds` is so large that subtracting `1/60` no longer changes the remainder. Independently checked `IN05D-CTXMENU-01`; context-menu release preserves browser default behavior, clears held/pending keys, and unbinds listeners; 27 `InputState.test.ts` tests passed.
**Disposition/follow-up:** Replaced normalization with bounded trig reduction before turn subtraction, preserving signed `±π`; added large-heading left/right and waypoint reversal regressions. Added a one-second integration budget and a `RangeError` before direct sub-stepping, with steer and lockout-only tests. Follow-up confirmed both hang findings closed and reran `DirectLocomotion.test.ts` plus `Kinematics.test.ts`: 40/40 passed. Context-menu defect review passed.

## Architecture and adherence

**Reviewer/model:** delivery architecture, `gpt-6-luna`
**Brief:** layer boundaries, spec behavior, types, guide integrity and G2/G4.
**Initial result:** Found a stale play-shell summary saying direct locomotion was planned and the one-second direct-step limit missing from public API/domain guidance. No layer-boundary or type-safety finding; confirmed the scenario matrix distinguishes headless and manual evidence.
**Disposition/follow-up:** Updated `DESIGN_NOTES.md`, domain README/AGENTS and `stepKinematics` JSDoc. Follow-up confirmed these findings closed.

## Performance

**Reviewer/model:** delivery performance, `gpt-6-luna`
**Brief:** bounded direct-step work, per-frame cost, target hardware and measurement claims.
**Initial result:** The one-second cap bounds integration to 60 substeps per call; cost still scales with active direct bodies and blockers. No target-machine measurement supports a 60 FPS claim. Flagged trig normalization on ordinary headings as avoidable hot-path work.
**Disposition/follow-up:** Added the already-normalized fast path; only out-of-range headings need trig reduction. Follow-up closed the finding with no target-performance claim added.

## Testing

**Reviewer/model:** delivery testing, `gpt-6-luna`
**Brief:** compare every scenario in all four delta specs to named test/manual evidence; verify G6 limits.
**Initial result:** Matched all 132 then-current scenarios; found the new one-second budget had no spec scenario/matrix row. Confirmed browser evidence does not claim movement/crossing.
**Disposition/follow-up:** Added the over-budget scenario and a matrix row mapping steer/lockout regressions. Follow-up matched all 133 scenarios; no gaps remain in the matrix.

## Logic and simulation integrity

**Reviewer/model:** delivery logic, `gpt-6-luna`
**Brief:** math, state invariants, reducer purity and end-to-end consumers (G1).
**Initial result:** Found the guard also applies when a direct body has portal lockout without steer, but the scenario covered only steer. Large-heading direction and waypoint `±π` behavior were otherwise sound. Reran four focused suites: 96 tests passed.
**Disposition/follow-up:** Expanded spec and test to cover lockout-only rejection; documented the conditional limit in the public contract. Follow-up confirmed the scenario and guard agree; no remaining logic/consumer finding.

## Design coherence

**Reviewer/model:** delivery design, `gpt-6-luna`
**Brief:** O-02/O-03/O-07 decisions, shipped status, design notes, roadmap order and future integration.
**Initial result:** Found a stale roadmap sentence saying `applyInputFrame` returns a steer and turn, contrary to O-07 and task 4.4. Other reviewed notes preserve the accepted decisions and later arrival/camera work.
**Disposition/follow-up:** Updated the 05d roadmap note to dispatch steer only. Follow-up found no remaining design or roadmap issue.

## Overall disposition

All six required dimensions passed after their findings were resolved. The scenario matrix covers 133 delta-spec scenarios. Browser key input did not move the operative, so browser movement and portal crossing remain unverified; the owner accepted normal-camera doorway readability and reported the movement feel positively. No controlled target-hardware performance measurement was obtained.
