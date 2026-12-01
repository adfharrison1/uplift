# Delivery reviews (task 5.1)

Six independent delivery reviews covered commits `e55c01f`..`bd47ab8` plus the closing package. They ran in one wave in Claude Code on `sonnet` (Claude list step 1, first run, no fallback). Each reviewer was read-only, had its own brief and did not see another's report. Every reviewer returned **passed**. Each finding's disposition and fix reference is in `finding-inventory.md` under "Delivery reviews (task 5.1)".

## D1 — adversarial

- **Reviewer:** `claude-sonnet-delivery-adversarial`
- **Brief:** hostile key-event shapes, prototype-named codes, non-finite camera volumes, NaN and huge `dt`. Event ordering across blur, visibility, focus, Meta, room swaps and warm-up holds. Stuck keys, the latch across swaps, same-frame pause, lab and zoom toggles, the focus override, `clearSelection`, and G2/G4 claims against the code.
- **Findings:**
  - D1-01 med: `Space` on a focused dev-HUD button is prevented.
  - D1-02 low: `clearSelection` skips the mirror sync with no stage.
  - D1-03 low: a context menu can swallow a `keyup` without a blur.
  - D1-04 nit: a sub-frame tap presses but never holds.
  - D1-05 nit: `freeCamOffset` is kept across lab exits.
- **Checked clean:** hostile shapes, every release path, the sealed sets, NaN and huge `dt`, non-finite camera inputs, the latch, same-frame toggles, the override and the frame loop. 34 files, 373 tests passed.
- **Verdict:** passed.

## D2 — architecture and adherence

- **Reviewer:** `claude-sonnet-delivery-architecture`
- **Brief:** inward imports, zero `any`, no content ids in application or domain, every delta requirement and design D1–D5 against code, README/AGENTS integrity, live citation policy, and stale statements in the guides.
- **Findings:**
  - D2-01 med: the interfaces README still said `F3` pauses.
  - D2-02 med: `tests/README.md` was missing the two new suites.
  - D2-03 low: the closing records named in the evidence did not exist yet.
  - D2-04 low: confirm the ledger state at close.
  - D2-05 nit: the `F3` requirement titles must match the main spec.
- **Checked clean:** `npm run test:arch` 26 of 26.
- **Verdict:** passed.

## D3 — performance

- **Reviewer:** `claude-sonnet-delivery-performance`
- **Brief:** G3 on the 2019 i7 at 60 FPS. Per-frame work and allocation from fold, `applyInputFrame`, the readout and the camera changes; DOM writes; listener cost; O(n) growth; whether the measurements support G3; suite timing.
- **Findings:**
  - D3-01 low: fold allocates about five objects per frame.
  - D3-02 low: the readout string is rebuilt every frame.
  - D3-03 med: the G3 wording overstated the measurements.
  - D3-04 info: one distance spring replaces three position springs, a net reduction.
  - D3-05 nit: the allocation count in G3 was wrong.
- **Checked clean:** 34 files, 373 tests in 11.4 s, with no slow test.
- **Verdict:** passed.

## D4 — testing

- **Reviewer:** `claude-sonnet-delivery-testing`
- **Brief:** G6. Check the 82-row matrix against the three delta specs: count, uniqueness, verbatim test names, THEN-clause assertions, determinism, negative cases and manual rows.
- **Findings:**
  - D4-01 low: the delta clamp sits inside an omnibus test.
  - D4-02 low: several scenarios share two omnibus render-frame tests.
  - D4-03 low: one cited test did not assert the free-cam offset change.
  - D4-04 nit: button prevention is real only in the manual rows.
  - D4-05 nit: `verify` was not re-run by the reviewer.
- **Checked clean:** spec titles against matrix rows (empty diff); every quoted name exists; 35 files, 381 tests passed in 11.5 s.
- **Verdict:** passed.

## D5 — logic and simulation integrity

- **Reviewer:** `claude-sonnet-delivery-logic`
- **Brief:**
  - control-basis signs checked numerically against camera placement;
  - latch and stage-id semantics, and control-yaw normalisation;
  - the placement formula, clamp, floor and zoom, and `cameraAnglesFor`;
  - reduced-motion cuts;
  - the pause, lab and zoom state machine, including O-04;
  - free-cam, and the frame order and id space;
  - domain untouched, and the G1 chains.
- **Findings:**
  - D5-01 low: `freeCamOffset` is kept across lab exits.
  - D5-02 nit: FOV and look-at still ease under reduced motion.
  - D5-03 info: derived charnel angles differ from the old authored ones, with the same picture.
- **Checked clean:** basis signs at several yaws, the latch, the id space, control yaw in `(−180, 180]`, placement, the state machine, free-cam and frame order. Domain, reducers and `SimulationCoordinator` diffs are empty. Every G1 chain ends at an observable consumer.
- **Verdict:** passed.

## D6 — design coherence

- **Reviewer:** `claude-sonnet-delivery-design`
- **Brief:** owner wording in `DESIGN_NOTES.md` (Session, Input and walk, Pause, dispositions; O-03), consistency with what shipped, roadmap downstream contracts, coherence of O-04 with the planned pause menu and lab, future integration risks, and `tasks.md` and `design.md` coherence.
- **Findings:**
  - D6-01 low: the shipped-lab prose still said `F3`.
  - D6-02 low: the "last two rows" sentence was stale.
  - D6-03 low: what `P` does in lab mode was undocumented.
  - D6-04 low: `P` against an open pause menu.
  - D6-05 nit: header and status row correct.
  - D6-06 nit: artifacts coherent, closing records pending.
- **Checked clean:** no owner sentence lost; O-03 stated correctly; all four roadmap edits match the shipped contracts.
- **Verdict:** passed.

## Disagreements

Two reviewers disagreed on behaviour:

- **D6-03** assumed `P` could unfreeze the room in lab mode. D5 confirmed that `PlaySession.setPaused` refuses the unpause, which `PlayInput.test.ts` ("keeps the lab status when P is pressed in lab mode") also covers. The design notes now say so.
- **D1-01** treats preventing `Space` on a focused HUD button as an accessibility regression. That is the designed trade-off in design D2 and the play-shell scenario "Space and the move keys do not click the dev HUD". `Enter` and `Tab` keep the HUD keyboard-operable, as the owner confirmed in run 1.

Their dispositions are in `finding-inventory.md`.
