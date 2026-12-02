# Finding inventory

## Proposal audits

The auditors were A1 (architecture, adversarial, determinism and hardware), A2 (completeness, design alignment and atomicity) and A3 (game standards, safety, accessibility and extensibility), all on `sonnet`. The verification notes are in [proposal-reviews.md](proposal-reviews.md).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| A1-01 | major | X-then-Z dropping sticks on oblique faces and discs. | accepted | D4 tangent slide when both parts are dropped; spec "slides along an angled face". |
| A1-02, A3-01 | major | The crossing direction compares waypoints in two overlapping room frames, and a half-plane test lets a walker teleport past a door. | accepted | D5/D6: a per-room crossing direction from the door prop in that room, a `60°` cone, and warnings for sides without a direction; specs "walking past or away does not cross" and "a side with no crossing direction". |
| A1-03, A3-08 | major | The escape rule needs signed clearance, a floor metric, an epsilon and oscillation tests. | accepted | D4 signed clearances for the floor, discs, rectangles and circles with a `1e-9` tolerance; task 2.1 escape tests, including a leaf closing on the body. |
| A1-04, A2-04 | major | An ajar landing at the leaf centre is blocked, and the door numbers were unpinned and contradictory. | accepted | D8 pins both door positions and yaws with no waypoint moves; clearances of `0.5` m in every state; spec "every passable landing and approach is clear"; ajar walks both ways. |
| A1-05 | minor | Render hinge angles should not be domain constants. | accepted | D5: application bakes `hingeYawByState` from the exported `portalHingeYawRadians`; domain only looks it up. |
| A1-06, A2-13 | minor | The roadmap's `blocksMovement` revisit was not decided, and overhead parts block. | accepted (decision) | D5: every stage prop blocks, with no flag; overhead parts are a recorded gap; proposal non-goal. |
| A1-07 | minor | Codec cross-field validation and closed rejection codes. | accepted | D1 codec validation; D2 lists `not_direct_body`, `invalid_steer` and `direct_body`; tasks 1.1 and 1.2. |
| A1-08 | minor | `.default()` changes every parsed blueprint, and the mode can drift from saves. | accepted | D1: optional field; `loadFromSlot` takes the registry mode; spec "loading takes the mode from the registry". |
| A1-09 | minor | A rejected steer leaves the body walking and is retried every frame. | accepted | D7 clear-on-rejection; spec "a rejected steer clears instead of repeating". |
| A1-10 | minor | Steer effects have no step ordering, and crossings are untelemetered. | partly accepted | Crossings and refusals are logged (D6). `worldTick` is not advanced per steer, because other systems read it; the telemetry sequence orders effects against kinematics records (D2). |
| A1-11, A2-10 | minor | The `0.44` m and `0.22` m limits can be short by one step. | accepted | Specs state "within one sub-step"; D3 notes that NPCs moved earlier in the step can come one sub-step closer. |
| A1-12, A2-11, A3-10 | minor | Square footprints over-block round parts, and the constants claim is vacuous. | accepted | D5 circle blockers containing every vertex; spec "radial and icosahedron parts"; task 3.1 vertex-containment test. |
| A1-13 | minor | Silent skips and an immobile body with no stage; warm-up after a crossing is untested. | accepted | D5 warnings, recorded as telemetry; D7 launch refusal; task 3.2 tests for warm-up after a crossing and an empty steer while warming. Telemetry is capped at `2048` (D Risks). |
| A1-14 | nit | Test the hinge swing sign and the 180° turn. | accepted | Task 2.1. |
| A1-15 | nit | Loose code claims: hinge site, `stepFrame` teleport, stale `Blocked`, private helpers, result fields, turn convention, stale `waypointId`. | accepted | Design Context, D2 (`moving` → `idle`), D3 (helpers moved, optional result arrays, own-frame turn), D6 (`tick` only). `waypointId` is the last crossed or spawned waypoint for a walking direct body. |
| A2-01 | major | A `.default()` mode breaks the typecheck on every character literal. | accepted | D1 optional field (A1-08). |
| A2-02 | major | The input-frame-to-body seam is manual only. | accepted | D7; task 4.1 chains `applyInputFrame` into `session.frame`; task 4.2 key walks use the chain; spec "the page's keys reach the body". |
| A2-03 | major | Holding `W` cannot cross both ways, and `±X` is unreachable. | accepted | D8: the yard is crossed with `W` and the chambers with `S`; specs reworded. |
| A2-05, A3-09 | minor | A large `dt` tunnels. | accepted | D3 sub-steps of at most `1/60` s; spec "a large step is sub-stepped". |
| A2-06 | minor | Crossings are not logged. | accepted | D6 `portal_crossing` telemetry; spec "a crossing is logged". |
| A2-07 | minor | `stepFrame` has no `teleportEntityIds`. | accepted | D6 and task 2.2: `tick` only. |
| A2-08 | minor | The save scenarios ended at the codec. | accepted | Task 1.2 coordinator save and load; codec rejection tests in 1.1. |
| A2-09 | minor | Missing scenarios: diagonal, steer with turn, zero speed, no-geometry crossing, warm-up, missing stage, rejected retry, far floor click, status order. | accepted | Added to the `direct-locomotion` spec and tasks 1.2, 2.1, 3.2; D2 order `paused` → `unknown_entity` → `direct_body` → `zero_speed`. |
| A2-12 | minor | The angle helpers are private. | accepted | D3: moved to `DirectLocomotion.ts`. |
| A2-14 | minor | One commit leaves the operative immovable, and the closed-across claim is untested. | accepted | Tasks reordered: page 4.1, content 4.2; task 4.2 tests the closed leaf across the crossing line. |
| A2-15 | minor | Main specs for registries, kinematics and shapes get no delta, and the roadmap notation is wrong. | accepted in part | The new behaviour is ADDED in `direct-locomotion` and existing waypoint behaviour is unchanged, so no MODIFIED delta is needed; task 5.1 writes `(new) direct-locomotion`. |
| A2-16, A3-02 | major | The chambers side had no door: an invisible trigger and an invisible wall. | accepted | D8: both stages draw the door; task 4.2 checks prop sharing. |
| A2-17 | nit | Facing lag, and commit scopes. | accepted (recorded) | D Risks; the tasks preamble notes the scopes. |
| A3-03 | major | A blocked landing silently soft-locks. | accepted | D6 two fallbacks, a refusal report and status `landing_blocked` (O-02). |
| A3-04 | major | No event source for footsteps or noticing. | accepted | D3 `directSteps`; spec "a walking step is reported"; task 5.1 roadmap notes. |
| A3-05 | major | A unit-only steer is a dead end for analog input. | accepted | D2: lengths in `(0, 1]`; spec "a shorter steer walks slower". |
| A3-06 | minor | Chord release leaks into turn-in-place. | accepted | D7 `0.1` s turn grace; specs "a brief turn between chords is ignored" and "a held turn turns the body". |
| A3-07 | minor | Moonwalk on reversal, and an undefined 180° tie. | accepted in part | The tie is pinned to increasing yaw (spec and task 2.1). Movement is not gated on facing, following the owner's instant start-and-stop design; walk and yaw speeds are tunable content; the manual run records a feel verdict. |
| A3-11 | minor | The camera at a room change was unspecified. | accepted | D6: the stage change re-initialises the springs; spec "a crossing swaps the stage and cuts the camera". |
| A3-12 | minor | Release during pause. | accepted | D7; spec "pausing stops the body and keeps it stopped". |
| A3-13 | minor | Hold-or-toggle seam. | accepted | D7: `PlayFrameInput.steer` is source-agnostic, and the input layer owns stop conditions. |
| A3-14 | minor | Direct and waypoint separation, and multiple direct bodies. | accepted | D3 states both. |
| A3-15 | nit | Determinism overclaim, mid-walk save, no-geometry diagnostic, reachability test. | accepted | D Risks reworded; D7 launch refusal and warnings; task 4.2 approach-clearance test. |

## Delta audit (third room, O-04)

One auditor (`sonnet`) checked the D8 and D10 geometry numerically and confirmed every door leaf, swing, threshold clearance (`0.50` m closed, `0.68` m ajar, `0.76` m open), landing, fallback and prop placement.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| X-01 | major | D10 used the mean for origins; `spaceOrigin` is the bounding-box midpoint. | accepted | Verified in `SpaceFrame.ts`. Hall `[21, 0, 0]`, chambers `[7, 0, −0.5]`, yard `[2, 0, 1.5]`, with floors corrected; every placement still fits. |
| X-02 | major | `PlayInput.test.ts` asserts exact `waypointIds()` lists, which the new waypoints change. | accepted | D10 fixes the `connectedSpaceIds` order and append rule; task 4.3 (now 4.5) updated-tests list. |
| X-03 | minor | `crate_stack` offsets made the multi-part case vacuous. | accepted | D10: L-shaped union, with the second box at `[0.7, 0.3, 0.3]`. |
| X-04 | minor | "Opened from the dev HUD" was imprecise: leaf clicks cycle through `barred`. | accepted | D10 and the manual list name the leaf clicks and the stage-lab buttons. |
| X-05 | minor | Ordering constraints for existing tests were unstated. | accepted | D10 and task 4.3 (now 4.5): the hall is third, the clerk visual last, header comments updated. |
| X-06 | minor | Collision prop ids were unspecified. | accepted | D10: a unique `propId` per collision prop. Stage-only props are accepted by launch checks. |
| X-07 | nit | The barrel radius should use the schema's field names. | accepted | D10 `radiusTop` and `radiusBottom`. |
| X-08 | nit | The yaw-`π` crossing has float residue. | accepted | D10: compare with `toBeCloseTo`. |
| X-09 | nit | The hall's required space fields were unlisted. | accepted | D10 hall space fields. |

## Delta audit (compass steering, O-07)

Two auditors (`sonnet`): code feasibility and completeness (C), and spec coherence and UX soundness (S).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| C-01 | major | `src/application/index.ts` re-exports `SteerTurn` and `DIRECT_TURN_GRACE_SECONDS`; 4.3 did not name it. | accepted | Task 4.3 names it, with a size note: a one-line barrel removal beyond three files. |
| C-02 | major | `PlaySessionStage.test.ts` passes `turn: null` steer literals. | accepted | Task 4.3 tests name it. |
| C-03 | major | `PlaySessionControls.test.ts` has many `turn: null` literals beyond the grace tests. | accepted | Task 4.3: every steer literal drops `turn`; expected effects keep it until 4.4. |
| C-04 | minor | `playInput.ts` `NO_STEER` and the readout doc comment carry the turn. | accepted | Task 4.3 names both. |
| C-05 | minor | `PlayInput.test.ts` `.turn` assertions, a test title and readout strings change. | accepted | Task 4.3 lists them. |
| C-06 | minor | `ControlFrame.test.ts` turn assertions are rewritten, not kept. | accepted | Task 4.3 says the turn assertions are rewritten. |
| C-07 | minor | Application guide lines and `DESIGN_NOTES.md` (Input and walk, readout) describe the turn. | accepted | Task 4.3 Docs cite the guide content; task 5.1 records O-07 against both design-note lines. |
| C-08 | minor | `applyFrameSteer`'s `dtSeconds` becomes unused. | accepted | Task 4.3 drops the parameter and the held-turn memory and import. |
| C-09 | nit | The codec and reducer test files have no turn tests; `DirectLocomotion.ts` has a second `directTurn` check. | accepted | Task 4.4 test list corrected and the idle check named. |
| S-01 | minor | A chord released a frame apart can skew the facing by up to `0.2` rad at `12` rad/s. | accepted | D11 accepts it with a debounce fallback; task 4.5 manual check added. |
| S-02 | minor | The body walks backwards while facing catches up on a reversal. | accepted | D11 records the fallback; feel verdict in the manual run. |
| S-03 | nit | The design context still shows `LatchedSteer` with `turn`. | accepted | Annotated "D11 removes `turn`". |
| S-04 | nit | Inventory rows X-02 and X-05 cite task 4.3 for the third room. | accepted | Annotated "(now 4.5)"; `proposal-reviews.md` stays immutable. |
| S-05 | nit | No readout scenario for a sideways key. | accepted | play-shell delta adds "Holding right alone shows a sideways steer"; task 4.3 tests it. |

## Task reviews

Task 1.1 reviewers: L1A correctness, edges and performance (`sonnet`); L1B architecture, spec, types, coverage and document integrity (`sonnet`).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| L1A-01 | minor | Explicit `undefined` on an optional entity field throws at encode, although the type allows it. | accepted (documented) | Matches the existing `separationWeight` behaviour. Domain AGENTS now says to clear a field by leaving it out; the later reducer tasks follow it. |
| L1A-02 | minor | A stored lockout of `0` and an omitted lockout hash differently. | accepted | The codec requires a positive lockout (`(0, 0.4]`), so omission is the only "no lockout". Spec, design D1, task 1.1, README and AGENTS updated; test "a zero lockout, which must be omitted". |
| L1A-03 | nit | Hash quantisation (`1e-5`) collapses steers shorter than that. | rejected | By design of the existing digest. Decode is lossless, and keyboard steers are unit length. |
| L1A-04 | nit | The lockout bound is an exact float compare. | rejected (no action) | The lockout is only set to the constant and then decreased. |
| L1A-05 | minor | The hash round-trip test refilled dropped fields from the original. | accepted | It now rebuilds from the decoded entity alone. |
| L1A-06 | minor | Nothing asserts the hash distinguishes the new fields. | accepted | Test "gives each direct field its own hash". |
| L1A-07 | nit | Boundaries and messages were untested. | accepted | Tests for `1 + 1e-6`, `-0` and exactly `0.4` accepted; `1 + 2e-6`, `0` and `0.4 + 1e-9` rejected; messages asserted; comment on the stored-mode literal. |
| L1B-01 | minor | D3 says `DirectLocomotion.ts` owns the lockout constant, but this task put it in `WorldState.ts`. | accepted | Design D1 "Shared constants": the codec and reducer share them, and `DirectLocomotion.ts` imports them. |
| L1B-02 | minor | No pinned hash of an old snapshot. | rejected | The golden suite pins pre-change digests and passes unchanged; the key-set test shows a waypoint body gains no key. |
| L1B-03 | nit | Four names for one lockout. | accepted (documented) | Domain AGENTS says `portalHopCooldownSeconds` holds the portal-crossing lockout; names follow design D1. |
| L1B-04 | nit | "A zero lockout" is not a default form, and the AGENTS bullet was dense. | accepted | The bullet is split into three. |
| L1B (barrel) | — | Deferring the barrel exports to 2.1. | superseded by O-06 | The owner asked for the barrel in this task. |

Task 1.2 reviewers: L2A correctness, edges and performance (`sonnet`); L2B architecture, spec, types, coverage and document integrity (`sonnet`).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| L2A-01, L2B-02 | minor | A body that becomes direct on load keeps a stale `moving` phase and reports a spurious `Blocked`. | accepted | `loadFromSlot` idles such bodies through the domain's `set_cognitive_phase` reset; the coordinator test asserts `idle`. |
| L2A-02 | minor | A rejected path for a direct body still marked a locomotion interrupt. | accepted | `dispatchEffects` skips direct bodies when marking interrupts. |
| L2A-03 | nit | A `-0` steer might hash differently after a round trip. | rejected | Canonical JSON writes `-0` as `0`, so the encoded snapshot and the hash agree; the codec boundary test accepts `-0`. |
| L2A-04 | nit | Each steer change records a telemetry entry under the default category. | rejected | The session dispatches only on change (task 3.2), and the browser log is capped at `2048`; analog input is future work. |
| L2A-05 | nit | Why base characters rather than resolved ones? | accepted | Comment on `reconcileLocomotionModes`: legacy resolution changes drives only. |
| L2A (gaps) | nit | A steer on a timed phase, and a coordinator unknown-entity steer. | accepted in part | Test "leaves a timed phase running"; the unknown-entity rejection is covered by the reducer suite. |
| L2B-01 | major | The coordinator save test does not cover the lockout, silently. | accepted | Nothing can set a lockout before task 2.2. The test says so, the codec suite round-trips a stored lockout, and task 2.2 gains a coordinator-produced lockout save test. |
| L2B-03 | minor | The tests guides do not list the new suites. | accepted | `tests/README.md` and `tests/AGENTS.md` updated. |
| L2B-04 | minor | Entities without a blueprint keep their saved mode, unstated. | accepted | The application AGENTS and code comment say so. |
| L2B-05 | nit | The rejection table chose the entity id by label. | accepted | The entity id is a table column. |

Task 2.1 reviewers: T2.1-COR correctness, edges and performance (`gpt-5.6-sol`); L21B architecture, spec, types, coverage and document integrity (`gpt-5.6-sol`). Both reviewers independently inspected the implementation and returned to verify their findings after correction.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| T2.1-COR-01 | major | A curved blocker used the attempted endpoint's radial normal, so an oblique circle/disc move stuck instead of sliding. | fixed | Tangent projection uses the current/contact normal; circle and body-disc regressions prove progress and confinement. |
| T2.1-COR-02, L21B-05 | major/minor | Independent direct proposals could finish inside `0.44` m; a sequential correction would contradict D3 and give sorted ids priority. | fixed | All bodies propose against the sub-step snapshot; swept relative-motion conflicts symmetrically restore both positions while retaining yaw. D3 and the guides record that rule. |
| T2.1-COR-03, L21B-06 | major/minor | Endpoint-only time sub-steps could tunnel at a schema-valid high speed, while dropping the whole component could freeze short of contact. | fixed | Complete swept clearances reject crossings, and a fixed-iteration time-of-impact search keeps the longest legal X, Z or tangent prefix. The `100 m/s` test reaches contact without tunnelling. |
| T2.1-COR-04, T2.1-COR-05, L21B-03 | minor | Footprint/hinge tests could pass without progress, every portal state, leaf orientation or the sign of hinge yaw. | fixed | Contact assertions have lower bounds; the offset asymmetric leaf distinguishes `closed`, `barred`, `ajar`, `open` and positive hinge rotation. |
| T2.1-COR-06 | major | Two fast direct bodies could cross at mid-step and finish safely apart because only final separation was checked. | fixed | Pair conflicts use the relative-motion segment's minimum separation; the perpendicular `120 m/s` regression restores both starts and emits no `directSteps`. |
| T2.1-DOC-01 | minor | D3/D4 and shipped guides described the superseded endpoint and collision-order algorithms. | fixed | Design and domain guides now record swept confinement, contact clipping/normals and symmetric proposal rollback. |
| L21B-01 | major | Moving the yaw helper changed waypoint exact-reversal behavior. | fixed | The public helper retains the old signed tie; direct walking uses a separate increasing-yaw tie. Waypoint `+π` and `−π` regressions pin compatibility. |
| L21B-02 | minor | Motion and positive time at or below internal collision epsilons were silently discarded. | fixed | Time uses exact positive remainder and movement uses exact zero; a small positive steer/time test observes state and `directSteps`. |
| L21B-04 | minor | Test README and AGENTS omitted the new suite and its ownership. | fixed | Both test guides list `DirectLocomotion.test.ts`, its responsibilities and the progress-plus-confinement assertion rule. |
| L21B-07 | minor | Symmetric rollback promised to retain facing and omit movement events, but tests asserted only position. | fixed | The head-on test pins both yaws under reversed insertion order and omitted `directSteps`. |

## Task 2.2 review dispositions

Independent reviewers: T22C correctness/edges/performance and T22A architecture/spec/types/coverage, both `gpt-5.6-sol` at high reasoning. The briefs included document fidelity and coherence respectively. Findings were independently checked against source before fixes; verification and G1–G6 are retained in [task-evidence.md](task-evidence.md).

| ID | Severity/type | Trigger and claim | Disposition / owner / fix evidence |
| --- | --- | --- | --- |
| T22A-001 | minor, documentation coherence | The new portal-test paragraph appeared under Storage regression tests, misleading cold agents. | fixed by primary; own Direct locomotion tests heading now precedes it, original storage heading/prose retained. Architecture reviewer independently confirmed closure and clean diff. |
| T22C-01 | minor, consumer logic | A moving destination blocker can clear within one integration/tick, leaving an earlier refusal alongside a successful crossing for the same body/portal. A session could show stale landing_blocked after changing room. | fixed by primary; success removes matching earlier result refusals in the domain and tick aggregation while telemetry retains attempt history. Moving-blocker regressions pass in both suites. Correctness reviewer independently closed on the refreshed diff and 26 focused tests. |
| T22C-02 | minor, performance/document fidelity | Every integration copied/sorted links even with no active direct body, despite setup already sorting them. | fixed by primary; hot-path copy/sort removed, ordered setup-owned input documented in options and domain guides. Correctness reviewer independently closed. |
| T22C-DOC | minor, documentation completeness | The newly added optional aggregated tick event arrays were absent from shipped guidance and test ownership notes. | fixed by primary; application and test guides describe event arrays and superseded-refusal semantics. Correctness reviewer independently closed against current README/AGENTS. |

Primary consumer inspection also added optional aggregated events to `SimulationTickResult`: the later session status consumer needs refusals after `tick`, which previously exposed only teleport ids. Tests assert both arrays; architecture reviewer verified the refreshed trace. This stays within the planned coordinator file.

## Task 3.1 review recovery and dispositions

The original independent slots, `/root/task_3_1_correctness` and `/root/task_3_1_architecture`, were launched on `gpt-5.6-sol` at high reasoning with distinct task/document lenses. The daemon restart removed both before a result was retained; recovery listed only `/root`. The primary initially used the exhausted-chain fallback. The owner then explicitly requested fresh independent reviews; both reruns completed successfully and supersede that fallback as the checkpoint's review evidence.

- **Correctness/edges/performance and document fidelity fallback:** checked floor centre/inset, scale-before-rotation, pivot and hinge signs, enclosing radii, missing shapes, input ownership and setup-only allocation. Prior guidance is retained except the explicitly superseded pending-builder status. No runtime defect found; T31P-01 below tightens test evidence.
- **Architecture/spec/types/coverage and document coherence fallback:** checked inward imports, public exports, three-source-file scope, compatibility with the coordinator's structural geometry input, all seven shape scenarios, no raw-JSON validation claim, explicit pending session/browser consumers and overhead gap, canonical document placement and unchanged roadmap/design status. No architecture or document blocker found. These are primary judgments, not independent reviews.

**Independent rerun — correctness:** `/root/task_3_1_correctness_rerun`, `gpt-5.6-sol`, high reasoning: PASS, no T31C findings. Independently checked floors, scale/yaw/hinge transforms, enclosing mesh radii, parsed-input boundaries, missing-shape containment, input ownership, setup cost and document fidelity. Focused suites passed 2 files/34 tests (466 ms observed, no reference-hardware claim). No prior guidance loss or leaked live change citation found.

**Independent rerun — architecture:** `/root/task_3_1_architecture_rerun`, `gpt-5.6-sol`, high reasoning: PASS, no T31A findings. Independently checked layer/type boundaries, three-source-file scope, coordinator/session API compatibility, task-local consumer traces, all seven shape scenarios and document coherence. Focused suites passed 2 files/34 tests, diff check and defect reconciliation passed (24 active/58 resolved). Independently closed T31P-01. Browser wiring and target-hardware measurements remain correctly unverified.

| ID | Severity/type | Claim and trigger | Disposition / owner / evidence |
| --- | --- | --- | --- |
| T31P-01 | minor, test coverage | The transformed-box test derived the comparison yaw from the emitted blocker, so a wrong emitted yaw could pass the corner comparison. | fixed by primary; explicit authored-yaw and world-pivot assertions accompany the Three.js transform comparison. Focused suites pass 2 files/34 tests. Initially lacked independent evidence after the restart; independently verified and closed by the owner-requested architecture rerun. |

## Task 3.2 review dispositions

Task 3.2 reviewers: L32A correctness, edges and performance (`sonnet`); L32B architecture, spec, types, coverage and document integrity (`sonnet`). Both ran independently in Claude Code (Claude list step 1, first run, no fallback).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| L32A-01 | major | The builder throws for a stage whose space the registry lacks, so a launch the session used to tolerate now fails. | accepted | `PlaySession` filters stages to registered spaces before building geometry; test "tolerates a stage for a space the registry lacks". |
| L32A-02, L32B-04 | minor | `landing_blocked` stays set after the condition ends. | accepted | A frame without a refusal clears it to `ready`; the refusal test asserts the clear. |
| L32A-03 | minor | A flipped turn, or a steer becoming a turn, stands the body for the `0.1` s grace. | accepted (documented) | Intended by the grace (chord releases must not spin); the application README says the body stands while a new or flipped turn waits. |
| L32A-04, L32B-08 | minor | One long frame satisfies the turn grace at once. | accepted | Each frame adds at most `1/30` s; test "does not let one long frame satisfy the turn grace". Paused frames are by contract empty input from the page. |
| L32A-05, L32B-09 | nit | The rejected-steer memory outlives a matching input. | accepted | Cleared whenever the input matches the body again. |
| L32A-06 | nit | Per-frame allocation. | rejected (no action) | `JSON.stringify` runs only when a dispatch is needed; the rest is a small tuple. |
| L32A-07 | minor | Weak or missing tests: turn flip, steer interrupt, post-dispatch state, same-id focus, shape warnings, unregistered stage. | accepted | Tests "restarts the grace when the turn flips or a steer interrupts it", post-dispatch `directSteer`, same-id focus keeps the steer, coordinator `missing_shape` telemetry, the unregistered-stage test. A missing shape cannot reach the builder through `PlaySession`, because `assertLaunchShapes` throws first, so forwarding is covered at the coordinator. |
| L32B-01 | major | The "paused, lab mode or warming" test covered pause only. | accepted | Parameterised over pause and lab mode. Warming is a page state; it is covered by task 4.1's chained page test. |
| L32B-02 | major | The camera-cut test could pass vacuously and did not prove no blend. | accepted | It now requires both render frames, asserts the crossing frame looks at the body, and asserts the previous room frame's look-at is more than `1` m away, so an eased camera would fail. |
| L32B-03 | minor | The application README still said nothing consumes the steer. | accepted | It now says `PlaySession.frame` consumes it. |
| L32B-05 | minor | The `shapeWarnings` telemetry path was untested. | accepted | Coordinator test "records each unresolved shape as a missing_shape warning". |
| L32B-06 | minor | Three source files where the task lists one. | accepted (recorded) | `SimulationCoordinator.ts` gains the optional `shapeWarnings` field (`PlaySession` has no telemetry port, and D7 requires the warnings be recorded); `index.ts` exports `PlayFrameSteer` and `DIRECT_TURN_GRACE_SECONDS` for the page. Three files, within the cap; recorded in task evidence. |
| L32B-07 | minor | The tests guides did not mention `directDoorSession`. | accepted | `tests/README.md` and `tests/AGENTS.md` updated. |
| L32B-10 | nit | A hard-coded walk speed in a test. | accepted | Derived from the fixture body. |

## Task 4.1 review dispositions

Task 4.1 reviewers: L41A correctness, edges and performance (`sonnet`); L41B architecture, spec, types, coverage and document integrity (`sonnet`). Both ran independently in Claude Code (Claude list step 1, first run).

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| L41A-01 | minor | A key still held through a context menu stays released until pressed again. | accepted (documented) | A fail-safe matching the Meta rule; interfaces AGENTS says so. |
| L41A-02 | minor | No automated test covers `browserMain` passing the steer. | rejected | `browserMain` needs WebGL. The chain test uses the real `createPlayInput` and session; the page wiring is checked by task 4.2's manual key-to-body run on the reference Mac. |
| L41A-03 | nit | Paused and lab cases stand still anyway; only the cleared steer proves anything. | rejected (no action) | The test asserts the cleared steer; the warming case proves position. |
| L41A-04 | nit | A late keyup after the context menu is unasserted. | accepted | The context-menu test dispatches the late keyup and asserts nothing is held. |
| L41B-01 | minor | `DESIGN_NOTES.md` Input and walk's release list lacks the context menu. | deferred to task 5.1 | Task 5.1 rewrites that shipped line; recorded in the 4.1 evidence. |
| L41B-02 | nit | `tests/AGENTS.md` does not say `PlayInput.test.ts` uses `directDoorSession`. | accepted | Added. |
| L41B-03 | nit | The mode toggle in the stand-still cases needed a comment. | accepted | Comment added. |
| L41B-04 | nit | `playInput.ts` README entry and the page seam. | rejected (no action) | The `browserMain` entry covers it, as the reviewer notes. |

## Task 4.2 review dispositions

Task 4.2 reviewers: L42A correctness, edges and performance (`sonnet`); L42B architecture, spec, types, coverage and document integrity (`sonnet`). Both ran independently in Claude Code (Claude list step 1, first run). L42A re-derived every leaf span and clearance with the real builder and traced the key walk.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| L42A-01, L42B-01 | minor | The shared-door test used a throwaway coordinator and did not exercise the pointer path. | accepted | The test uses the walk's own session and coordinator, clicks the chambers leaf through the real `createPlayInput` portal binding (`open` → `ajar`), and picks it in the stage lab and inspector mirror. The launch acceptance is the session's construction with both stages. No source fix was needed. |
| L42A-02 | nit | Only the ajar clearance guarded the rotation sense. | accepted | An explicit assertion that the ajar yard leaf's centre lies toward `−Z`. |
| L42A-03 | nit | The yard walker's path ends at the threshold, short of the moved door. | rejected (no action) | Cosmetic; waypoint bodies hop at the threshold, and landing fallbacks cover an occupied threshold. |
| L42B-02 | minor | The closed and barred test passed even if the body never moved. | accepted | A lower bound shows the body reached the leaf; the stop is derived from `DIRECT_BODY_RADIUS_METERS`. |
| L42B-03 | minor | Earlier evidence said the browser trace closes in 4.2, but 4.2 owes no manual run. | accepted | The 4.2 evidence records that the browser G1 trace and the `browserMain` line are proved by the record-hall content task's manual run (task 4.5 after the compass-steer insert). |
| L42B-04 | minor | Root and interfaces docs still implied the operative is click-moved. | accepted | Root README, interfaces README and AGENTS say waypoint commands and floor clicks move waypoint bodies only and the operative is walked with the keys. |
| L42B-05 | nit | `tests/README.md` did not mention the new starter-hold coverage. | accepted | Added. |
| L42B-06 | nit | The test helper re-implements the rotation; an import out of order. | accepted in part | The key walks and the ajar-centre assertion corroborate the sense; the import order is fixed. |

## Task 4.3 review dispositions

Task 4.3 reviewers: L43A correctness, edges and performance (`sonnet`); L43B architecture, spec, types, coverage and document integrity (`sonnet`). Both ran independently in Claude Code (Claude list step 1, first run). Neither found an issue. L43A traced the stale-turn clear, the rejected-steer key, chord releases and the no-yaw latch; L43B mapped every 4.3 scenario to a test and found no live turn wording in the guides. L43B's unfiled nit (the A/D walk test counts 29 and 31 frames because the first frame has no yaw to latch) is explained by the test's comment and needs no change.

## Task 4.4 review dispositions

Task 4.4 reviewers: correctness, logic, edges, performance and document fidelity (`gpt-5.6-sol`, high); architecture, spec, types, coverage and document coherence (`gpt-5.6-sol`, high). Both ran independently in Codex. Both PASS with no findings. The correctness reviewer confirmed the strict snapshot rejection, unchanged steer validation, no-steer behavior and unchanged deterministic collision/portal paths. The architecture reviewer confirmed all seven approved source files, no outward domain dependency, complete requested coverage and accurate shipped guidance. No finding IDs were created; both judgments and their scope are retained in [task-evidence.md](task-evidence.md#44-retire-turn-in-place-from-the-domain).

## Task 4.5 review dispositions

Task 4.5 reviewers: L45A correctness, logic, edges and performance (`gpt-5.6-sol`, high); L45B architecture, spec, types, coverage and document coherence (`gpt-5.6-sol`, high). Both ran independently in Codex.

| ID | Sev | Claim | Disposition | Fix reference / rationale |
| --- | --- | --- | --- | --- |
| L45A-01, L45B-01 | major | Current player-view readability and a successful portal crossing were not demonstrated. | accepted in part; crossing remains unverified | The owner reviewed the normal-camera capture and accepted the doorway cues as clear enough. The automated key route did not move or cross, so no crossing is claimed; that manual movement limitation remains in [measurements.md](measurements.md). |
| L45A-02, L45B-04 | minor | A failure while building the overlay could retain the graph lease and a partial overlay lease. | accepted | `createCollisionFootprintOverlay` rolls back its lease on failure; the residency builder disposes the already-built scene graph and sweeps cache resources before rethrowing. Added a partial-overlay rollback test. |
| L45B-02 | minor | Tests did not cover toggle-off, leaving lab mode, or the browser visibility predicate. | accepted | `PlayInput.test.ts` checks toggle-off and unpaused refusal; `CollisionFootprintOverlay.test.ts` covers the four lab-mode/toggle combinations used by `browserMain`. |
| L45B-03 | minor | Evidence counts and content docs were stale after jambs and the overlay were added. | accepted | Updated task evidence, measurements and the content README to distinguish six clutter props from twelve jambs and to record the latest focused/full checks. |
| L45B-05 | minor | Design context mixed the proposal-era baseline with later task 4.5 content. | accepted | Renamed it `Proposal baseline` and linked delivered task results to `task-evidence.md`. |

## Task 5.1 delivery reviews

### Adversarial — GPT-6.2-Astra

The owner approved using the available model in place of the pinned Codex reviewer slug for this closeout. The independent reviewer reported two verified hang risks:

| ID | Sev | Claim | Disposition | Fix/evidence |
| --- | --- | --- | --- | --- |
| F51-ADV-01 | major | Repeated-subtraction angle normalization may never terminate for large finite headings; naive modulo reduction can also lose the commanded turn direction or increment. | fixed; independently closed | Bounded trig reduction occurs before turn subtraction, preserving in-range signed ±π values; normal headings use a fast path. Regressions cover large-heading left/right turns and waypoint reversal at both signs of π. Adversarial reviewer reran both focused suites: 40/40 pass. |
| F51-ADV-02 | moderate | A sufficiently large finite `dtSeconds` can leave the sub-step remainder unchanged and stall direct integration indefinitely. | fixed; independently closed | Added a one-second direct integration budget and `RangeError` before direct sub-stepping; added a boundary regression. Adversarial reviewer reran both focused suites: 40/40 pass. |

The same reviewer independently verified `IN05D-CTXMENU-01`'s context-menu listener and 27-test suite; the two unrelated direct-integration findings were then raised in the same review. Follow-up confirmed both code findings closed, including signed `±π` waypoint turns and large-heading left/right turns.

### Architecture/adherence — GPT-6 Luna

| ID | Sev | Claim | Disposition | Fix/evidence |
| --- | --- | --- | --- | --- |
| F51-ARCH-01 | minor | The play-shell summary still described direct locomotion as planned and page clicks as its future replacement. | fixed; independently closed | Updated the session summary in `DESIGN_NOTES.md`; direct locomotion is shipped, proximity use remains planned. |
| F51-ARCH-02 | minor | The one-second direct-step budget was absent from the public API and domain guides. | fixed; independently closed | Updated `stepKinematics` JSDoc plus domain README/AGENTS with the condition and split-call instruction. |

The architecture reviewer confirmed no layer-boundary, type-safety or scenario-matrix issue and closed the JSDoc finding after follow-up.

### Performance — GPT-6 Luna

PASS after follow-up. The one-second cap bounds calls to 60 direct sub-steps; per-step work still scales with active direct bodies and blockers. A fast path preserves normal-angle cost, and out-of-range headings are reduced before turn math. No target-machine measurement exists and no 60 FPS claim is made. The initial documentation observation is resolved under F51-ARCH-02.

### Testing — GPT-6 Luna

| ID | Sev | Claim | Disposition | Fix/evidence |
| --- | --- | --- | --- | --- |
| F51-G6-01 | moderate | The newly bounded direct-step contract had no delta-spec scenario or matrix row. | fixed; independently closed | Added the one-second rejection scenario and mapped the named steer/lockout regressions. The reviewer matched all 133 scenarios across the four delta specs with no missing entries. |

### Logic/simulation integrity — GPT-6 Luna

| ID | Sev | Claim | Disposition | Fix/evidence |
| --- | --- | --- | --- | --- |
| F51-LOGIC-01 | minor | The over-budget guard also applies to portal-lockout-only direct bodies, but the scenario and test covered only active steer. | fixed; independently closed | Expanded the scenario to steer or portal lockout and added the lockout-only boundary assertion. The reviewer reran four focused suites: 96 tests passed. |

### Design coherence — GPT-6 Luna

| ID | Sev | Claim | Disposition | Fix/evidence |
| --- | --- | --- | --- | --- |
| F51-DESIGN-01 | minor | The roadmap still said `applyInputFrame` returned a steer and turn, contrary to O-07 and task 4.4. | fixed; independently closed | Corrected the roadmap to dispatch the steer only. Follow-up found no remaining issue with O-02/O-03/O-07, shipped status or downstream ordering. |

The owner authorized using currently available reviewer models. Review counts are six independent judgments across the required dimensions: adversarial used `gpt-6.2-astra`; the other five used `gpt-6-luna`. Follow-up checks verified fixes and did not replace independent initial reports.

### Task checkpoint reviews

- Correctness, logic, edges and performance: `gpt-6-luna`, PASS, no findings; independently checked large-yaw left/right turns, both `±π` waypoint directions, steer and lockout-only budget rejection, and reran the two focused domain suites (40 tests).
- Architecture, spec, types, coverage and document integrity: `gpt-6-luna`, PASS, no findings; independently checked the bounded-step contract across code/spec/guides/tests/matrix, all 133 scenario headings, final six-review manifest and defect evidence references.

## Owner decisions

| ID | Decision | Recorded in |
| --- | --- | --- |
| O-01 | The larger change is fine: four runtime layers and nine tasks (2026-12-01). | proposal Impact, tasks preamble |
| O-02 | A crossing lands in the room on the far side of the door; the door waypoint is fine, as long as the room transition has visibly occurred (2026-12-01). | design D6, spec crossing requirement |
| O-03 | Ajar crossing by the portal rule is fine for now; a "player opens door" animation may be asked for later (2026-12-01). | proposal non-goals, design D8 |
| O-04 | For testing, add a third room with an ajar door from the second room, a closed door at the opposite ends of rooms 1 and 3, props in each room for navigation and collision testing, and another NPC in room 3 (2026-12-01). Clarified: the closed doors are one portal joining the yard and the hall (a loop). | proposal What Changes, design D10, task 4.3, starter-hold delta |
| O-05 | The room 3 NPC stands idle (2026-12-01). | design D10 |
| O-06 | Task 1.1 may touch a fourth source file, `src/domain/index.ts`, to export the new symbols now (2026-12-01). | task 1.1 |
| O-07 | After walking the 4.2 build: the yaw-and-turn controls are hard to steer; change to compass movement, where `W`, `S`, `A` and `D` move the character in that direction and adjacent keys sum to a diagonal. Research the industry standard and insert tasks into this change (2026-12-02). Agreed plan: compass steer in the input and session, the domain turn removed, and a faster operative facing; `A` or `D` alone walks sideways. Task 4.4 may touch up to seven source files: "leave 4.4 as-is, im fine with it being slightly larger" (2026-12-02). | proposal What Changes, design D11, tasks 4.3–4.5, player-input, play-shell and direct-locomotion deltas |
