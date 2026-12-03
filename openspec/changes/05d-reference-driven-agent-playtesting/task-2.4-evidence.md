# Task 2.4 evidence: door targets from the resident side

This report covers defect `RDAP-DOOR-TARGET-01`. The fix is commit `8f720d0`, `fix(interfaces): report door targets from the resident side`. This file is frozen once the ledger cites its digest; later notes go in `finding-inventory.md`.

## Scope

- **Adapter:** the `doors` adapter in `src/interfaces/composition/agentPlaytestContract.ts` names the far side of a portal from the resident room. That is the blueprint target from the authored room, and the blueprint's own space and waypoint from the target room. A blueprint missing either target id reports no target.
- **Test:** `tests/unit/interfaces/AgentPlaytestContract.test.ts` adds "names the far side of a door from either room" and hardens the door-state test.
- **Docs and plan:** the interfaces README, a design D2 note, the play-shell door requirement and a scenario for a door read from either side.

## Tests

| Command | Outcome |
| --- | --- |
| `npx vitest run tests/unit/interfaces/AgentPlaytestContract.test.ts` | passed, 31 tests |
| `npm run verify` | passed: format, lint, typecheck and tests |
| `npm run defects -- reconcile --check` | ok |

**Observed values.** From the chambers:

- `prop_chambers_door` gives `space_glass_yard` and `wp_glass_yard_threshold`;
- `prop_record_hall_door` gives `space_record_hall` and `wp_record_hall_entry`.

From the yard:

- `prop_chambers_door` gives `space_player_chambers` and `wp_player_chambers_threshold`;
- `prop_record_hall_postern` gives `space_record_hall` and `wp_record_hall_postern`.

Before the fix, `prop_chambers_door` read from the chambers named `space_player_chambers`, as seen live on 3 Dec 2026.

## Independent reviews

Both reviewers ran on `sonnet` (Claude list step 1, no fallback), read-only, and did not see each other's conclusions.

### R1: correctness and consistency with movement

**Brief:** check that the reported target matches where crossing lands (coordinator portal edges and `tryPortalCrossing`), and check edge cases (same-space portals, neither side, missing blueprint, half-set targets) and test strength.

**Result:** passed, with no blocker and no major finding. The reviewer confirmed that the landing equals the reported target from both sides, and that the new test fails on the old code. Its minor and nit findings were fixed or accepted: stale wording, half-set targets reported as linked, a key mismatch that cannot occur in shipped content, and a weak negative assertion. The dispositions are rows T24-R1-* in `finding-inventory.md`.

### R2: architecture, spec, coverage, docs and process

**Brief:** check layering and types, spec and design wording, the README, the test coverage of both sides, the recording of the unplanned task and the ledger sequence.

**Result:** passed, with no blocker and no major finding. The reviewer found tsc and eslint clean and 31 tests passing. It recommended a D2 note, the spec wording and a scenario (done), recording task 2.4 and the count of twenty-one (done), and the sequence open, then in progress, then verified, with resolution only at archive (followed). The dispositions are rows T24-R2-* in `finding-inventory.md`.
