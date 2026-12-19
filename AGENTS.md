# Agent Guide — Uplift

Uplift is a local offline-capable covert civilization simulation inspired by Banks and Saberhagen. Target 60 FPS on a 2019 Intel Core i7 MacBook Pro with 16 GB RAM. Runtime and tests need no cloud inference or external API keys. [DESIGN_NOTES.md](DESIGN_NOTES.md) covers intent and future systems. These guides cover shipped code.

## Worktree and documentation policy

Use the default checkout for OpenSpec apply; create or switch worktrees only at the owner’s request. Inspect the tree before edits and preserve unrelated work. Start clear scoped work. “Keep this” prepares retained work for delivery and iteration. A scoped commit request supplies owner authority. [Working and delivering](README.md#working-and-delivering) explains optional planning and live controls.

Keep new live OpenSpec citations in openspec/, DESIGN_NOTES.md and design/. Elsewhere describe capabilities without change IDs or numbers. Workflow commands such as `/opsx-propose` are permitted. Preserve tracked historical reviews under reviews/ as immutable evidence.

Read section AGENTS before editing. Update section guides when capabilities change. Keep shipped guidance, planned design, ordered work and review dispositions in canonical homes. Read design notes and inbox before proposals. Preserve owner wording and unresolved inbox entries; use the review-gates document-integrity procedure for moves and cuts.

After cutover, replacement delivery needs one ordinary or two elevated reviewers. Optional proposals need one reviewer and owner approval. Live controls govern until cutover.

<!-- uplift-delivery-policy
{"version":1,"reviewers":{"ordinary":1,"elevated":2,"proposal":1},"checks":["verify"],"layers":["src/interfaces","src/application","src/domain","src/infrastructure","src/content","src/content/scene"],"rules":{"architecture":["tests/architecture/**","tsconfig*.json","eslint.config.*","src/**/index.ts"],"persistence":["src/**/persistence/**","src/**/*[Dd]isk*","src/**/*[Ss]ave*","src/**/*[Cc]odec*","src/**/*[Ss]chema*","src/**/*[Ss]torage*","src/**/*[Rr]epository*","src/**/*[Tt]elemetry*","src/**/*[Ll]og[Cc]ompact*","scripts/project-record*.mjs","scripts/project-status.mjs","scripts/retained-evidence.mjs"],"governance":["**/AGENTS.md",".agents/**",".husky/**",".github/**",".claude/**",".cursor/**","agent/**","scripts/delivery.mjs","scripts/delivery/**","scripts/verify.mjs",".prettier*",".npmrc","vitest.config.*","vite.config.*","scripts/openspec-*.mjs","scripts/archive-change.mjs","package*.json","openspec/config.yaml"]},"coverage":[".nvmrc","**/.npmrc","**/.prettier*","**/prettier.config.*","**/.editorconfig","**/.eslint*","**/eslint.config.*","**/tsconfig*.json","**/vitest.config.*","**/vite.config.*","**/package*.json","**/npm-shrinkwrap.json","**/.gitattributes","**/.lintstagedrc*","**/lint-staged.config.*","scripts/verify*.mjs","tests/support/**"],"private":["**/superpowers/**","**/.superpowers/**"]}
uplift-delivery-policy-end -->

## Quick Verify

Run `npm run verify` after every task. Format, lint, types and one architecture/unit Vitest process run concurrently. The runner awaits all four PASS/FAIL results and groups diagnostics. Overflow (1 MiB per check) or interruption terminates process trees with forced escalation after 500 ms. Measure wall-clock timing outside assertions. HTTP tests need loopback access.

Architecture checks cover documentation, budgets, roadmap and defects. Archive repairs require retained main-spec proof until completion. See [archive recovery](README.md#archive-and-recovery).

`npm run verify:serial` keeps sequential checks; `npm run test:arch` and `npm run test:unit` remain callable separately. Run `npm run verify` before commit; lint-staged does not stage unrelated files. The owner approves each task before commit—one OpenSpec checkbox per cycle via [openspec-apply-change](.agents/skills/openspec-apply-change/SKILL.md). `npm run apply:checkpoint -- <change-id>` prints the required subject; commit-msg checks it when staged change `tasks.md` newly marks `[x]`. Never push without an explicit request.

Read dependency versions and scripts from [package.json](package.json), the Node pin from [.nvmrc](.nvmrc), compiler settings from [tsconfig.json](tsconfig.json), and verification behavior from [scripts/verify.mjs](scripts/verify.mjs). Do not duplicate version or CVE tables.

## Local project status

Use `npm run roadmap:next -- --json` for validated active/next work and `npm run defects -- reconcile --check` at task checkpoints. Mutate defects through checked add/transition/update/reopen/resolve commands, with expected revisions and retained evidence; see [command guide](README.md#roadmap-and-defect-status). Use the [compact evidence policy](.agents/skills/uplift-review-gates/references/delivery.md#compact-evidence-package); keep referenced verification files immutable. Terminal resolution receipts and archive receipts retain resolved records and their original evidence. Use `npm run change:archive -- <id>` only after owner archive approval; it validates local scope, completion, final reviews and owned findings, then performs full CLI sync/archive with receipt finalization. Explicit `--resume` or defect repair/cancel handles interruption; never presync, hand-move, skip checks or rearchive a moved receipt. Never hand-edit history, extend legacy exemptions or steal a project lock.

Before related work, search [exploration snapshots](notes/explorations/README.md) and revalidate relevant findings.

## Architecture and deterministic code

| Layer                 | Allowed project dependencies                 |
| --------------------- | -------------------------------------------- |
| interfaces            | application, domain, infrastructure, content |
| application           | domain                                       |
| infrastructure        | domain                                       |
| content outside scene | domain                                       |
| content/scene         | interfaces/three, domain, three              |
| domain                | no outward project layers                    |

Domain is pure TypeScript with schema validation, without DOM/WebGL globals, Three.js or model runtimes. Application must not import infrastructure, interfaces, content, Three.js or model runtimes. Infrastructure must not import application, interfaces, content or Three.js. Content topology must not import outer layers or Three.js; scene content must not import application or infrastructure. All content excludes model runtimes.

Keep strict TypeScript and existing null, index, optional-property and override checks. Implicit and explicit `any` are forbidden in source and tests. Preserve ESLint, Prettier and architecture assertions. Domain and content forbid ambient randomness/time; inject `SeededRandom` and clocks. Keep reducers pure and inputs immutable. Content identifiers, characters, rooms and behaviors belong in registered packs, never hardcoded in domain or application. Epoch and Era are synonyms; there is no fixed engine epoch count.

## Shipped contracts and consumers

`EpochModuleRegistry` accepts spatial, character, behavior, office, quiet-claim, rival, thread, channel, emergency and orbital blueprints. Character contracts include tiers, lineage, drives, emergency vice, inertia pillars and separation weight. The proving pack supplies three spaces, three portals, collision props and waypoint bodies. The operative uses direct keyboard locomotion. The additional registry kinds are contracts, not a playable economy, correspondence or rival campaign.

`applyWorldEffects` already implements pressure/discovery, emergency and orbital state transitions. `SimulationCoordinator` dispatches effects, steps waypoint kinematics, schedules cognition and exposes save/load and legacy helpers. Do not describe existing reducers as missing, or infer complete gameplay from their presence. `PlaySession` and the browser composition own one canvas, resident-stage switching, waypoint development controls and the stage lab.

The NDJSON logger, rolling compactor and file save repository exist. The browser uses in-memory telemetry and saves; it does not feed the disk logger. Stage-lab saves reach guarded local routes, but saved JSON is not loaded into the launch. Storage recovery and compaction limits are documented in the infrastructure guide.

## Section guides

| Section        | Human guide                            | Agent guide                            |
| -------------- | -------------------------------------- | -------------------------------------- |
| Domain         | [README](src/domain/README.md)         | [AGENTS](src/domain/AGENTS.md)         |
| Application    | [README](src/application/README.md)    | [AGENTS](src/application/AGENTS.md)    |
| Infrastructure | [README](src/infrastructure/README.md) | [AGENTS](src/infrastructure/AGENTS.md) |
| Content        | [README](src/content/README.md)        | [AGENTS](src/content/AGENTS.md)        |
| Interfaces     | [README](src/interfaces/README.md)     | [AGENTS](src/interfaces/AGENTS.md)     |
| Tests          | [README](tests/README.md)              | [AGENTS](tests/AGENTS.md)              |

## Project skills

Use canonical skills from .agents/skills/. Live OpenSpec uses three proposal, two task and six pre-archive reviewers. Before dispatch, read [subagent-reviewer-models.md](.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md) (canonical harness policy via [uplift-review-gates](.agents/skills/uplift-review-gates/SKILL.md)).

- [uplift-review-gates](.agents/skills/uplift-review-gates/SKILL.md): delivery reviews, G1–G6, task sizing and document integrity.
- [root-and-branch-review](.agents/skills/root-and-branch-review/SKILL.md): periodic whole-project review.
- [uplift-debug](.agents/skills/uplift-debug/SKILL.md): telemetry and simulation diagnosis.
- [uplift-design-notes](.agents/skills/uplift-design-notes/SKILL.md): assess and disposition raw design notes.
- [openspec-propose](.agents/skills/openspec-propose/SKILL.md): create planning artifacts and stop for owner review.
- [openspec-apply-change](.agents/skills/openspec-apply-change/SKILL.md): implement approved tasks with per-task approval.
- [openspec-update-change](.agents/skills/openspec-update-change/SKILL.md): revise planning artifacts without code edits.
- [openspec-explore](.agents/skills/openspec-explore/SKILL.md): investigate ideas and requirements.
- [openspec-sync-specs](.agents/skills/openspec-sync-specs/SKILL.md): synchronize delta specs without archiving.
- [openspec-archive-change](.agents/skills/openspec-archive-change/SKILL.md): archive delivered work after its gates.
- [uplift-playtest](.agents/skills/uplift-playtest/SKILL.md): study, play, prototype, judge; doctor and smoke checks.
