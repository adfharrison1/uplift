# Proposal reviews

Three independent proposal audits ran in parallel on the first draft of the artifacts, in Claude Code on `sonnet` (Claude list step 1, first run, no fallback). Each auditor was read-only, had an owned lens and a high-reasoning brief, and did not see another's conclusions. None reported a blocker.

| Slot | Lens | Model | Result |
| --- | --- | --- | --- |
| A1 | Architecture, adversarial, determinism and hardware | `sonnet` | 15 findings (4 major) |
| A2 | Completeness, design alignment and atomicity | `sonnet` | 17 findings (4 major) |
| A3 | Game standards, safety, accessibility and extensibility | `sonnet` | 15 findings (5 major) |

## Verification

The primary agent checked the load-bearing claims against the source before deciding:

- **Typecheck trap (A2-01).** `EpochModulePackInput.characters` uses the parsed output type, and `separationWeight` is `.optional()` with a registry default (`EpochModuleRegistry.ts:301`). A `.default()` mode would be required on every character literal, so it holds.
- **Cross-room crossing vector (A1-02, A3-01).** The yard origin is `[2, 0, 0]` and the chambers origin `[7, 0, 1]`, and the two `12 × 10` floors overlap in world coordinates. `far − near` compares positions in two different rooms, so it holds.
- **Ajar landing (A1-04, A2-04).** With the pivot moved to a leaf edge and the threshold on the leaf centre, the ajar leaf sits `0.6 · sin 0.38 − 0.10 ≈ 0.12` m from the threshold, under the `0.22` m body radius. It holds.
- **Edge sliding (A1-01).** X-then-Z drops both parts whenever both point into an oblique face or a disc, so it holds.
- **Escape metric (A1-03, A3-08).** Unsigned point-to-rectangle distance is `0` everywhere inside a rectangle, so it holds.
- **Unreachable keys (A2-03).** `A` and `D` alone only turn, so pure `±X` steers are unreachable, and one fixed steer cannot cross both ways. It holds.
- **Rejection codes and codec (A1-07).** `WORLD_EFFECT_REJECTION_REASON_CODES` is a closed list in `WorldEffectReducer.ts`, and the entity snapshot schema is a strict object. It holds.
- **`stepFrame` (A1-15, A2-07).** `stepFrame` returns `KinematicsStepResult`, which has no teleport set. It holds.
- **Rotation sense, floor numbers and hash claims.** A1 verified these as correct, and the primary agent re-derived the door geometry in design D8 with the same convention.

## Owner decisions taken while the audits ran

- **O-01:** the larger change is approved: four layers and nine tasks.
- **O-02:** the crossing lands in the room on the far side of the door; the door waypoint is fine, as long as the room transition happens visibly.
- **O-03:** ajar crossing by the portal rule is fine for now; a "player opens door" animation may be asked for later.

## Owner request after the audits

After the audited revision, the owner asked for a third room, a closed loop door, collision props and a second NPC (O-04, O-05). It became design D10, task 4.3 and the rewritten starter-hold delta. One delta audit reviewed that addition; its findings are under "Delta audit" in [finding-inventory.md](finding-inventory.md).

## Revisions

The first draft was revised in the proposal, all four spec deltas, the design and the tasks. Every finding's disposition is in [finding-inventory.md](finding-inventory.md). The main changes:

- **Crossing:** each side's crossing direction now comes from the door prop in that room, within a `60°` cone. The door is drawn in both rooms. Landings have two fallbacks, and a refusal is reported and shown as `landing_blocked`.
- **Door geometry:** pinned in design D8, with no waypoint moves. The yard is crossed with `W` and the chambers with `S`, and each leaf swings away from its threshold, so every landing and approach is clear in every state.
- **Collision:** legality uses signed clearance with an escape rule, a tangent slide when both axis parts are blocked, and fixed sub-steps of at most `1/60` s. Radial and icosahedron parts block as circles.
- **Contract:** the mode is optional on the blueprint, and the registry's mode wins on load. Direct snapshot fields are validated across fields. The steer accepts lengths in `(0, 1]`. The new rejection codes are listed.
- **Session:** a `0.1` s turn grace, a clear-on-rejection rule, launch refusal of a direct character without a stage, and a tested seam from the input frame to the session.
- **Observability:** `directSteps` for footsteps and noticing, and telemetry for crossings and refusals.
- **Task order:** page wiring (4.1) now comes before the operative goes direct (4.2), so no commit leaves the focus body immovable.
