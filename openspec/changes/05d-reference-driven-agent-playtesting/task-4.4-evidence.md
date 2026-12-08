# Task 4.4 evidence: maintenance matrix and review governance

This report covers task 4.4, `feat(review): classify agent playtest impact in proposals`. This file is frozen once committed; later notes go in `finding-inventory.md`.

## Scope

- **Matrix:** final audit; every reference resolves. Adds a `study-snapshots` surface for tracked exploration snapshots and their index, and replaces the canary note that full reference checks were planned.
- **Governance checks (`tests/architecture/playtest_tooling.test.ts`):** full matrix resolution (files, globs, npm commands, test targets, canaries, routing cases), snapshot indexing, workflow-document reachability from `SKILL.md`, no tracked `.playtest` path at any depth, the README `agent-playtesting-tools` section, and each active proposal's impact class with an unverified change blocked from completed tasks. Each runs against the repository and against failing fixtures.
- **`tests/architecture/docs_truth.test.ts`:** a local `.playtest` no longer enters the allow-set, and `.playtest` is an explicit optional path. In a clean clone the previous version also passed, because documented `.playtest/` paths match script sources; the change makes local and clean runs identical rather than fixing a failure.
- **Rule and guidance:** one `openspec/config.yaml` proposal rule; the uplift-review-gates delivery reference's proposal section; the tests README and AGENTS; the root README matrix pointer; the playtest `SKILL.md` matrix note.
- **Files:** two tooling files (matrix YAML and `openspec/config.yaml`) plus two architecture test files and documentation, within the cap. This change classifies itself `modified` and passes the new check.

## Tests and checks

| Command | Outcome |
| --- | --- |
| `npx vitest run tests/architecture/` | passed, 66 tests before the review fixes; `playtest_tooling.test.ts` 36 tests after |
| Clean clone (scratchpad `git clone`, uncommitted diff applied, `node_modules` linked, no `.playtest/`): `npx vitest run tests/architecture/` | passed, 66 tests |
| `git ls-files -- .playtest` | empty |
| `npx openspec validate 05d-reference-driven-agent-playtesting --strict` | valid |
| `npm run verify` | see the final run in the approval package |
| `npm run defects -- reconcile --check` | `{"ok":true,"active":25,"resolved":59}` |

## Independent reviews

Both reviewers ran on `sonnet` (Claude list step 1, no fallback), read-only, and did not see each other's conclusions.

- **R1, correctness, edge cases and performance:** no blocker. Two majors (untested canary branches; a stray local file failing the snapshot check) and several parser hardening minors, fixed with fixtures, or accepted as rows T44-R1-*. Measured 5.5 s Vitest time for the two touched suites.
- **R2, architecture, spec, coverage and document integrity:** no blocker. One major (stale `SKILL.md` note), fixed; minors and nits fixed or accepted as rows T44-R2-*. Every 4.4 Tests bullet maps to an assertion, all D9 rules are covered, and the file cap holds.
