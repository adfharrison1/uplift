# Delivery reviews: reference-driven agent playtesting

Six independent, read-only delivery reviews of `d726fc2^..0bff8d9`, run on 8 Dec 2026 on `sonnet` (Claude list step 1, no fallback). Each reviewer saw only its own brief and the repository; none saw another's report. Findings were checked against the code before disposition; fixes landed in `99a20af`, `fix(playtest): address delivery review findings`. Every disposition is in `finding-inventory.md`, section "Delivery reviews (8 Dec 2026)". This file is frozen once committed.

## Adversarial

- **Brief:** malformed inputs, edges, races, G2 trust boundaries and G4 failure containment across the contract and every playtest script.
- **Verdict:** passed; no blockers or majors.
- **Checked sound:** a production `vite build` contains no contract; cursor decoding, limit coercion, frozen cloned output, contained port and load failures; run-owned process cleanup with PID-reuse checks and named sessions; request blocking before navigation; HUD pass-through restored in `finally`; analyse and media confinement, whitelists and atomic writes; judge-sheet escaping, CSP, seed-first writes and digest binding.
- **Findings:** seven minor and six nits. Fixed: hostile contract requests (D-ADV-01), masked launch error (D-ADV-03), media output-folder race (D-ADV-04). Parked: `RDAP-PORT-RACE-01`, `RDAP-MEDIA-SIGNAL-01`. The rest were accepted with reasons.

## Architecture and adherence

- **Brief:** layer rules, zero `any`, content ids, spec behaviour, section guides, skill placement, citation rule and recorded design divergence.
- **Verdict:** passed; no blockers or majors. Typecheck, the architecture suite (66 tests) and strict validation pass.
- **Findings:** one minor, a snapshot citing the change id (fixed), and one nit, the Claude skill link (confirmed a symbolic link).

## Performance

- **Brief:** G3 allocation and cloning, scaling, the 2019 Intel i7 target, and measured verification timing.
- **Verdict:** passed; no blockers or majors. The new suites add about 2–3 s; `windowStats` sorts reused scratch at most every 250 ms; production pays nothing.
- **Findings:** three minor and two nits, all accepted. The "zero per frame" claim and two caveats are corrected in the inventory: a few small allocations per frame in development builds, headless `props()` timings, and vsync-locked frame medians.

## Testing

- **Brief:** G6 coverage, determinism, suite speed and consumer-level assertions; at least 15 regression mutations.
- **Verdict:** passed; no blockers. All 16 sampled mutations would be caught; temp folders are cleaned; no network, GPU or browser in verify.
- **Findings:** the one claimed major (no pose-drift test) was rejected: `refuses %s sidecars before publishing a sheet` covers it, and a within-tolerance case was added. HUD-hiding assertion added (fixed). Other points accepted.

## Logic and simulation integrity

- **Brief:** maths and bitwise correctness, reducer purity, state invariants and end-to-end consumers (G1).
- **Verdict:** passed; no blockers or majors. Footprint placement matches the old movement limits; transforms, clearances, walk directions, crossing rules, frame statistics, the shuffle and the colour maths were checked; every tool's output reaches its consumer.
- **Findings:** two minor and two nits. Parked: `RDAP-PROBE-CONTACT-01`. The rest were accepted.

## Design coherence

- **Brief:** owner wording, the pillars and rules spine, design notes, roadmap and future integration.
- **Verdict:** passed after fixes. Owner words are byte-exact and never upgraded to direction; the look library is empty.
- **Findings:** two majors, both fixed: the inbox entry gets a dated agent note with the owner's verbatim non-endorsement, and the look-library status no longer names this change as owner of planned entries. Two minors fixed (stage-paint status note, snapshot index line). One minor and one nit accepted.
