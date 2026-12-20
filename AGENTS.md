# Agent Guide — Uplift

Uplift is a local offline-capable covert civilization simulation inspired by Banks and Saberhagen. Target 60 FPS on a 2019 Intel Core i7 MacBook Pro with 16 GB RAM. Runtime and tests need no cloud inference or external API keys. [DESIGN_NOTES.md](DESIGN_NOTES.md) covers intent and future systems. These guides cover shipped code.

## Worktree and documentation policy

Inspect `git status --short` in the current checkout and preserve unrelated changes. Read applicable section AGENTS before editing. Start clear scoped requests directly. Use Superpowers planning when useful or requested. A study or show request permits observation. An explicit experiment permits reversible scoped changes. “Keep this” retains the result for delivery and iteration. Change worktrees at the owner's request. A scoped commit request supplies authority for that scope. Push only on explicit request. Update scoped guidance when shipped capabilities change.

Uplift's authority, scope, checkout and delivery controls take precedence over Superpowers defaults. An optional plan supplies working steps. Follow the existing authorization for approvals, checkout and commits. Use a task ledger only when the work calls for one.

Read the design notes and inbox before a proposal. Obtain one independent proposal review and owner approval before implementing it. Follow [Optional proposals](.agents/skills/uplift-review-gates/references/delivery.md#optional-proposals). Keep shipped capabilities, design intent, ordered work and review dispositions in their canonical homes. Preserve owner wording, unresolved inbox entries and historical review evidence. For documentation moves and cuts, map every surviving passage and obtain independent fidelity and coherence reviews. Follow [document integrity](.agents/skills/uplift-review-gates/references/document-integrity.md).

Delivery needs one ordinary or two elevated reviewers under the base policy, including its explicit persistence paths. Verify the exact candidate. Use [review attestations](.agents/skills/uplift-review-gates/references/delivery.md#review-attestations) for scoped authorized commits. Stage and check each reviewed step with the guards active. Confirm the receipt and archive. For an interrupted intent, use the same checkout and effective index. Preserve staging and stop on divergence. Follow [Recover delivery](.agents/skills/uplift-review-gates/references/delivery.md#recover-delivery).

```sh
node scripts/delivery.mjs recover <id>
```

<!-- uplift-delivery-policy
{"version":1,"reviewers":{"ordinary":1,"elevated":2,"proposal":1},"checks":["verify"],"layers":["src/interfaces","src/application","src/domain","src/infrastructure","src/content","src/content/scene"],"rules":{"architecture":["tests/architecture/**","tsconfig*.json","eslint.config.*","src/**/index.ts"],"persistence":["src/**/persistence/**","src/**/*[Dd]isk*","src/**/*[Ss]ave*","src/**/*[Cc]odec*","src/**/*[Ss]chema*","src/**/*[Ss]torage*","src/**/*[Rr]epository*","src/**/*[Tt]elemetry*","src/**/*[Ll]og[Cc]ompact*","scripts/project-record*.mjs","scripts/project-status.mjs","scripts/retained-evidence.mjs","src/application/simulation/SimulationCoordinator.ts","src/interfaces/composition/browserMain.ts","src/interfaces/composition/bridgeTransport.ts","src/application/headless/runScenario.ts","src/domain/core/StateSliceRegistry.ts"],"governance":["**/AGENTS.md",".agents/**",".husky/**",".github/**",".claude/**",".cursor/**","agent/**","scripts/delivery.mjs","scripts/delivery/**","scripts/verify.mjs",".prettier*",".npmrc","vitest.config.*","vite.config.*","package*.json"]},"coverage":[".nvmrc","**/.npmrc","**/.prettier*","**/prettier.config.*","**/.editorconfig","**/.eslint*","**/eslint.config.*","**/tsconfig*.json","**/vitest.config.*","**/vite.config.*","**/package*.json","**/npm-shrinkwrap.json","**/.gitattributes","**/.lintstagedrc*","**/lint-staged.config.*","scripts/verify*.mjs","tests/support/**"],"private":["**/superpowers/**","**/.superpowers/**"]}
uplift-delivery-policy-end -->

## Quick Verify

Use `nvm use` and run `npm run verify` after every task. Require format, lint, types and the combined architecture/unit tests to pass. Diagnose with `npm run verify:serial`, `npm run test:arch` or `npm run test:unit`. HTTP tests need loopback. Report blocked checks and preserve assertions. Measure wall-clock timing outside assertions. Read pins and scripts from [package.json](package.json) and [.nvmrc](.nvmrc), compiler rules from [tsconfig.json](tsconfig.json) and runner behavior from [scripts/verify.mjs](scripts/verify.mjs). Avoid duplicate version or CVE tables.

## Local project status

At checkpoints run `npm run roadmap:next -- --json` and `npm run defects -- reconcile --check`. Check revisions and retain immutable evidence and receipts when recording findings or resolving defects. Follow [Project records](.agents/skills/uplift-review-gates/references/delivery.md#project-records) for checked commands and recovery. Before related work search `notes/explorations/` and revalidate relevant observations, external sources, versions, owner decisions and proposed placement. Use the [snapshot index](notes/explorations/README.md) for navigation.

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

Verify claims at the actual consumer. Registry contracts and existing pressure/discovery, emergency and orbital reducers help support planned systems. The proving pack has three rooms and portals, waypoint bodies and one directly controlled operative. PlaySession and browser composition own resident-stage switching, one canvas and the stage lab. Browser campaign saves and telemetry use memory. Stage-lab JSON reaches guarded disk routes and the launch uses authored TypeScript content. Use the scoped guides for the registry, logger, compactor and file save contracts.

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

Use matching skills automatically. Follow the literal paths below or in section AGENTS if discovery is unavailable. If no skill matches, proceed directly without requiring a new skill, a plan or an owner choice. Keep mandatory checks, reviews and authority. If a required dependency is unavailable, report the blocked step and continue independent work.

When a repository or global skill omits a needed step, causes confusion or duplicates work, name the skill and instruction, explain the effect and suggest a concrete correction. Report blockers immediately. Include other feedback once in the handoff. Omit routine all-clears. Pass delegated feedback to the owner through the parent agent. Continue safe independent work.

Before dispatching reviewers, read [reviewer model fallback](.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md).

- [uplift-review-gates](.agents/skills/uplift-review-gates/SKILL.md): delivery reviews, G1–G6 and document integrity.
- [root-and-branch-review](.agents/skills/root-and-branch-review/SKILL.md): periodic whole-project review.
- [uplift-debug](.agents/skills/uplift-debug/SKILL.md): telemetry and simulation diagnosis.
- [uplift-design-notes](.agents/skills/uplift-design-notes/SKILL.md): assess and disposition raw design notes.
- [uplift-playtest](.agents/skills/uplift-playtest/SKILL.md): study, play, prototype, judge; doctor and smoke checks.
