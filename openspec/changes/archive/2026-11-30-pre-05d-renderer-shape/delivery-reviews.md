# Delivery reviews (task 8.1)

Six independent delivery reviews of commits `b39e52e`..`0d1473c` plus the closing package, run in one wave in Claude Code on `sonnet` (Claude list step 1, first run, no fallback). Each reviewer was read-only, had its own brief and did not see another's report. Every reviewer returned **passed**. Each finding's disposition and fix reference is in `finding-inventory.md` under "Delivery reviews (task 8.1)".

## D1 — adversarial

- **Reviewer:** `claude-sonnet-delivery-adversarial`
- **Brief:** malformed inputs, races and async ordering, G2 trust boundaries (library parsing, prototype keys, launch error text) and G4 containment (build, warm-up, release, sweep and body failures, context loss, released graphs and leases).
- **Findings:** D1-01 minor (failed build leaves the old room drawn); D1-02 minor (timeout status sticky); D1-03 nit (settle-callback throw unhandled); D1-04 nit (focus catch label); D1-05 nit (renderer reads raw library); D1-06 nit (miss-list ids unbounded). Probes of `ShapeLibrarySchema`: own `__proto__` rejected, `constructor` key resolves by `Object.hasOwn`, arrays and `null` rejected, long keys bounded by the session.
- **Verdict:** passed.

## D2 — architecture and adherence

- **Reviewer:** `claude-sonnet-delivery-architecture`
- **Brief:** inward imports, zero `any`, Zod contracts, no content ids in application or domain, every delta requirement against code, design D1–D11 against shipped code, hierarchical README/AGENTS integrity and live citation policy.
- **Findings:** D2-01 minor (`tests/README.md` missing suites); D2-02 nit (boundary scan scope overstated). Architecture tests pass; imports and citations clean.
- **Verdict:** passed.

## D3 — performance

- **Reviewer:** `claude-sonnet-delivery-performance`
- **Brief:** G3 on the 2019 i7 at 60 FPS: per-frame allocation and work, room-change cost, cache growth, scaling with props, parts and bodies, whether measurements support D9, and test timing.
- **Findings:** D3-01 med (run 3 swap work not like for like); D3-02 med (hold unmeasured); D3-03 low (thin, same-program sample); D3-04 low ("no allocation" overstated); D3-05 low (builder comment overstated); D3-06 low (no body eviction, unmerged draws); D3-07 info (lazy bodies and variants outside the warm-up). 80 interface and application tests in about 0.8 s.
- **Verdict:** passed.

## D4 — testing

- **Reviewer:** `claude-sonnet-delivery-testing`
- **Brief:** G6: verify the 108-row matrix against named tests and THEN clauses, counts, gaps, determinism and suite timing.
- **Findings:** D4-01 minor (no positive draw through the frame step); D4-02 minor (release-before-build order unpinned); D4-03 nit (`setTimeout` flush); D4-04 nit (test name overstated); D4-05 nit (weak stale-id assertion); D4-06 nit (no shared-cache god-ray swap). All 126 quoted test names exist; counts 26/27/55 match; six new suites ran 77 tests in 1.11 s.
- **Verdict:** passed.

## D5 — logic and simulation integrity

- **Reviewer:** `claude-sonnet-delivery-logic`
- **Brief:** reference-count, colour, highlight, body-stamp, index, pose-filter, residency and readout invariants; simulation untouched and ticking during holds; G1 chains end at observable consumers.
- **Findings:** D5-01 low (created count is a lower bound); D5-02 low (focus catch label; raw library); D5-03 info (warm-up set excludes lazy bodies). Invariants checked sound; no domain, reducer or coordinator edits; all four G1 chains end at consumers.
- **Verdict:** passed.

## D6 — design coherence

- **Reviewer:** `claude-sonnet-delivery-design`
- **Brief:** owner wording, pillars and rules spine, `DESIGN_NOTES.md` and roadmap consistency, downstream contracts, future integration risks, and coherence of owner decisions made during apply.
- **Findings:** D6-01 minor (descriptor shape in design notes); D6-02 minor (deferred footprint, `blocksMovement` and state-variant notes); D6-03 minor (lab-JSON and loader integration); D6-04 nit (crowd extends pose-driven bodies); D6-05 nit (neighbour pre-warm trigger); D6-06 minor (owner D9 decisions in the inventory); D6-07 nit (task-count wording); D6-08 nit (task 1.2 bullet nesting); D6-09 nit (evidence caveats in G3). No owner sentence was replaced.
- **Verdict:** passed.

## Disagreements

None between reviewers. Findings left unchanged by decision (D1-03, D1-04/D5-02a, D1-05/D5-02b) keep their rationale in `finding-inventory.md`.
