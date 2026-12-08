# Task 6.5 evidence: collision probe of the shipped rooms, and reference targets

This report covers task 6.5, `chore(playtest): record collision probe and reference evidence`, run on 8 Dec 2026 at build `bfe4a11`. Probe tables stay in ignored `.playtest/probes/`; this file is frozen once committed.

## Probe

One `npm run playtest:probe` per room; every room has fewer than 12 props, so each run covered the whole room and printed no continuation cursor. Each run left no Vite listener or owned browser session.

| Room | Run | Time | Rows | Findings |
| --- | --- | --- | --- | --- |
| Chambers (launch) | `probe-1124019d…` | 288 s | 105 | 1 (a probe artefact; see below) |
| Glass yard (`--space space_glass_yard`) | `probe-1b25d75c…` | 216 s | 97 | 0 |
| Record hall (`--space space_record_hall`) | `probe-41bc4c7a…` | 304 s | 97 | 0 |

| Pass | Chambers | Yard | Record hall |
| --- | --- | --- | --- |
| Numeric: exact / descriptive circle / overhead | 48 / 1 / 4 | 44 / 1 / 4 | 44 / 1 / 4 |
| Walk: contact clean | 18 | 10 | 17 |
| Walk: obstructed (the jamb's own front part, or a door leaf) | 12 | 4 | 10 |
| Walk: start blocked / unreachable / crossed (unassessed) | 12 / 0 / 2 | 25 / 1 / 0 | 8 / 4 / 1 |
| Door states clean | 6 | 8 | 7 |
| Door states unassessed / reported finding | 1 / 1 | 0 / 0 | 1 / 0 |

- **Numeric:** every rectangle side across all three rooms matches its drawn mesh exactly (spare and undersize both zero); each room's barrel circle is conservative and descriptive.
- **Contacts:** every walk that reached its face measured 0.220 m against the 0.220–0.243 m band.
- **Unassessed walk rows are expected, not missed:** `start_blocked` faces are flush against a perimeter wall or another part (most are doorway-jamb faces against the wall or the doorway's other jamb), so no body can stand at their start; `obstructed` rows meet the jamb's own front part or a door leaf first; the `unreachable` starts (one barrel face in the yard, four jamb faces beside the record hall's yard doorway) lie behind other geometry within the walking budget; `crossed` rows walked through an open door next to the target and were recovered. No prop was left off a page, so no further run applies.
- **Known overhead blocking:** the four doorway-jamb lintels per room start above the operative's drawn height. They are the gap the locomotion footprint roadmap row records ("the grounded footprint projection of overhead parts remains a known gap") and that the design notes describe as height filtering; that gap was already recorded on the roadmap before this task, so these rows are counted against it, not filed as new defects.

### The one reported finding: a probe artefact

The chambers run reported `prop_chambers_door` in the `ajar` state as blocking from the chambers side, and timed out (unassessed) in the `open` state. Two headless reproductions with the starter hold content show the door is crossable: holding steer along the doorway centre line from inside the chambers crosses into the yard in both `open` and `ajar`. The reviewer's repro used the probe's own line (start (6.0, 0.4), heading +z) and crossed at a constant speed with no contact with the leaf, which an existing committed test ("crosses into the yard … when ajar") also covers. So this is a probe-side failure of the door walk, not a content defect. Its cause is not isolated: the walk ends either at the approach-speed contact test or at its 3 s timeout, and in the real browser something (input latency, an early contact trigger, or crossing timing) stopped it before the crossing that happens headlessly. Filed as `RDAP-PROBE-THROUGH-01` (minor, owned by this change, input [defect-rdap-probe-through-01.json](defect-rdap-probe-through-01.json), summary updated after review). No content defect was filed. Fixing the probe needs an owner-approved unplanned task before archive, as for `RDAP-SHUFFLE-01`; it is asked at this task's checkpoint.

The yard and record-hall doors pass all their states; the record hall's one unassessed door row is an accidental crossing during its approach.

## Reference targets

- **Item:** the owner-supplied still `disco-elysium-2-shot-light-shade` (light and atmosphere), opened in full. Its sidecar's reason: close camera, time-of-day window light, cast shadows and a brown, red and grey palette.
- **Analysis (D13):** `playtest:analyse` with a small corner UI icon ignored and two figure rectangles, first without a palette, then against the resident theme palette. Inputs and reports are under the item's `evidence/targets-2026-12-08/`.
  - Lightness median 0.339, p10 0.247, p90 0.509, std 0.113.
  - Dominant colours map to resident roles (shadow tint, mud, wood) within OKLab ΔE 0.011–0.040.
  - Figures read +0.033 and −0.018 ΔL against their surrounds.
- **Snapshot:** the textual findings are in the indexed, noncanonical snapshot [Reference lightness targets](../../../notes/explorations/2026-12-08-reference-lightness-targets/README.md), which compares them with the incumbent yard capture and keeps owner reason, observations, hypotheses and open questions separate. No pixels or reference media are tracked, and the curated metadata gained no `source` or `license` property.

## Checks

| Check | Outcome |
| --- | --- |
| A probe row per part side and door state | present in all three tables |
| `git ls-files -- .playtest` | empty |
| `design/look/captures/` | absent; no captures committed |
| Snapshot indexed and labelled noncanonical | yes; the architecture snapshot-index check passes |
| `npm run defects -- reconcile --check` | ok |
| `npm run verify` | passed: format, lint, typecheck and tests |
