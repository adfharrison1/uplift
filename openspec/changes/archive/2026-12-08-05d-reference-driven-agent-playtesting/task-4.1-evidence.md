# Task 4.1 — look library home and checks

Implementation is uncommitted, with the task checkbox open for owner approval. The new canonical index is `design/look/entries.yaml`, containing only `entries: []`. This task records no art-style preference and changes no runtime renderer or game behavior.

## Scope and consumer trace

- `design/look-library.md` defines purpose, owner-only records, exact wording, scoped preference versus requirement, bundle attribution, visual conditions, field meanings, assets, supersession, retention and the empty current index. The owner's earlier viewing-condition answer `no preference` is retained; the layout dry run is explicitly excluded from art picks.
- `tests/architecture/playtest_tooling.test.ts` reads actual library YAML and files during ordinary architecture/full verification. It validates required fields/enums, owner letters, shuffle mapping, one-variable rounds, supersession relationships, confined capture/crop/patch references, signatures and individual/whole-tree caps. Synthetic temporary fixture libraries verify positive and rejected outcomes. Stable variant ids match the shipped judge draft's shuffle; converting a scratch draft to a complete canonical record remains an explicit reviewed step.
- `tests/architecture/docs_truth.test.ts` adds the already-discovered design files to the root-guide link inventory. This supports the task's required root library link through the existing missing-link validator.
- Design/root/tests guides and DESIGN_NOTES navigation identify the new home. The roadmap gains only the approved parked `art-surface-bake-pipeline` row, with the exact trigger `the owner's base-look pick favours textured or baked surfaces`.

Actual consumer: root README link → look-library guide → empty canonical YAML → architecture validator → normal verification result. Fixture consumers finish at parsed record/file validation, including retained owner-word CRLF readback. No real owner look-entry consumer exists yet; the pilot is later work.

## Commands and measured results

- `npx vitest run tests/architecture/`: 5 files / 46 tests passed, 6.66 s observed after the complete fixture set.
- `npm run roadmap:next -- --json`: validated, current change active, next null, blocked empty.
- Initial architecture verification caught the omitted nested-design path in the existing root-link inventory; the inventory extension above fixed that integration, preserving the validator and its assertions.
- `npm run verify`: PASS for format (6,219 ms), lint (21,297 ms), types (4,192 ms) and full test run (58,670 ms).
- `npm run defects -- reconcile --check`: ok, 25 active / 59 resolved.
- `git diff --check`: clean.
- `npm run apply:checkpoint -- 05d-reference-driven-agent-playtesting 4.1`: next task 4.1; required subject `feat(design): add the owner look library and its checks`.

These are observations, not wall-clock assertions. Verification needs no browser, image decoder, GPU, cloud inference or external keys. The library scan runs once in development verification, outside every game hot path; it scans file metadata once, caches referenced asset checks and visits each supersession link once. The real index is empty. Maximum-entry-count timing on the reference machine is unmeasured; no 60 FPS or maximum-size throughput claim is made.

## Document integrity and no-loss map

| Existing material | Result |
| --- | --- |
| Original design README first paragraph and table-of-record paragraph | Retained verbatim; owner-directed records and library navigation appended. |
| DESIGN_NOTES Where-facts-live and Status tables | All old rows retained; owner-preference authority and the partial library feature row added. |
| Existing Parked entries paragraph | Every old id, example and sentence retained; the art-surface parked id added before the existing ending/handoff sentence. |
| Root README output sentence naming a future library | Same owner-picks-only rule retained; absent-library status replaced by the real guide link. |
| Existing tests README/AGENTS | Retained; new check capability and manual-evidence limits appended. |
| Owner pillars/rules, design dispositions and notes/inbox.md | Unchanged; no new aesthetic decision or processed inbox entry. |

Before/after word counts: DESIGN_NOTES 17,904→17,951; design README 54→95; tests README 2,057→2,110; tests AGENTS 2,238→2,303; root README 3,826→3,829. New guide: 962 words. Root AGENTS stays 1,049; config context unchanged. The larger accepted DESIGN_NOTES baseline is retained rather than cut toward its aspirational target. Status index, fact owner, design navigation and parked row/list are updated; dispositions are checked unchanged. [Paired review record](task-4.1-reviews.md) records fidelity/coherence adjudication and unavailable independent reviewers.

## G1–G6 and scenarios

| Gate | Evidence and result |
| --- | --- |
| G1 consumer | Real empty repository library plus complete temporary entry → YAML schema/file validator → actual architecture test result; root README library link resolves through the existing documentation consumer. No art pick is invented. |
| G2 trust | Named axes: malformed YAML/fields, absent or none owner pick, empty words, shuffled identities, path traversal and links, unsupported signatures and over-budget files. Real temp-file fixtures reject each, naming the entry for entry-specific failures. |
| G3 cost | Verification-only, metadata tree walk plus bounded capture reads and cached references; linear visited-set supersession walk. No runtime work. Observed full architecture timing above; maximum-scale performance unverified. |
| G4 containment | Read-only validation; malformed or missing input returns diagnostic issues and cannot alter owner records/assets. Symlink fixtures demonstrate rejected roots/index/assets without following targets; all fixture roots are removed after each test. |
| G5 findings | Integration inventory issue and reviewer availability have explicit dispositions in the paired record; no new runtime defect or ledger transition. Checked reconciliation result is recorded at the final checkpoint. |
| G6 traceability | Entry contents → complete fixture and required-field/readings refusals; missing capture/patch → parameterized tests; oversized capture/tree → budget fixture; empty words/unknown status/none pick/calendar date → invalid-field cases; shuffle/owner letter → mapping cases; confinement/crops/signatures → path cases; retained replacement and cycles → supersession fixtures; canonical empty library → repository test. Owner-word provenance, semantic supersession permission, decoding and patch replay are explicit manual limits, deferred until actual entries. |

## Review and final checkpoint

Both task-review model launches failed as unavailable. Primary adjudication used the canonical exhaustion exception; neither independent slot is represented as a pass. Full verification, architecture tests, roadmap validation and checked reconciliation passed. Only owner commit approval remains pending. No staging, commit or task-completion mark has occurred.
