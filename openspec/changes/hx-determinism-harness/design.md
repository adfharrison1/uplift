# Design

## Context

Fixed-step tick (`hx-fixed-step-tick`) centralises `PlaySession.frame` on `SimulationCoordinator.tick` with capped `1/60` substeps and render interpolation outside `WorldState`. Delivery reviews recorded deferred gaps: sparse non-finite `tick` inputs, multi-frame accumulator drain, `loadFromSlot` not clearing `fixedStepAccumulatorSeconds`, and indirect phase-order proof. DESIGN_NOTES and roadmap hardening 6b call for `hashWorldState`, `runScenario`, golden files under `tests/golden/`, stubbed ambient randomness, slice JSON round trip, and a named tick phase order before **hx-kinematics**.

Owned defects: **S3-07-golden**, **S4-04**, **S4-05**, **S4-07-order**.

## Goals / Non-Goals

**Goals:** Canonical hash; headless runner; committed golden digests; shuffled-insertion and throwing-stub variants; slice round trip; tick phase contract test; application ESLint determinism block; architecture blind-spot fixtures; close deferred fixed-step harness gaps (non-finite dt matrix, multi-frame catch-up hash, accumulator reset on load).

**Non-Goals:** Full **05f** eval runner and `eval/` distributions; teleport-marker breadth or reduce-motion lerp (**hx-fixed-step-tick** follow-ups); live browser golden walk; renderer pose in hash; **hx-kinematics** locomotion refactor; BeliefView / FrozenText gates (later hardening). No cloud or model runtimes.

## Decisions

### 1. Hash surface

Implement `hashWorldState` in domain using sorted entity/prop ids, quantised tuples for positions and angles, elapsed simulation time, slice store snapshots via existing codec helpers, and explicit exclusion list for fields that are not persisted (including render interpolation). `SeededRandom` state is not on `WorldState`; golden checkpoints SHALL use a runner-level digest that combines `hashWorldState` with serialised coordinator `rngState` from the save envelope when save/load continuity is asserted. Document epsilon in domain README. Golden files store hex or base64 digests per checkpoint frame index with an optional schema version prefix.

### 2. Headless runner layout

Add `src/application/headless/runScenario.ts` (and small types module if needed) that:

- Builds coordinator from `makeRegistry` / test builders with `InMemorySaveSlotRepository` and deterministic clock.
- Accepts script steps: `tick(dt)`, `dispatch(effects)`, `save(slot)`, `load(slot)`, `pause` (versioned JSON fixture shape stubbed for **05f** command-log reuse).
- Returns `{ checkpointDigests: Record<number, string> }` combining world hash and RNG envelope fields per checkpoint.

No imports from interfaces or three. Runner uses **`tick` only**, not raw `stepFrame`, for simulation advance.

### 3. Golden suite location

Place Vitest entry under `tests/golden/` (M1 stand-in; owner convention `golden/` at repo root is reserved for **05f** and may mirror or absorb these files later) with fixtures in `tests/golden/fixtures/` and expectations in `tests/golden/expectations/`. Include `tests/golden` in default `vitest run` so `npm run verify` exercises the baseline golden suite. Target sub-three-second focused golden slice on reference Mac (recorded at delivery, not asserted in CI wall clock).

### 4. Shuffled insertion and throwing stubs

Second golden variant permutes entity/prop construction order in the fixture builder only. Third variant wraps globals to throw before coordinator construction and asserts the same hashes—complementing ESLint/architecture scans.

### 5. Fixed-step follow-ups folded here

- **Non-finite dt:** golden script expects `RangeError`; extend unit coverage beyond NaN-only.
- **Multi-frame catch-up:** script `tick(2)` then `tick(0.5)` vs single equivalent scripted path; compare final hash.
- **Load accumulator:** on successful `loadFromSlot`, reset `fixedStepAccumulatorSeconds` to `0` (implementation change in task 3 or 4 with regression golden).

### 6. Phase order contract

Export `SIMULATION_TICK_PHASES` readonly tuple mirroring design §2 order from fixed-step tick (validate → accumulate → snapshot from → substeps → cognitive pulse → snapshot to → alpha). Golden or coordinator integration test spies/monkeypatches phase markers once per `tick` call (not per substep) to assert single pulse and ordering. **hx-kinematics** owns tuple amendments and golden digest version bumps when locomotion phases change.

### 7. ESLint and architecture

Mirror domain/content `no-restricted-syntax` block for `src/application/**/*.ts` with narrow test-file exemptions only where the golden harness intentionally stubs globals (lint-disable with reason in harness file only). Extend `findLayerImportViolations` or sibling helpers for `import type` from forbidden layers and `export * from` re-export paths per **S4-05** register; add synthetic fixtures to the existing architecture self-test `it` block.

### 8. Slice round trip

Harness iterates `StateSliceRegistry` from proving registry or test registry factory, encodes via save codec path, decodes, compares deep equality. Failures pin slice id in assertion message.

## Consumer and gate trace

**G1:** Script → `runScenario` → `SimulationCoordinator.tick` / save-load → `hashWorldState` → golden expectation file.

**G2:** Throwing stubs and non-finite dt scripts; no network.

**G3:** Golden suite bounded frames; hash O(n) in entity count; baseline golden included in default `npm run verify` via `tests/golden/**/*.test.ts`. Reference-Mac timing recorded at delivery, not asserted in CI.

**G4:** Non-finite tick and throw paths leave prior world unchanged where applicable.

**G5:** Bootstrap inventory lists four owned defects; ledger transitions at delivery.

**G6:** Map each ADDED scenario via [proposal-g6-trace.md](proposal-g6-trace.md); full matrix at task 9.1.

## Risks / Trade-offs

- Hash algorithm changes invalidate all golden files—version digest prefix in expectation files.
- Resetting accumulator on load changes one-frame alpha after load—acceptable; document in application AGENTS.
- Application ESLint may require refactoring incidental `Date` usage—scope fixes in lint task only.

## Migration Plan

Hash API → runner → golden baseline → variants → slice round trip + load fix → phases → lint/arch → closing evidence. Unblocks **hx-kinematics** per roadmap.