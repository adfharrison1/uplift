# Finding inventory

Bootstrap G5 record for `05d-input-and-control-frame`. The checked ledger owns runtime defects S5-06, S5-09 and S5-11 for this change; this file records review findings and their dispositions.

## Proposal audits

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| A1-01 | major | A `keyup` in an editable target would not release the key. | accepted | `keyUp` releases wherever the focus is; editable `focusin` releases all. Spec "A release inside a text field still releases", "Focusing a text field releases held keys"; design D2. |
| A1-02, A3-01, A2-03 | major | Modifier chords are hijacked, and macOS withholds `keyup` while Cmd is held. | accepted | Ctrl, Meta and Alt chords are ignored and not prevented; Meta releases all. Spec requirement "Shortcuts, text entry and composition are left alone", scenario "Meta releases held keys"; design D2 rules 1–2. |
| A1-03, A3-04 | major | Skipping the latch while not drawable leaves a stale yaw after a release and re-press during a warm-up. | accepted | The latch steps every frame and only the output is gated. Spec "Release and re-press during a warm-up re-latches"; design D5. |
| A1-04 | major | The control yaw is stale on a swap frame, and absent with no render frame. | accepted | The latch takes `{ stageId, yawDegrees }` and latches only a yaw for the current stage; `null` gives no steer. Spec "A stale yaw is not latched", "A missing or non-finite yaw gives no steer"; design D1. |
| A2-02 | major | The latch's behaviour across a room change is undecided. | accepted | It persists while keys stay held (fixed-camera convention). Spec "A room change mid-walk keeps the held direction"; design D1 alternatives. |
| A1-05, A3-07 | major/minor | The charnel and fixture volumes change picture, and the offset direction becomes dead data. | accepted | Every authored volume derives yaw and pitch from its offset (`Math.atan2`); the spec requires every authored volume to land on `focus + offset`; fixtures are updated; README and AGENTS say lab offset edits change only distance. A schema refinement was rejected because it would reject saved lab JSON. |
| A3-02 | major | Reduced motion cut only the zoom while the newly real yaw swings. | accepted | Reduced motion snaps pitch, yaw and distance. Spec "Reduced motion cuts a volume's yaw change"; design D3. Resolves A1-12. |
| A3-03 | major | Free-cam stays in world axes after yaw becomes real. | accepted | Free-cam follows `controlBasis`. Spec "Free-cam follows the camera's yaw". |
| A2-01 | major | The page wiring for lost keys has no test. | accepted | `bindInputEvents` takes event-target-shaped objects and is tested in task 3.1; task 4.1 adds a manual tab-switch check. |
| A1-06, A2-05d | minor | A non-finite offset poisons the distance spring; the non-finite zoom-factor scenario is untestable. | accepted | A finite target fallback and non-finite spring reset. The scenario is reworded to "A degenerate offset does not escape". |
| A1-07, A2-08 | minor | `releaseAll` does not say it drops pending presses; duplicate downs are undefined. | accepted | `releaseAll` clears both. Spec "A press just before focus loss is dropped", "A second keydown for a held key is not a new press". |
| A1-08 | minor | A repeat for a released code could revive it. | accepted | A repeat never presses or revives. Spec "Auto-repeat is not a new press and does not revive a key"; design D2 rule 5. |
| A1-09, A2-07 | minor | The free-cam delta is unbounded. | accepted | Capped at `0.25` s. Spec "A stalled frame does not throw the free-cam". |
| A1-10, A3-09 | minor | The focus override has no lifecycle across room changes. | accepted | Cleared on a resident-stage change. Spec "A room change clears the override"; D4 says `07` wraps it in a directive object. |
| A1-11, A3-06 | minor | `Space` activation on HUD buttons is dropped without a record. | accepted (documented) | Design D2 "Dev-HUD trade-off"; `Enter` keeps activation, so the HUD stays keyboard operable; the spec scenario says so. The narrower "prevent only on buttons" option was not taken, because Space and the arrows would then scroll the page. |
| A1-12 | minor | The reduced-motion distance snap mixed with eased angles. | accepted | Superseded by A3-02: all three snap. |
| A1-13 | nit | A duplicate visibility listener and no `pagehide`. | accepted | The input state registers its own listeners, including `pagehide`; the frame readout keeps its own. |
| A1-14 | nit | Two codes bound to one action are unspecified. | accepted | Held per code; an action is held while any bound code is held. Spec requirement text; task 3.1 test. |
| A1-15, A3-12 | nit | Zoom fog and legibility are unchecked; IME composition is not handled. | accepted | `isComposing` is ignored (spec "Composition input is ignored"); task 4.1 manual evidence records legibility and fog per room. |
| A2-04 | minor | The roadmap row and the 07 row are not planned for update. | accepted | Task 5.1 updates this row's `specs_modified`, the `07` scope and the `05e` menu note. |
| A2-05a–c | minor | Zoom over pause, input never touching the override, and the readout write-on-change lack tests. | accepted | Spec "The zoom survives pause and lab mode" and "Player input never moves the override"; tests in tasks 2.2 and 4.1; readout write-on-change tested through `createInputReadoutLine`. |
| A2-06, A3-10 | minor | Steer is live while paused or in lab mode. | accepted | Steer is gated on not paused and not in lab mode. Spec "No steer while paused or in lab mode". |
| A2-09 | minor | The manual list omits the move key on a HUD button. | accepted | Task 4.1 manual evidence covers `Space` and `W` on a focused HUD button, plus `Enter`. Text-field checks stay unit-only, because the page has no text field. |
| A2-10 | nit | The task order is not inward-out. | accepted | Application and content (1.1, 2.1, 2.2) now precede interfaces (3.1, 4.1); the tasks note that G1 closes at 4.1. |
| A2-11 | nit | The zenith burn pitch is untested. | accepted | Spec "Modifiers tilt the real pitch" names both modifiers; task 2.1 tests both. |
| A3-05 | minor | Menus will need press consumption and suppress-until-release; reused sets would mutate. | accepted in part | Frames are frozen values (spec "Frames are independent values"). The suppression mask is deferred to `05e-modal-stack-use-and-menu`, which has the first consumer; task 5.1 adds the roadmap note. |
| A3-08 | minor | The zoom factor has no acceptance criterion. | accepted | `1.6` is stated as playtest-tunable; task 4.1 manual evidence records legibility, walls and fog per room. |
| A3-11 | minor | Key labels via `getLayoutMap` exist only in Chromium. | accepted (documented) | Design risk "Layouts and labels" records the fallback and the 05e remap. |
| A3-13 | nit | The turn sign is not pinned to the domain yaw convention. | accepted | The turn is reported as `'left' | 'right'`, leaving the yaw sign to the locomotion change. |
| A3-14 | nit | Use the existing clamped `dtSeconds`. | rejected | `computeFrameDeltaSeconds` does not clamp (`browserMain.ts:322-323`); the cap is added in `applyInputFrame` (A1-09). |

## Task reviews

Task 1.1 reviewers: T1A architecture, spec, types, coverage and document integrity (`sonnet`); T1B correctness, edges and performance (`sonnet`).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T1B-01 | major | With nothing latched, left or right alone lost its turn, against the spec scenario "Left or right alone turns in place", which needs no yaw. | accepted | `turnFromHeld` reports the turn without a latch; steer still needs a latched yaw. Test "reports a turn with no yaw latched". |
| T1B-02, T1B-03, T1A-01, T1A-02 | minor/nit | Gaps: the direct yaw-90 steer, forward+left, back diagonals, forward+back+left, a stale-stage or non-finite control while latched, the no-latch turn. | accepted | Tests "steers along the yaw-90 basis and a back diagonal", "steers, not turns, when forward or back is held with one side", "keeps the latch through a stale-stage or non-finite control". |
| T1B-04, T1A-03 | nit | Only `NO_STEER` was frozen; other results were fresh mutable objects. | accepted | Every result and steer tuple is frozen; test "returns frozen results". |
| T1A-04 | major | The README said the browser input frame consumes the steer, which does not exist until task 4.1. | accepted | Reworded to "Nothing consumes the steer yet." |
| T1A-05 | major | The AGENTS said key codes map to `PlayAction` in interfaces and that free-cam shares the basis; neither has shipped. | accepted | Replaced by "`PlayAction` names actions, including the free-cam ones; key codes stay outside application." |
| T1A-06 | minor | "Matching the camera yaw convention" is unverified until task 2.1. | accepted | The AGENTS now states the yaw `0` and `90` basis values only. |
| T1A-07 | nit | The barrel bullet's "control-frame module" was vague. | accepted | It names `PlayAction` and the control-frame and steer helpers. |
| T1B-05 | nit | A held frame allocates about six small objects. | rejected | It is negligible at 60 fps; caching the basis adds state for no measured cost. |
| T1B-06 | nit | The latch has no `reset`, and it keeps its yaw through a pause while keys stay held. | rejected (noted for 4.1) | Releasing every move key clears it, and `blur` releases all keys (task 3.1). Keeping the yaw while paused matches D5's "step every frame". |
| T1B-07 | nit | `-0` components are possible. | rejected | Consumers compare numerically; nothing uses `Object.is` on the steer. |

Task 2.1 reviewers: T2A correctness, edges and performance (`sonnet`); T2B architecture, spec, types, coverage and document integrity (`sonnet`).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T2A-01 | minor | Pitch is not clamped after modifiers; a steep volume could pass `-90` and flip the camera. | accepted | The placed pitch is clamped to `±89°` and reported; test "clamps a steep pitch with modifiers so the camera stays above and in front". |
| T2A-02 | minor | `cameraAnglesFor([0, y, 0])` gives pitch `-90`, and a zero offset gives pitch `0`. | rejected | No authored volume is near either case; the content test checks every authored volume lands on focus plus offset, and the builder clamp (T2A-01) and minimum distance cover the runtime. |
| T2A-03, T2B-06 | nit | Look-at and FOV springs had no finite guard, so the README's "a non-finite spring resets" overstated the code. | accepted | Every camera spring steps through one guarded `step`; the docs match. |
| T2A-04 | nit | The spec's older "without instantaneous snapping" scenario sits oddly beside the reduced-motion cut. | rejected | That scenario is scoped to the non-reduced path and the MODIFIED requirement's spring scenario states the reduced-motion cut. |
| T2A-05 | nit | A NaN volume yaw reports control yaw `0` silently. | rejected (tested) | A finite fallback is the intended guard; test "falls back to a finite pitch and yaw for a non-finite volume angle". |
| T2B-01 | minor | Emergency and burn were tested only together. | accepted | Test "tilts the real pitch for Emergency alone and for the zenith burn alone". |
| T2B-02 | minor | The spring guard and non-finite pitch and yaw fallbacks had no test. | accepted | Test "falls back to a finite pitch and yaw for a non-finite volume angle", including recovery to a valid volume. |
| T2B-03 | minor | `cameraAnglesFor` was copied into two content files. | accepted | `defaultStageContent.ts` exports it; `starterHoldStages.ts` imports it. |
| T2B-04 | minor | The content test asserted a magic volume count of `4`. | accepted | The expected count is summed from the stages' volumes. |
| T2B-05 | nit | The root README still said "fixed-orientation tracking camera". | accepted | Now "volume-framed tracking camera". |

Task 2.2 reviewers: T2C correctness, edges and performance (`sonnet`); T2D architecture, spec, types, coverage and document integrity (`sonnet`).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T2C-01, T2D-03 | nit | The room-change test checked only the getter, so it would not catch an override that was never passed to the builder, or a stale override built into the arrival frame. | accepted | The test spies on `buildFrame`. It asserts that the pre-arrival frames pass the override, and that the arrival frame passes none but still passes `zoomedOut`. |
| T2C-02 | nit | `settle` runs a fixed 600 frames. | rejected | Frame inputs are fixed, so settling is deterministic. A slower spring would fail the test loudly, not silently. |
| T2D-01 | nit | AGENTS described the override as "the seam a later camera directive wraps", which is planned design. | accepted | Clause removed; design D4 keeps the rationale. |
| T2D-02 | nit | README names `getCameraFocusOverride` but AGENTS does not. | accepted | AGENTS now names it. The read-only getter is kept so tests can observe the override. |

Task 3.1 reviewers: T3A correctness, edges and performance (`sonnet`); T3B architecture, spec, types, coverage and document integrity (`sonnet`).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T3A-01, T3B-01 | minor | `Object.freeze` does not stop a `Set` changing, so "frozen sets" held only at the type level. | accepted | `fold()` builds each set as a `FrozenActionSet` that throws on `add`, `delete` and `clear`. The frozen-frames test asserts each throws. |
| T3A-02 | minor | Test events were plain objects. A refactor to own-property reads would pass the tests and break on real `KeyboardEvent` accessors. | accepted | Test "reads keyboard fields from prototype accessors, as a real KeyboardEvent has". |
| T3A-03 | nit | `focusin` and `keydown` see a shadow host, not an editable inside a shadow root. | rejected | The page has no shadow DOM. Revisit if a web-component HUD lands. |
| T3B-02 | nit | AGENTS said "Bind listeners only through `bindInputEvents`" while `playInput.ts` still reads key events. | accepted | AGENTS now says the rule applies when the page binds it, and that the page does not bind it yet. |
| T3B-03 | nit | The exported `domTargets` in the test is unused at runtime. | rejected | It is the compile-time proof that a real `Window` and `Document` satisfy the targets; a non-exported function would fail `noUnusedLocals`. |

Task 4.1 reviewers: T4A correctness, edges and performance (`sonnet`); T4B architecture, spec, types, coverage and document integrity (`sonnet`).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T4A-01, T4B-04 | nit | `P` in lab mode showed `ready` while lab mode kept the freeze bit. | accepted | The status is read back from the session after `setPaused`; after O-04 it reads `lab`. Test "keeps the lab status when P is pressed in lab mode". |
| T4A-02 | nit | A throw in `fold` or `applyInputFrame` skips that frame's tick. | rejected | Neither throws on valid input, and the loop already re-arms and shows `frame_error`. |
| T4A-03 | nit | Gated frames allocate a frozen steer, and the readout string is built every frame. | rejected | A few small objects per frame are negligible, and the DOM write is already deduplicated. |
| T4B-01 | nit | AGENTS said an offset edit "now" changes only distance. | accepted | "now" removed. |
| T4B-02 | nit | The application README still named the de-anchored free-cam `F3`. | accepted | The README now says "lab-mode de-anchored free-cam". The `F3` names in source comments and `DESIGN_NOTES.md` stay for the task 5.1 wording update. |
| T4M-01 | minor | Manual run (owner): "cannot un-pause/un-labmode". A key log showed each backtick press delivered cleanly, so lab mode did toggle. Leaving it showed only the `paused` status, the pick highlight stayed, and the freeze bit was kept. | accepted (owner option 2) | O-04: the status reads `lab` in lab mode; `clearSelection` clears the pick on exit. Test "toggles lab mode on backtick, shows lab as status, and reports each change" and the stage-lab pick test. The `measurements.md` re-check passed (owner). |
| T4C-01 | nit | Delta review: a waypoint or portal request in lab mode replaces the `lab` status with its own result, such as `paused`. | rejected | The request's result is the status to show for that action. The next mode toggle shows the mode again. |
| T4C-02 | nit | Delta review: `clearSelection` writes the mirror on every lab exit, even with no pick. | rejected | One attribute write per toggle is harmless and keeps the mirror state explicit. |
| T4C-03 | nit | Delta review: no test covers the `onLabModeChange` to `clearSelection` wiring in `browserMain`. | rejected | Each side is unit-tested. The page needs WebGL, and the wiring is covered by the manual re-check row in `measurements.md`. |
| T4B-03 | nit | No test drives `bootCampaignPage`'s input wiring. | rejected | The page needs WebGL. The wiring is covered by the `applyInputFrame` and `bindInputEvents` tests plus the manual checks in `measurements.md`. |

## Delivery reviews (task 5.1)

Six delivery reviewers on `sonnet`; the records are in `delivery-reviews.md`. The ledger defect review is in `defect-review.md`.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| D1-01 | major | `Space` on a focused dev-HUD button is prevented, so `Space` cannot activate it. | rejected (by design) | Design D2's dev-HUD trade-off and the play-shell scenario "Space and the move keys do not click the dev HUD". `Enter` and `Tab` keep the HUD operable, as the owner confirmed in run 1. |
| D1-02 | minor | `clearSelection` skips the mirror sync when no stage is resident. | rejected | The pick and the renderer highlight clear anyway: `apply` reads `lab.selection()` each frame. A null resident stage occurs only before the first stage, when nothing can be picked. |
| D1-03 | minor | A macOS context menu can swallow a `keyup` without a window `blur`, leaving a key held. | deferred to ledger | New finding IN05D-CTXMENU-01, owned by `05d-locomotion-footprint`, where a stuck key would keep the body walking. The fix (bind `contextmenu` to release) belongs in `inputState.ts`, which this task does not touch. |
| D1-04 | nit | A sub-frame tap presses but never holds, and two taps of one action in one frame count once. | accepted (documented) | G4 limits in `closing-evidence.md`. |
| D1-05, D5-01 | nit | Leaving lab mode keeps `freeCamOffset`, so re-entering resumes at the old offset. | rejected | This predates the change, and the offset is invisible while tracking. Left for the lab's owner. |
| D2-01 | major | The interfaces README `hud/` entry still said `F3` is player pause. | accepted | It now says `P` is player pause. |
| D2-02 | major | `tests/README.md` did not list `ControlFrame.test.ts` or `InputState.test.ts`. | accepted | Both are listed in their tier bullets. |
| D2-03 | minor | The closing evidence named records that did not exist yet. | accepted | `defect-review.md`, `delivery-reviews.md` and `final-reviews.yaml` are written in this task. |
| D2-04 | minor | Confirm the ledger state at close. | accepted | The approval package records the transitions and the reconcile result. |
| D2-05 | nit | The requirement titles still say "F3 De-Anchored Free-Cam". | rejected | They must match the main-spec requirement header for a MODIFIED delta. |
| D3-01 | minor | `fold` allocates about five small objects per frame, even when idle. | rejected (documented) | Negligible at 60 FPS. G3 now states the count. |
| D3-02 | minor | The readout string is rebuilt every frame. | rejected | The DOM write is deduplicated, and the string is a dev aid. |
| D3-03, D3-05 | major | G3 overstated the measurements and miscounted allocations. | accepted | G3 now says vsync-bound and not A/B, with no baseline, no key held and a load-time warm-up peak. The "under 2 s" claim is removed and the allocation count corrected. |
| D3-04 | info | One distance spring replaces three position springs. | noted | No action. |
| D4-01 | minor | The delta clamp is asserted inside an omnibus test. | accepted (matrix) | The matrix names the oversized `dtSeconds` block. |
| D4-02 | minor | Several render-frame scenarios share two omnibus tests. | rejected | Each row's THEN clause is asserted; splitting the tests is outside this change. |
| D4-03 | minor | PSC "couples lab mode…" did not assert the free-cam offset change. | accepted | It now asserts `getFreeCamOffset()` is `[1, 0, 0]`. |
| D4-04 | nit | Real button prevention is evidenced only manually. | noted | Covered by the matrix limits. |
| D4-05 | nit | The reviewer did not re-run `verify`. | noted | `npm run verify` passes at this checkpoint. |
| D5-02 | nit | FOV and look-at still ease under reduced motion. | rejected | The spec cuts pitch, yaw and distance only; the look-at follows the body. |
| D5-03 | info | Derived charnel angles differ from the old authored values. | noted | The picture is unchanged (SH "keeps every authored camera volume on focus plus offset"). |
| D6-01 | minor | The shipped-lab prose in `DESIGN_NOTES.md` still said `F3`. | accepted | It now reads "backtick lab mode, formerly `F3`". The section heading and status-row label keep the historical name as anchors. |
| D6-02 | minor | The sentence after the disposition table was stale. | accepted | It now says the zoom row's change has landed and the camera row stays until the directive stack. |
| D6-03 | minor | What `P` does in lab mode was undocumented. | accepted | Session in `DESIGN_NOTES.md` now says `P` cannot unpause in lab mode (D5 confirmed the refusal). |
| D6-04 | minor | `P` toggling the paused bit could unfreeze the room under an open pause menu. | accepted | The `05e-modal-stack-use-and-menu` roadmap note now says `P` and Escape share one pause path. |
| D6-05, D6-06 | nit | Header, status row and artifacts coherent; closing records pending. | noted | Records written in this task. |

## Owner decisions during planning

| ID | Decision | Recorded in |
| --- | --- | --- |
| O-01 | WASD becomes a latched steer shown in a dev readout here; body movement stays in `05d-locomotion-footprint`. | proposal Why, design D1/D5 |
| O-02 | The single zoom-out is a toggle on `KeyZ`. | proposal, design D3/D5 |
| O-04 | During task 4.1 (2026-12-01): lab mode must be visible. The status reads `lab`, and leaving lab mode clears the pick highlight; leaving still keeps the freeze bit until `P`. | design D5, play-shell delta, task 4.1 |
| O-03 | `P` is the pause key now, replacing `F3`, and will be a pause-menu key (2026-12-01). Both ways in stay: `P` pauses at any time, even with menus open; `Escape` opens the pause menu only on an empty menu stack. | proposal, play-shell delta, design D2/D5, task 5.1 design-notes update |

