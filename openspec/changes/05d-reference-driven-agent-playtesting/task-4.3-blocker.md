# Task 4.3 — prerequisite observation gaps

**Status:** implementation paused before source edits; owner decision pending. Task 4.3 remains unchecked. These are design/contract sufficiency findings for the planned probe, not claims that the currently shipped AABB observation or locomotion is incorrect. No runtime, tooling, tests, dependency or capability guidance changed.

## T43-P-01 — actual geometry cannot be recovered from a world AABB

D12 requires comparing mesh points with each rectangle in its own local frame and measuring the farthest actual XZ vertex from a circle's centre. The shipped `PropPartRecord.drawnExtent` contains only world XZ minima/maxima. `VertexBounds.addMesh` scans the transformed vertices, but `ground` retains only those independent extrema. The AABB's corners can lie in empty space.

Concrete reproduction, computed with Node arithmetic against the shipped 0.03 m footprint-slop convention:

| Shape | Actual geometry | What comparing AABB corners invents |
| --- | --- | --- |
| Rectangle at 45° | Local half-extents 1 m and 0.5 m; correct footprint 1.03 m and 0.53 m | World AABB half-extents about 1.06066 m each. Rotating its corners back gives 1.5 m on both axes. Adding drawing slop invents undersize excesses of 0.5 m and 1 m. |
| Unit-radius radial mesh with cardinal extrema | Actual maximum vertex distance 1 m; correct footprint radius 1.03 m | AABB corner radius √2 m; adding slop invents approximately 0.4142 m excess. |

A yawed-world-AABB test can pass while the proposed containment test remains wrong. Accessing live meshes, reconstructing content through renderer internals or treating every yawed/radial comparison as unverified would not deliver the specified contract-only probe. Merely changing the label of the AABB corners cannot restore discarded information.

## T43-P-02 — visible camera yaw is not input control yaw

The current summary exposes drawn camera position/target. These recover the smoothed view yaw. `RenderFrameBuilder` separately returns the active volume's unsmoothed `controlYawDegrees`; `browserMain` retains it for the next input frame, and `playInput` uses that control yaw for movement. During blends the two yaw values differ. D12 cannot promise exact camera-relative direction selection using only the current summary camera fields.

The matrix currently provides only `movement_key: w`, sufficient for smoke. Probe direction selection needs the remaining bindings explicitly mapped or read from the maintained input table. This is not permission to hardcode an assumed key layout. Movement input latches its yaw; release keys between feedback corrections.

Missing dedicated slop/speed/substep fields are **not** additional blockers: slop and maximum substep have exported source constants, body radius is already observed, and speed can be measured from unobstructed position/simulation-time deltas. Retain source-binding checks or measurement evidence rather than inventing new runtime fields unnecessarily.

## Concrete proposed correction — awaiting owner approval

Insert one prerequisite task immediately before 4.3, keeping existing task IDs and the probe's intended outcomes:

- Extend the existing read-only development observation contract. Preserve `drawnExtent` for its current users. Add constant-sized per-part measurements calculated directly from actual transformed vertices: signed X/Z minima/maxima in the corresponding placed footprint's frame, plus maximum XZ vertex distance from that footprint centre. These are descriptive readings; the probe applies slop, tolerance and verdicts. Preserve null withholding, resident identity and `drawnTick`/`drawnSeconds` freshness rules. Do not expose meshes or setters.
- Expose the actual control yaw used by input rather than inferring it from smoothed camera placement. Document its drawn/input-frame relationship and null/unavailable behavior.
- Bind probe directional keys to the real input table or an explicit source-validated matrix mapping. Do not mistake the existing single smoke key for a four-direction mapping.
- Add consumer regressions using genuinely rotated box vertices and actual radial vertices: the two clean examples above must remain clean, while genuine undersize is detected. Cover freshness/nulls, copied/frozen read-only output, control/view-yaw disagreement during a camera transition, and actual binding agreement. Preserve production exclusion and observation nonmutation.
- Update D2/D12, relevant contract/probe spec scenarios, task order/count/scope and paired interfaces/test guidance coherently. Keep probe algorithms in 4.3; do not merge runtime correction and probe delivery into one oversized task.

The exact field names and key-binding representation would be chosen in that planning revision. A copied world-XZ convex hull is another sound geometry representation but has a larger payload; constant-sized projections/radius are the smaller correction for these rectangle/circle comparisons. Measure query cost and keep work off the frame loop.

## Independent review and disposition

The primary read the canonical model policy before dispatch. Both slots first attempted `GPT-5.6-Sol` with high reasoning; the harness rejected the unavailable model. Each then launched a fresh isolated `fork_turns: none` reviewer with model/reasoning omitted to inherit the parent. No more precise inherited identity is claimed. Neither reviewer saw the other's conclusions.

**Geometry correctness — `/root/task43_geometry_fallback`.** Read-only brief: independently test whether D12 can use the actual contract, check rectangle/circle counterexamples against slop, propose the smallest truthful correction and identify scope outside the two scripts/package. Result: major design blocker confirmed; pause for plan revision. The reviewer independently reproduced both examples, traced loss of vertices through `VertexBounds`, and recommended footprint-frame extrema plus maximum actual radius while retaining the existing AABB. Contract/types/tests/interfaces guidance and D2/D12/spec updates exceed the task's current three-file implementation scope.

**Architecture/spec/feasibility — `/root/task43_contract_fallback`.** Read-only brief: independently assess contract sufficiency, real-control restrictions, geometry representation, movement calibration/bindings and smallest approved task split; distinguish true blockers from measurable/source-derived quantities. Result: geometry blocker confirmed, plus narrower control-yaw gap. Reviewer traced actual control yaw through RenderFrameBuilder → browserMain → playInput; recommended a prerequisite correction task. It explicitly rejected treating source slop/substep and measurable speed as independent blockers.

**Primary adjudication:** accepted T43-P-01 and T43-P-02 after checking source and reproducing arithmetic. Proposed fixes remain owner-pending. No runtime access bypass, fake geometry finding, library entry or taste decision was created. No browser or performance result is claimed; no implementation tests exist yet. Existing verification can establish repository health, not completion of this paused task.

## Integrity and next action

This record is linked from the change's canonical finding inventory. It adds evidence without cutting or moving existing owner wording or revising approved scope. Design status index, Where-facts-live, roadmap, disposition, exploration snapshots, root/scoped guides and existing tasks remain unchanged because no capability shipped or plan amendment was approved. Existing historical review evidence remains intact. No defect-ledger mutation is appropriate for these pre-implementation planning gaps.

The apply skill requires surfacing a design issue and pausing when work needs scope beyond the task. Owner approval is needed to revise the plan, then the prerequisite task can follow the ordinary implement/verify/two-review/approval/commit cycle before returning to 4.3.
