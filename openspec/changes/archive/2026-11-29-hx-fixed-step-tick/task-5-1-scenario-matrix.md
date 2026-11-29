# Task 5.1 delta scenario trace

The play-shell delta contains **13 scenarios** (4 MODIFIED requirement groups with 9 scenarios, 2 ADDED requirements with 4 scenarios). Each row names a test that observes the stated consumer. The focused consumer command passed **34/34 tests in 6 files**. Full `npm run verify` passed after tasks 1.1–4.1 commits. No browser manual frame walk or reference-Mac timing is claimed here.

| Delta scenario | Named test and observable consumer | Result |
| --- | --- | --- |
| Frame stepping order and count | `PlaySessionControls.test.ts`: "forwards tick interpolation payload into buildFrame after tick" asserts one `tick` path, `cognitivePulse`, and interpolation into `buildFrame`; session no longer pairs raw `stepFrame` with a separate pulse. | PASS |
| Registered stage rendering | `PlaySessionStage.test.ts`: stage fixture renders registered focus space via `session.frame` / resident stage (existing door and yard cases). | PASS |
| Resident stage replacement and retention | `PlaySessionStage.test.ts`: "keeps the resident stage… unregistered space"; open/barred door cases observe `getResidentStage()?.spaceId`. | PASS |
| Frame-loop exclusions and pixel ratio | `ShellDocument.test.ts`: "caps the renderer pixel ratio at 1…". Watch/audio/storylet exclusions remain design invariants exercised by full shell startup tests in `npm run verify`. | PASS |
| An open door swaps the resident stage | `PlaySessionStage.test.ts`: "swaps to the yard stage after an open door…". | PASS |
| A large frame delta still steps once | `PlaySessionControls.test.ts`: "feeds a large hitch through one tick with capped catch-up substeps"; `BrowserMainFrameLoop.test.ts`: wall-clock hitch through `startCampaignFrameLoop`. | PASS |
| A paused frame still steps once | `PlaySessionControls.test.ts`: "calls tick once on a paused frame without kinematic substeps or dispatching". | PASS |
| An unpaused registered space is drawn | `PlaySessionStage.test.ts` and `RenderFrameBuilder.test.ts` build/apply paths after `session.frame` (existing stage render cases). | PASS |
| A high device pixel ratio is capped | `ShellDocument.test.ts` caps `devicePixelRatio` at 1 on renderer creation. | PASS |
| Equivalent dt splits converge | `SimulationCoordinator/fixed-step.test.ts`: "matches elapsed simulation time for equivalent dt splits". | PASS |
| Catch-up cap rejects unbounded work | `SimulationCoordinator/fixed-step.test.ts`: "caps catch-up substeps on a large hitch under default pacing"; coordinator rejects non-finite dt. | PASS |
| Partial interval lerps entity pose | `RenderFrameBuilder.test.ts`: "lerps stage-local entity position and yaw between tick pose snapshots…". | PASS |
| Teleport snaps without cross-fade | `RenderFrameBuilder.test.ts`: "snaps teleported entities to the current simulation pose without cross-fade". | PASS |

The matrix reports automated consumer results, not measured 60 FPS on the 2019 Intel reference Mac.