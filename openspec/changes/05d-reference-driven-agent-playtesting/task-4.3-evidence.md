# Task 4.3 evidence: collision and bounds probe

This report covers task 4.3, `feat(tooling): add the playtest collision probe`, with the owner's additions of 8 Dec 2026: continuous page-side legs with diagonal key pairs, dev-HUD pass-through for door clicks, and the `smoke.mjs` interrupt-cleanup fix. This file is frozen once committed; later notes go in `finding-inventory.md`.

## Scope

- **Tooling:** new `scripts/playtest/probe-core.mjs` (pure comparison, walk and door functions) and `scripts/playtest/probe.mjs` (driver); `package.json` adds `playtest:probe`; `scripts/playtest/smoke.mjs` exports its route guard and contains a throwing process-tree terminator (owner-approved fourth tooling file).
- **Tests:** `PlaytestProbeCore.test.ts` (19 fixture cases), `PlaytestProbe.test.ts` (8 driver cases that execute the probe's real page-side source against a simulated two-room world) and a `PlaytestSmoke.test.ts` case for the terminator.
- **Docs:** root README tools section, tests README and AGENTS, the playtest skill's availability notes in `SKILL.md`, `play.md` and the environment-and-props guide, the D12 implementation note, and the owner-additions line in task 4.3.
- **No stage identifiers** appear in either script (both reviewers' audits); rooms, props, footprints, doors, floor, body radius and control yaw come from the contract, and keys from the matrix.

## Tests and checks

| Command | Outcome |
| --- | --- |
| `npx vitest run tests/unit/tooling/PlaytestProbeCore.test.ts tests/unit/tooling/PlaytestProbe.test.ts` | passed, 27 tests |
| `npx vitest run tests/unit/tooling/PlaytestSmoke.test.ts` | passed, 17 tests; the terminator case fails against the previous `smoke.mjs` |
| `npm run verify` | passed: format, lint, typecheck and tests (a previous run timed out the 15 s ledger-validator test at 17 s under load; the rerun passed) |
| `npm run defects -- reconcile --check` | `{"ok":true,"active":25,"resolved":59}` |
| `npm run playtest:probe -- --space space_glass_yard` | exit 0 in 227 s; table opened and inspected; no Vite listener or owned browser session afterwards |

**Yard table (`.playtest/probes/probe-7aaf645f-15bc-43f2-b707-565e04c80313/table.md`, local and ignored):** 97 rows, 0 findings.

- **Numeric:** 44 rectangle sides exact; the barrel's circle descriptive at no spare; four jamb lintels are known overhead blocking.
- **Walk:** 10 contacts, each 0.220 m against the 0.220–0.243 m band; 4 jamb posts obstructed by the jamb's own front part; 25 starts `start_blocked` (faces flush against the perimeter wall or another part); the barrel's `+x` start unreachable, with its correction path in `rows.json`.
- **Doors:** `prop_chambers_door` and `prop_record_hall_postern` each block when `closed` and `barred` and cross when `open` and `ajar`, walked back after each crossing.

**Run time:** 17 min with the first single-key bursts, 410 s with page-side legs, then 139–227 s with start checks and HUD pass-through.

**Live defects found and fixed during the task:** accidental crossings through open doors, wasted walks to starts no body can stand on, centre clicks on an open doorway, clicks landing on the dev HUD, the interrupt crash in `smoke.mjs` (observed twice), and a walk-speed spike from a portal jump (T43-SPEED-01).

## Independent reviews

Both reviewers ran on `sonnet` (Claude list step 1, no fallback), read-only, and did not see each other's conclusions.

### R1: correctness, edge cases and performance

**Result:** no blocker. Three majors: lost rows on a mid-run failure, no route guard, and the HUD-covered door. Minors: the unreached list, a doorway timeout read as blocking, a key-down outside the `try`, the reload masking errors, and oblique approaches. All are fixed except the oblique-approach driver fixture, which is accepted. Dispositions are rows T43-R1-* in `finding-inventory.md`.

### R2: architecture, spec, coverage and document integrity

**Result:** no blocker. One major, the missing D12 implementation note, now fixed. Minors fixed or accepted as rows T43-R2-*. Every 4.3 Tests bullet maps to an assertion; no spec scenario is unmet; the file cap and the docs were checked against the code.

After the reviews, the primary fixed the review findings, added the HUD pass-through and the smoke fix at the owner's request, and found and fixed T43-SPEED-01 in the live run. These changes were verified by the tests and the final yard run above, not by a further review round.
