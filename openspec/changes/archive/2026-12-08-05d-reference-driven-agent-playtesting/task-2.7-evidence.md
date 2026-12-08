# Task 2.7 evidence: door walks that report crossings faithfully

This report covers defect `RDAP-PROBE-THROUGH-01`, found during the 6.5 room probes. The fix is commit `41f8204`, `fix(tooling): plan probe door walks from the room interior`. The fix commit is cited by the ledger's `verified` transition; the defect's summary was updated to this diagnosis before the fix, superseding the 6.5 hypothesis of a leaf brush. This file is frozen once the ledger cites its digest; later notes go in `finding-inventory.md`.

## Diagnosis

- **Symptom:** the chambers probe reported `prop_chambers_door` ajar as blocking and open as unassessed (timeout), in two runs, while the yard and record-hall doors passed.
- **Ruled out:**
  - **Content geometry:** both 6.5 headless repros (the primary's and the evidence reviewer's) cross in open and ajar.
  - **The probe's walk in isolation:** a frame trace in the real browser, then `walkTo` in through mode on its own, both crossed within five frames.
  - **A recent crossing's cooldown:** the same trace after crossing out and back still crossed.
  - **A one-frame lag of the summary's room after a crossing:** the browser trace shows the room changing on the landing frame. A first fix for that was written, shown not to change the result in a real chambers run, and removed.
- **Cause:** a wrapper around the real probe (no source change) logged each door walk's plan and starting position. The chambers door pass began with the operative at (6.01, 2.79), still in the chambers but past the doorway plane (z = 1.6): the chambers floor extends beyond the doorway, and the preceding jamb-face walks had left the body there. `doorPlan` chose the walk's side from the body's position, so it planned the walk from outside, heading inward. A portal crosses only when walked outward from its own room (`tryPortalCrossing` requires the steer to align with the near side's crossing direction), so that walk could never cross; it met the ajar leaf and was reported as blocking, and the open state timed out the same way.

## Fix

`scripts/playtest/probe.mjs`: `doorPlan` takes a point inside the resident room, from the new `roomInterior(summary)` (the walkable floor's centre, or the body when no floor is reported), instead of the body's position. Door passes and the walk home both plan from the room interior, so every door walk heads outward. After review, a doorway passing exactly through the floor centre (no side) falls back to the body's side; every shipped door has at least 1.6 m of margin, so the chambers run below is unaffected.

## Tests

| Command | Outcome |
| --- | --- |
| `npx vitest run tests/unit/tooling/PlaytestProbe.test.ts tests/unit/tooling/PlaytestProbeCore.test.ts` | passed; the new driver regression fails on the previous `probe.mjs` |
| `npm run playtest:probe` (chambers) | 105 rows, **0 findings**; `prop_chambers_door` ajar and open cross, closed and barred block; the record-hall door passes all four states; no Vite or owned browser left |
| `npm run verify` | passed (a first run timed out the 15 s ledger-validator test at 15.3 s under load; the rerun passed) |
| `npm run defects -- reconcile --check` | ok |

The driver fake now crosses only when walking outward from the body's own room, with floors that extend past the doorway, matching the game; the regression starts the operative past the doorway plane in room A with the door open, as in the failing run.

## Independent reviews

Both reviewers ran on `sonnet` (Claude list step 1, no fallback), read-only and blind to each other.

- **R1, correctness and test strength:** no blocking findings. Confirmed the floor-centre side is the interior for all six shipped doors (margin at least 1.6 m) and that `doorPlan` follows the game's own crossing direction; `returnHome` correct. Two low notes, dispositions T27-R1-* in `finding-inventory.md` (side-0 fallback added).
- **R2, plan, documents and ledger:** no blocking findings. Plan edits coherent and strictly valid; the block's revision after diagnosis is recorded honestly; the evidence's ruled-out list includes the withdrawn first fix. Low notes fixed (T27-R2-*), including updating the ledger summary to the diagnosis.

