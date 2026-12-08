# Task 5.2 — skill core and shared configuration

Uncommitted work for owner approval; task 5.2 remains open. The new project skill exposes study/play now and explicitly marks prototype/judge workflows, diagnostic guides, doctor/smoke/probe and complete reference validation as planned. No runtime game code or owner look entry changes.

## Scope and actual consumers

- `.agents/skills/uplift-playtest/SKILL.md` selects the narrowest requested workflow and states why; study/show are observation-only. It progressively links the delivered study/play references and configuration while naming unavailable procedures as planned.
- `references/study.md` covers full frames before crops, coarse clip sampling and revisited decision intervals, observed versus inferred mechanisms, source/hash/frame/commit/author/file-licence provenance, hardware/unassessed-quality caveats, supplied palettes and ignored regions, per-frame descriptive targets and an explicit stop. Cross-frame summaries are labelled medians of frame readings, not reconstructed pooled pixel quantiles.
- `references/play.md` covers contract-only application reads and real controls, cursor/residency/coordinate-frame boundaries, owned browser cleanup, canvas-only screenshots with transient screenshot styles, owner scale and sidecars, pause/checked poses/three-capture median selection, missing-yaw evidence, opened captures, separate diagnostics and headed timing. The Trail of Bits input-burst pattern is attributed without importing another game driver.
- `routing-cases.yaml` has ten evaluation prompts across study/play/prototype/judge and none, including near misses. Expected classification does not authorize unavailable execution. It is data for evaluation, not a keyword router.
- `maintenance-matrix.yaml` supplies contract version, seven source/commit-pinned external skills with shared-folder-first harness locations, eleven surfaces, real movement key and future smoke/routing canary. Its initial schema is active; prospective command/file/glob resolution remains in 4.4. Audio currently maps design intent, not a nonexistent runtime audio capability.
- `.claude/skills/uplift-playtest` is a relative symlink to the canonical project folder. All-project-skill link checks reject missing, dangling, wrong-target and real-folder substitutes; canonical linked directories are also refused by the helper.
- The root guide gains only the skill link; README names the workflow and canonical matrix, replacing the interim absent-matrix pin wording. Tests README/AGENTS describe their new check capability and limits.

Source/tooling count: two parsed YAML files plus the harness link; tests and related skill/guide/evidence Markdown are in the permitted additional categories. Package/tool versions and runtime dependencies are unchanged.

Entry/consumer trace: root link → actual SKILL → delivered study/play references → local media/contract procedures and configuration. Real YAML → typed schema and source-bound movement/version checks → architecture/full verification. A context-isolated cold-agent study opened a real private fixture and stopped; a code-only near miss did not select playtest. Full browser execution is not claimed from those document tests.

## Verification

- `npx vitest run tests/architecture/`: 5 files / 58 tests passed, 6.33 s observed after the complete initial fixture set.
- `npx vitest run tests/architecture/playtest_tooling.test.ts`: 28 tests passed, 630 ms observed; the correctness reviewer independently ran the same suite and passed all 28.
- Skill creator `quick_validate.py`: `Skill is valid!`. The system Python lacked PyYAML initially; it was installed only in `/private/tmp/uplift-skill-validator`, and the validator then passed. No project/global Python dependency was changed.
- `npm run verify`: passed format 5,458 ms, lint 5,583 ms, typecheck 4,051 ms and tests 52,053 ms before the final evidence-only package. Durations are observations, not assertions.
- Root guide: 1,033 words, within 1,050. Config context remains unchanged.
- Initial registry access was sandbox-blocked; the read-only metadata lookup succeeded with approved network access. The Playwright commit is retained in the matrix and paired review record; source lookup never runs in verification.
- Final `npm run verify` after resumption and independent review: PASS for format (3,010 ms), lint (4,881 ms), typecheck (4,357 ms) and tests (56,025 ms).
- `npm run defects -- reconcile --check`: ok, 25 active / 59 resolved.
- `git diff --check`: clean.
- `npm run apply:checkpoint -- 05d-reference-driven-agent-playtesting 5.2`: next task 5.2; required subject `docs(skills): add the uplift playtest skill`.

## Documentation integrity

| Home | Retained meaning / status |
| --- | --- |
| Root AGENTS | All previous paragraphs/links/rules retained; one skill link appended. 1,024→1,033 words. |
| Root README tools | Existing setup and shared-copy/harness instructions retained. The old future-matrix pointer is superseded by the delivered canonical configuration; new workflow availability is explicit. 3,829→3,877 words. |
| Tests README / AGENTS | Existing guidance retained; validation coverage and its limits appended. 2,110→2,188 and 2,303→2,365 words. |
| New skill/reference files | SKILL 480 words; study 520; play 819. No additional UI/scaffold files, copied specialist manuals or scripts added. |
| DESIGN_NOTES status/fact-home/dispositions, design index, roadmap, inbox | Checked unchanged: this ships already-planned developer guidance/configuration, introduces no new design feature or owner preference, and does not process unresolved notes. |

The paired independent briefs include process fidelity and coherence. No existing content was cut/moved except replacing the obsolete README pin-source sentence with its now-delivered owner. Reference pixels, captures and scratch environments remain outside tracked task assets. The cold fixture is a pre-existing game capture under ignored `.playtest/`, not a committed reference image.

## G1–G6 and limits

| Gate | Evidence / result |
| --- | --- |
| G1 consumer | Actual project discovery/link → loaded skill/references/config → cold study and near-miss decisions; actual repository config and links → passing architecture consumer. Runtime play/manual media paths are documented from shipped APIs, not claimed newly executed. |
| G2 trust | Named axes: source edits from observation, invented capability/yaw/taste, malformed workflow/config, absolute/protocol/traversal paths, incorrect harness links. Guides prohibit authority expansion; typed/local fixture checks reject malformed data and link substitutes. Source-pin schema checks validate structure, not upstream existence or local-byte attestation. |
| G3 cost | Development-only docs/config; no game hot-path work. Initial validators use small local YAML and project-skill metadata, sets for identities and real input/contract values. The focused suite measured 630 ms; no hardware throughput or model-routing speed claim. |
| G4 containment | Named axes: unknown workflow, unsupported movement key, version mismatch, wrong/dangling links and missing viewing evidence. Tests produce named errors without executing tool checks; guides stop unavailable workflows, require capability discovery/real input and preserve unrelated sessions. No new runtime recovery implementation is introduced. |
| G5 reconciliation | Two initial inherited runs failed on quota; the owner resumed, and both fresh context-isolated independent reviews passed with no findings. Failures, successful identities/briefs, observations and limits are retained in the paired record. No new runtime defect or ledger transition. |
| G6 traceability | Routing modes/near misses → typed cases plus unknown/empty/duplicate fixtures and two cold walks; shared matrix → actual source/input/contract checks, missing-surface/bad-pin/layout/reference fixtures; all skill links → real repository check plus isolated filesystem outcomes; study/play fidelity → both independent source inspections. Final reference resolution/governance, full routing comparison, four diagnostic guides, prototype/judge and browser smoke/probe remain explicit future work. |

[Independent review record](task-5.2-reviews.md): both resumed slots passed with no actionable findings. Their model/reasoning were inherited and not exposed. No staging, task completion mark, commit or push has occurred.
