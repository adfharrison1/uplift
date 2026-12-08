# Task 2.6 evidence: an unbiased judge-sheet shuffle

This report covers defect `RDAP-SHUFFLE-01`. The fix is commit `9a85e2e`, `fix(tooling): shuffle judge-sheet variants without bias`. This file is frozen once the ledger cites its digest; later notes go in `finding-inventory.md`.

## Scope

- **Fix:** `shuffled` in `scripts/playtest/judge-sheet.mjs` now draws from a Weyl step through the MurmurHash3 finaliser and takes each swap index from the draw's high-order part by rejection (`bucket = floor(2^32 / span)`). The old code took `value % (i + 1)` from a bare 32-bit LCG, whose low bits cycle with short periods.
- **Test:** `PlaytestJudgeSheet.test.ts` adds "shuffles every order with near-uniform frequency, including the earlier rounds seeds". It fails against the old code and passes with the fix.
- **Docs and plan:** the tests README; task 2.6 added to the plan as an owner-scheduled unplanned fix (8 Dec 2026).
- **Recorded rounds:** each stores its shuffle order; nothing recomputes order from a seed, so no round or library record changes.

## Tests

| Command | Outcome |
| --- | --- |
| `npx vitest run tests/unit/tooling/PlaytestJudgeSheet.test.ts` | passed, 21 tests; the new test fails on the previous `judge-sheet.mjs` |
| `npm run verify` | passed: format, lint, typecheck and tests |
| `npm run defects -- reconcile --check` | ok |

**Observed:** seeds 0–4799 give all 24 four-variant orders, 181–223 each (expected 200); two variants split 2,444 / 2,356. The earlier rounds' seeds 1248905412 and 1970458812 now give `dbac` and `dacb` rather than the identity order.

## Independent reviews

Both reviewers ran on `sonnet` (Claude list step 1, no fallback), read-only and blind to each other.

- **R1, correctness and statistics:** no findings. Confirmed exact rejection uniformity, 32-bit arithmetic, determinism, empty and single-element inputs, extreme seeds and the seed-on-disk contract; 200,000 random seeds gave 8,166–8,507 per four-variant order and 40,029 of 40,320 eight-variant orders. One trivial nit: the identity bound is redundant with the per-order loop (kept).
- **R2, plan, coverage and documents:** no findings. Plan edits additive and valid under strict validation; tests cover every 2.6 bullet; no other document describes the algorithm; ledger sequence open → in_progress, then verified with this evidence.
