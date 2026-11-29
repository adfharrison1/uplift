# Proposal

## Why

Fixed-step tick shipped in the prior hardening slice, but replay still lacks a canonical world-state hash, a headless scenario runner, and static guards that catch hidden randomness or insertion-order drift in application code. Kinematics refactor and eval work need a golden-run oracle before they can trust determinism claims. This change delivers hardening 6b immediately after fixed-step tick and folds in the deferred fixed-step harness checks (multi-frame catch-up continuity, load/save hash continuity, and richer non-finite frame-dt rejection) where they belong in golden coverage—not render-only teleport or reduce-motion gaps.

## What Changes

- Add **`hashWorldState`** (sorted keys, quantised floats, slice snapshots) and commit **golden hash fixtures** under `tests/golden/`.
- Introduce **`src/application/headless/runScenario`** (fixture, script, seed, pacing) driving the coordinator **fixed-step `tick`** API with injected clocks and no browser/DOM.
- Ship a **golden-run Vitest suite**: baseline hash checkpoints, **shuffled entity/slice insertion order**, and runs where **`Math.random` / `Date` throw** in the harness process.
- Add **slice JSON round-trip** coverage for every registered slice through save/load consumers and assert **save → load → continue** matches an uninterrupted golden hash trail (including **accumulator reset on load**).
- Publish a **`SIMULATION_TICK_PHASES`** order contract and harness tests that each phase runs once per `tick` (addressing the prior indirect phase-order evidence gap).
- Use **checkpoint digests** that combine `hashWorldState` with persisted **RNG envelope** fields on save/load golden paths (not world hash alone).
- Extend **ESLint `no-restricted-syntax`** to **`src/application/`** (and align architecture checks) for unseeded time/random, **`node:`** imports, **`require`**, and non-literal **`import()`**; close documented **layer-test blind spots** (**S4-05**).
- **Exclude** render interpolation payloads from the world hash (simulation truth only).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `deterministic-simulation-primitives`: canonical world-state hashing and golden-run determinism scenarios tied to headless simulation.
- `clean-architecture-and-quality-gate`: ESLint and architecture determinism enforcement for application layer and import-shape blind spots.

## Impact

Depends on archived **hx-fixed-step-tick**. Touches `src/domain` (hash), `src/application/headless`, `SimulationCoordinator` load/tick hooks for harness only, `eslint.config.mjs`, `tests/architecture/layer_boundaries.test.ts`, new `tests/golden/`, and paired domain/application README/AGENTS. Resolves roadmap-owned findings **S3-07-golden**, **S4-04**, **S4-05**, and **S4-07-order** (child scopes). Does not ship **hx-kinematics**, full **05f** eval runner, Teleport-marker render seams, or reduce-motion policy. Runtime and tests remain offline; no API keys.