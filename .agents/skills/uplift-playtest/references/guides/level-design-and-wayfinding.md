# Level design and wayfinding

**Question:** Why is a doorway or route hard to find from the gameplay camera?

**Two mechanisms:** (1) weak landmarks, value hierarchy or competing detail makes the route indistinct; (2) camera occlusion, framing or geometry hides a route that is otherwise distinct. Distinguish visual route reading from whether movement can cross it.

**Distinguishing observation:** inspect the full reference before crops; name approach angle, destination and the moment the route becomes visible. During [play](../play.md), walk the approach from two angles using real controls and open the resulting captures. A cue that stays hidden until geometry clears supports occlusion; a fully visible cue lost among similarly valued surfaces supports hierarchy. Still images leave discovery timing unassessed.

**Cheap experiment:** observe the two approaches with source unchanged. If the owner asks to try a fix, use [prototype](../prototype.md) for one landmark/value adjustment while keeping pose, camera and route geometry fixed, then challenge at the other angle. Do not silently adjust both framing and contrast. Door collision is a separate check: through the reachable player controls, open/ajar should cross and closed/barred should block; reload afterwards. Do not claim an unreached state was tested.

**Falsifiable example (illustrative):** “A brighter lintel will expose the route” predicts the same visible doorway becomes distinguishable in matched captures and remains so at the second angle. If a near wall still fully occludes it, or the owner cannot locate it after the change, reject or narrow that explanation. Do not infer navigation quality or owner endorsement from lightness numbers alone.
