# Task evidence

## 2.1 Walking, facing, sliding and blocking

**Scope.** Added the pure direct-locomotion geometry and integrator, connected it after waypoint kinematics, exported its public domain contract, added focused domain and compatibility tests, and updated the live D3/D4 design plus domain/test guides. Portal crossing, application geometry construction and the playable input consumer remain in their later tasks.

**Verification.** The task command `npx vitest run tests/unit/domain tests/golden` passed 18 files and 225 tests. Focused correction runs passed `DirectLocomotion.test.ts` and `Kinematics.test.ts` (38 tests). `npm run verify` and `npm run defects -- reconcile --check` are rerun for the approval checkpoint; their final results belong in the approval package rather than duplicated as raw logs here.

**Independent reviews.** T2.1-COR (correctness, edge cases and performance) and L21B (architecture, spec, types, coverage and document integrity) ran independently on `gpt-5.6-sol`. Their stable findings and final dispositions are retained in [finding-inventory.md](finding-inventory.md). All verified findings were fixed and returned to the originating slot for closure.

### G1–G6

- **G1 Consumer trace — unverified downstream consumer.** `stepKinematics` calls `stepDirectLocomotion`, returns the updated world and optional `directSteps`, and the focused tests consume both. The application geometry builder, session dispatch and player-visible browser consumer are deliberately later tasks; the change plan closes the playable trace when the operative becomes direct.
- **G2 Trust boundary — verified for task inputs.** Schema-valid high speeds cannot tunnel through floor, disc, circle or oriented-rectangle limits because candidate legality covers the swept segment and clips to contact. Simultaneous direct bodies use swept relative motion. Geometry is trusted domain input; validation/warning of stage-derived geometry belongs to the later application builder.
- **G3 Hot-path cost — unverified on target hardware.** Work is deterministic over fixed time sub-steps, direct bodies, resident bodies and blockers; blocked components add a bounded 48-iteration contact search, and pair conflict checks are quadratic in the number of simultaneously steered direct bodies. No 2019 Intel MacBook Pro measurement was obtained. Reviewer probes found no immediate budget blocker, but they are not target-hardware evidence.
- **G4 Failure containment — verified in task scope.** Paused and missing-floor steps do not translate; high-speed candidates stop at contact; existing overlaps can move outward or tangent but not initially deeper; symmetric body conflicts restore positions while retaining facing; inputs remain immutable. Malformed stage-derived geometry is outside this task's trusted boundary.
- **G5 Defect reconciliation — verified.** Every task-review finding is retained with a disposition in `finding-inventory.md`; checked ledger reconciliation passes at the approval checkpoint. No runtime ledger defect is owned by task 2.1.
- **G6 Scenario traceability — verified for task 2.1, downstream scenario pending.** Walking, proportional steer, facing/reversal, turning, release, pause, distance reporting, swept high-speed confinement, floor/straight/angled/curved sliding, body/box/circle/hinge blocking, overlap escape, simultaneous-body conflicts, missing geometry and waypoint/hash compatibility are asserted in the two focused suites. Browser key-to-body behavior remains explicitly unverified until its later task.

**Limits.** No hardware FPS claim is made. The current task supplies no floor geometry in the shipped application, so a direct body can turn but cannot yet translate through the browser. `directSteps` is produced but has no footsteps/noticing consumer yet.
