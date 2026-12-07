# Task 2.5 evidence: exact probe observations

This report covers task 2.5, `feat(interfaces): expose exact probe geometry and control yaw`, which schedules the fixes for T43-P-01 and T43-P-02, plus the owner-requested smoke locale fix. This file is frozen once committed; later notes go in `finding-inventory.md`.

## Scope

- **Contract (`src/interfaces/composition/agentPlaytestContract.ts`):** nullable `PropPartRecord.drawnFootprintBounds` (placed footprint centre and effective yaw, signed actual-vertex local X/Z extrema, maximum XZ vertex radius), accumulated by `VertexBounds` in its existing per-point scan with an optional footprint frame; nullable summary `controlYawDegrees` from the current drawn frame's camera, null exactly when `camera` is null. Version `1`, every field and capability key retained.
- **Matrix (`maintenance-matrix.yaml`):** `controls.movement_keys` `{forward: w, back: s, left: a, right: d}`; `movement_key: w` retained.
- **Smoke (`scripts/playtest/smoke.mjs`, owner request on 7 Dec 2026):** ownership `ps` snapshots run with `LC_ALL=C` through a new `runProcess` `env` option, and `parseProcesses` accepts either locale order of `lstart`. Before the fix, `ps` on this en_GB machine printed `Thu  1 Jan …`, the parser returned zero rows and the native SIGINT smoke test failed at clean HEAD; it passed under `LC_ALL=C`.
- **Docs:** interfaces README and AGENTS, tests README and AGENTS, `play.md`, `guides/environment-and-props.md`, the design D2 note and a task 2.5 owner-addition line. The probe stays unavailable (task 4.3).

## Tests and checks

| Command | Outcome |
| --- | --- |
| `npx vitest run tests/unit/interfaces/AgentPlaytestContract.test.ts tests/architecture/playtest_tooling.test.ts tests/architecture/playtest_boundary.test.ts` | passed, 72 tests |
| `npx vitest run tests/unit/tooling/PlaytestSmoke.test.ts` | passed, 16 tests, under en_GB and under `LC_ALL=C`; the new locale case and the SIGINT case fail against the old script |
| `npm run build`, then searching `dist/` for `__UPLIFT_AGENT_PLAYTEST__`, `agentPlaytestContract` and `drawnFootprintBounds` | build succeeded; no match |
| `npm run verify` | passed: format, lint, typecheck and tests (one earlier run timed out two unrelated tests while a build ran alongside; both passed on rerun and the next full run passed) |
| `npm run defects -- reconcile --check` | `{"ok":true,"active":25,"resolved":59}` |
| `npm run playtest:smoke` | passed; canvas capture opened and inspected (chambers drawn, operative visible); port 5173 free afterwards |

**Mutation checks (applied and reverted):** flipping the local-X rotation sign failed 3 tests; dropping the stage origin failed 4; reporting the smoothed view yaw as control yaw failed the camera-blend test.

**Query cost (recorded, not asserted).** Headless starter hold, 500 calls after 50 warm-up calls, on the owner's 2019 MacBook Pro:

| Room | Props / parts / vertices | `props()` before | `props()` after | JSON before → after |
| --- | --- | --- | --- | --- |
| chambers | 8 / 17 / 436 | 0.193 ms | 0.285 ms | 6,885 → 10,394 B |
| yard | 8 / 16 / 412 | 0.170 ms | 0.260 ms | 6,198 → 9,486 B |

Work is on query only; the frame loop is unchanged.

## Independent reviews

Both reviewers ran on `sonnet` (Claude list step 1, no fallback), read-only, and did not see each other's conclusions.

### R1: correctness, edge cases and performance

**Result:** passed, no blocker or major. Confirmed the footprint frame matches `toLocalGround` and the renderer's yaw plus hinge, the origin handling, every null path, that `controlYawDegrees` equals what `browserMain` feeds the next input frame whenever non-null, query-only cost, and the smoke regex, `LC_ALL=C` coverage of the only `ps` caller and unchanged PID-reuse identity. Dispositions are rows T25-R1-* in `finding-inventory.md`.

### R2: architecture, spec, coverage and document integrity

**Result:** passed, no blocker or major. Found tsc clean, 88 tests passing and the bundle free of the contract; additive contract; strict `movement_keys` validation with every required rejection; no live-guidance change citations; docs accurate and paired; design edit maps to superseding authority; no coverage gaps against the spec scenarios. Dispositions are rows T25-R2-* in `finding-inventory.md`.
