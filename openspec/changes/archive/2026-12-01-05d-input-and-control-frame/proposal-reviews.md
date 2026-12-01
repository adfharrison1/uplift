# Proposal reviews

Three independent proposal audits ran in parallel on the first draft of the artifacts, in Claude Code on `sonnet` (Claude list step 1, first run, no fallback). Each auditor was read-only, had an owned lens and a high-reasoning brief, and did not see another's conclusions. None reported a blocker.

| Slot | Lens | Model | Result |
| --- | --- | --- | --- |
| A1 | Architecture, adversarial, determinism and hardware | `sonnet` | 15 findings |
| A2 | Completeness, design alignment and atomicity | `sonnet` | 11 findings |
| A3 | Game standards, safety, accessibility and extensibility | `sonnet` | 14 findings |

## Verification

The primary agent checked the load-bearing claims against the source before deciding:

- **Delta not capped.** `computeFrameDeltaSeconds` floors the delta at `0` and does not cap it (`browserMain.ts:322-323`). A1-09 and A2-07 hold; A3-14's claim that it is already clamped does not.
- **Charnel volumes.** `vol_charnel_alcove` authors `offset [-2, 4.8, 5.8]`, pitch `-24` and yaw `-18` (`defaultStageContent.ts:200-208`), and `vol_charnel_main` authors pitch `-32` against an offset implying `≈ -38.99`. A1-05 holds.
- **Test fixtures.** `RenderFrameBuilder.test.ts` authors volumes with yaw `±170` and pitches unrelated to their offsets, so their camera positions change under the new rule.
- **Lab inspector.** It edits `offset`, `pitchDegrees` and `yawDegrees` independently (`StageInspectorDomMirror.ts:388`). A3-07 holds.
- **Sign conventions.** All three auditors independently checked the camera placement and control basis at yaw `0` and `90` and found them consistent.
- **`keyDown` callers.** It has only two, `browserMain.ts` and `PlayInput.test.ts`, which A2 confirmed.
- **`null` render frame.** `PlaySession.frame` returns `renderFrame: null` when no stage is resident (`PlaySession.ts:226-236`). A1-04 holds.

## Revisions

The first draft was revised in the proposal, all three spec deltas, the design and the tasks. Every finding's disposition is in [finding-inventory.md](finding-inventory.md). The main design choices made in response:

- **Latch steps every frame.** Only the reported steer is gated, on `canDraw()`, not paused and not in lab mode. A yaw for a stage that is no longer resident is never latched.
- **Latch persists across a room change while keys stay held.** This is the fixed-camera convention. It is chosen over clearing the latch, which would reverse a held W at a doorway.
- **Modifier chords and composition are left alone.** Meta releases every key. A `keyup` always releases. Focus moving into a text field and `pagehide` release too. The wiring is a testable `bindInputEvents`.
- **Reduced motion cuts yaw, pitch and distance**, not only the zoom.
- **Authored pictures stay the same.** Every authored volume's yaw and pitch are derived from its offset with `Math.atan2`, so no authored picture changes.
- **Free-cam** follows the control basis and caps its delta at `0.25` s.
- **The focus override clears on a room change.**
- **Tasks are reordered inward-out.** Session zoom and override become their own task, 2.2.
