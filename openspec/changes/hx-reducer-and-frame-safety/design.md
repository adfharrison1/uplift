# Design

## Context

See [proposal.md](proposal.md). Today `applyWorldEffects` throws on missing entity/prop ids and stops the batch (`WorldEffectReducer.ts`, `requireEntity` / `requireProp`). `SimulationCoordinator.dispatchEffects` returns an empty applied list while `WorldState.paused` is true (`SimulationCoordinator.ts` ~531–539). `PlaySession` stores the last waypoint/portal status in `this.status` and only clears `missing_stage` (`PlaySession.ts`). `browserMain.ts` schedules the next `requestAnimationFrame` only on the success path inside `onFrame` (~207–234). `playInput.ts` gates free-cam on `isPaused()` and ties F3/backtick to pause plus `setCameraDeAnchored`. Root-and-branch ruling 6 and the M1 roadmap require one domain freeze bit, lab mode as a session flag, reducer evaluation while frozen, and frame-loop recovery.

Owned defects: **S3-04**, **S3-05**, **S3-06**, **S3-18**, **S5-14**. **HXSLICE-TELEM-DISPATCH-01** stays parked until dispatch telemetry records rejected outcomes.

## Goals / Non-Goals

**Goals:** Per-effect outcomes with stable reason codes; freeze stops continuous time only; lab mode owns inspector free-cam; fresh play status on each request; rAF survives isolated frame failures; headless tests remain the primary proof.

**Non-Goals:** Fixed-step tick, determinism harness, player menus (05e), audio freeze grain, watch clocks, telemetry crash POST, or rewriting the continuous-kinematics capability doc beyond what this delta adds. No cloud or model dependencies.

## Decisions

### 1. Domain batch result carries applied and rejected lanes

Extend `WorldEffectReducerResult` with a readonly `rejectedEffects` array of `{ effect, reasonCode }`. `applySingleWorldEffect` becomes an internal helper returning either a new state or a rejection; the public `applyWorldEffects` loop continues after rejections. Keep `WorldEffectSchema.parse` failures as `invalid_effect`. Map throws from `requireEntity` / `requireProp` and similar guard paths to `unknown_entity` / `unknown_prop`. Reserve throwing APIs for narrow contract tests only if still needed; production batch entry points do not throw on bad game ids.

Reason codes stay a small closed set in domain (`unknown_entity`, `unknown_prop`, `invalid_effect`, `orbital_phase_invalid`, `orbital_delta_insufficient`, and similar stable tokens) so telemetry and HUD text can map them without parsing `Error.message`. Map current `spend_orbital_delta` throws to those codes in task 1.1.

### 2. Coordinator separates freeze from dispatch

Remove the early return in `dispatchEffects` that skips reducer work when paused. Always call `applyWorldEffects`, merge applied state, and surface rejected commands in the result. Preserve `advanceTick` gating so frozen worlds do not gain ticks unless explicitly requested. Keep `requestWaypointMove` / `requestSetPortalState` pause guards so player verbs do not enqueue movement while frozen (play-shell contract unchanged on that axis).

`stepFrame` and kinematics remain no-ops while `WorldState.paused` is true.

### 3. PlaySession lab mode and status refresh

Add `labMode: boolean` on `PlaySession`. `setLabMode(true)` sets `labMode`, calls coordinator pause (freeze bit), and sets `cameraDeAnchored` for inspector use. `setLabMode(false)` clears lab ergonomics but does not implicitly unpause unless the player also resumes. `setPaused` only toggles the freeze bit.

Each public request method (`requestMove`, `requestPortalState`, `clickFloor`, `setFocusEntity`) assigns `this.status` from the fresh coordinator/session result before returning. `getStatus()` reads the last computed value; no unrelated stale value survives a successful follow-up call.

### 4. Input routing: pause vs lab

`createPlayInput` accepts `isLabMode: () => boolean` in addition to `isPaused`. `F3` toggles player pause via `setPaused` only. Backtick toggles lab mode via `setLabMode`, which also freezes and de-anchors. Free-cam arrow keys run only when `isLabMode()` is true, not merely when paused. Paused picking (`raycastPick`) requires lab mode. Stage panel hooks call `setLabMode` when entering inspector workflows so DOM mirror scenarios still pass.

### 5. Frame guard at the composition root

Wrap the body of `onFrame` in `try/catch/finally`. On error, append a short text status via the existing play HUD status element or `console.error` in headless harness tests, then schedule the next frame in `finally`. Do not mutate world state in the catch path. This directly addresses **S3-05** for real throw sites reachable from rendering/session code.

### 6. Planned 05e wording

When editing play-shell adjacent planning text, replace any “second pause flag” wording with: lab mode is a session/interface flag that also holds the single domain freeze bit; there is no separate domain pause field beyond `WorldState.paused`.

## Consumer and gate trace

**G1 reducer outcomes:** test/coordinator `dispatchEffects` → `applyWorldEffects` → returned applied/rejected arrays → coordinator `this.state` → optional telemetry record → headless assertion on world fields.

**G1 freeze dispatch:** paused world → explicit `dispatchEffects` with slice effect → reducer applied list non-empty → `stepFrame` still returns unchanged positions → unit test observes entity pose.

**G1 lab/free-cam:** keydown in `playInput` → `PlaySession.setLabMode` / `setFreeCamOffset` → `PlaySession.frame` → `RenderFrameBuilder` camera offset → browser draw or headless frame snapshot.

**G1 frame guard:** forced throw in frame callback test double → catch path → next rAF scheduled → HUD/status text updated.

**G2:** Untrusted effect JSON already passes `WorldEffectSchema`; rejections contain reason codes only, not raw stack traces in HUD.

**G3:** Per-batch reducer work is O(n) in effect count; no per-frame allocation regression beyond small outcome arrays; record representative batch sizes in tests without wall-clock assertions.

**G4:** Rejected commands leave prior batch prefix applied; frame catch preserves last good world; pause guards on player verbs prevent accidental motion.

**G5:** Bootstrap inventory lists defects above; migration to checked ledger commands happens at delivery.

**G6:** Each delta scenario maps to named tests in `tests/unit/domain/WorldEffectReducer.test.ts`, `SimulationCoordinator` suites, `PlaySession.test.ts`, and `playInput` / composition tests.

## Risks / Trade-offs

- **Outcome type is a breaking TypeScript shape** → Update coordinator and tests in the same task series; no persisted save format change.
- **Splitting F3 and backtick changes muscle memory** → Document in interfaces README; behavior matches ruling 6.
- **continuous-kinematics spec still mentions legacy `{ state, appliedEffects }` text** → During archive sync, add a MODIFIED requirement there to mention rejected outcomes, or fold the wording into the primitives capability per owner choice; until then this delta is authoritative for batch semantics.

## Migration Plan

Implement domain outcomes first, then coordinator dispatch, then session/input split, then frame guard, then paired guides. Each task is at most three source files plus tests. No data migration.