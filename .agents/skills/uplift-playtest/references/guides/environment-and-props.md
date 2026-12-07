# Environment and props

**Question:** Is an awkward approach caused by how a prop reads, or by where it blocks?

**Two mechanisms:** (1) silhouette, value or shadow conceals the visible edge; (2) the blocking footprint disagrees with the drawn part, or the approach hits something else. A pleasing screenshot cannot establish walkable clearance.

**Distinguishing observation:** inspect the full player view, then a separately labelled diagnostic pass. Pair contract footprints with per-part drawn bounds from the same `drawnTick` **and** `drawnSeconds`, in the same resident space/generation. Compare world metres, not CSS rectangles with world extents. Read height too: a blocker whose part begins above the operative's drawn height belongs to the known overhead-blocking gap, not a missing-footprint finding. A conservative circle's spare radius is descriptive, not automatically a defect.

**Cheap experiment:** through [play](../play.md), approach the same part from a clear side using real camera-relative movement. Compare first contact with body radius plus one movement sub-step; approach speed below one tenth of walking speed marks contact. If another body, floor edge or different part limits movement first, mark obstructed and try a clear approach. For a visual explanation, propose a one-variable contrast experiment through [prototype](../prototype.md); do not edit during study/play. The automated probe is planned and unavailable. Until delivered, report manual observations honestly rather than claiming a completed probe table.

**Falsifiable example (illustrative, not a measured result):** “This crate clips because its footprint is too small” predicts its drawn extent plus movement slop exceeds the footprint by more than `0.01 m` on the clipping side, with no earlier obstruction. Matching extents or an overhead-only part refutes that diagnosis. Retain prop/part/side and expected versus observed clearance before filing a verified mismatch through checked defect commands.
