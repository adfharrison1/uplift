# Proposal reviews

Three independent proposal audits ran in parallel on the first draft of the artifacts, in Claude Code on `sonnet` (Claude list step 1, first run, no fallback). Each auditor was read-only, had an owned lens and a high-reasoning brief, and did not see another's conclusions.

| Slot | Lens | Model | Result |
| --- | --- | --- | --- |
| A1 | Architecture, adversarial, determinism and hardware | `sonnet` | 20 findings (12 major) |
| A2 | Completeness, design alignment and atomicity | `sonnet` | 22 findings (2 blockers, 12 major) |
| A3 | Game standards, safety, accessibility and extensibility | `sonnet` | 17 findings (1 blocker, 11 major) |

## Verification

The primary agent checked the load-bearing claims against the source before deciding:

- **DEV gate typing (A1-01, A2-05).** `tsconfig.json:7` is `"types": ["node"]`, and `src/` and `tests/` have no `vite/client` or `ImportMetaEnv` reference. Holds.
- **Synchronous boot (A1-02).** `bootCampaignPage` is a plain `export function` (`browserMain.ts:130`), called at `:652`. Holds.
- **Residency token (A1-05).** `stageResidency.ts:61,81` keeps a private `token`. Holds.
- **Capture conditions (A3-03, A3-05, A1-11).** `browserMain.ts:138` sets `antialias: false`. `shellDocument.ts:24-25` caps the pixel ratio at `1`. `SHELL_LAYER_ORDER` includes `dev-hud`. `ChiaroscuroStageRenderer.ts:188-191,290` authors ambient, key and point lights for the toon ramp. Holds.
- **Playwright surface (A1-13).** `playwright cli --help` on this machine lists `list` under "Browser sessions". `screenshot` accepts a selector and `--hires`, and `open` accepts `--headed` and `--config`. Holds, and the design now uses these.
- **Readability link (A3-12).** `DESIGN_NOTES.md:512` defines three value tiers and reserved signal hues. Holds.
- **Config context count (A2-10).** `openspec/config.yaml` context says "Root AGENTS links all ten workflows". Holds.
- **Task 2.2 file count (A2-01).** Counted four tooling files under the draft's own rule. Holds.
- **A1 confirmations.** A1 independently confirmed the AGENTS word count, the skill-link rule, the inspector global, the frame-readout window, `hashWorldState` and `terminateProcessTree`.

## Owner decisions behind the plan

- **O-01:** the owner will judge pick-from-variants rounds.
- **O-02:** the base visual style is unconfirmed. The owner's wording is in the inbox, and round one compares base looks.
- **O-03:** shader-skills is credited as a methodology, GLSL Lab is a reference source, and there is no GLSL or texture pipeline here.
- **O-04:** fold the inbox entry and the base-look round into this proposal.

## Owner rulings on the audited plan (2 Dec 2026)

- **O-05:** "17 tasks is fine". Size approved. Owner requests O-06 and O-07 later added tasks 2.1, 4.3 and 6.5, making twenty.
- **O-08:** on one skill against three: "i cant make that call, as long as the one skill does all the things i need from the proposal thats fine". One skill is accepted on condition that it covers every workflow in the proposal. The delivery reviews check this condition.
- **O-09:** the partly accepted and deferred findings are approved. The owner asked for the checksum rejection (A3-10) to be explained, and it was: Homebrew verifies its own package hashes; the skills are pinned by Git commit, which is a content fingerprint; Playwright's browser download relies on HTTPS from Microsoft, and whether it also checks a hash was not confirmed. A project-kept checksum table would duplicate these and go stale.

## Owner requests after the audits

- **O-06:** agents must be able to move the character and check that props' hitboxes match their drawn location and bounds, and that the character can interact with the environment. This became the contract's footprint, door and per-part drawn-extent queries (D2), the `playtest:probe` script (D12), tasks 2.1 and 4.3, and the pilot probe in 6.5. Interaction is limited to what has shipped (walking, sliding, door crossing). Later interaction changes extend the contract through the maintenance matrix.
- **O-07:** the owner can still provide images and videos to match or take themes from. This became references measured as numeric targets (D13) and the spec scenario "A reference gives numeric targets".

One delta audit (D, `sonnet`, Claude list step 1, no fallback) reviewed these additions: 16 findings, 9 of them major. The primary agent verified its load-bearing claims against the source:

- **Slop:** `DirectGeometry.ts:86-99` bakes the slop into the blockers.
- **Overhead parts:** `src/application/AGENTS.md:18` confirms that every part, overhead ones included, blocks.
- **Door control:** `playInput.ts:114-125` shows that a canvas click is the only player-view door control, and that it cycles states.
- **Door targets:** `EpochBlueprints.ts:84-85` holds the portal targets on the prop blueprint.

Dispositions are under "Delta audit" in [finding-inventory.md](finding-inventory.md).

## Revisions

The first draft was revised in all four artifacts. The main changes:

- **Fairness and capture:** challenger tuning, a ramp variant, canvas-only captures at the owner's display scale, a paused pose with sidecar checks, and equal capture settings.
- **Judging:** a local offline sheet with folded readings, a seed fixed before viewing, a byte-exact reveal, an attribution round, and an owner dry run before the schema is fixed.
- **Library:** rebuildable patches, scope, status and supersession, and a letter-only pick.
- **Contract:** a typed DEV gate, an asynchronous install with contained failure, a residency generation, projection that never refreshes matrices, a lights query, plain data, and architecture boundary tests.
- **Instruments:** perceptual lightness, thresholds calibrated on shipped rooms, CVD and greyscale views, and tier and reserved-hue readings for the readability change.
- **Tooling:** ffmpeg input rules, a doctor roll-up and a real CLI surface, and smoke teardown with external requests blocked.
- **Governance:** an enforced proposal section and `unverified` block, path globs, and pinned external skills.
- **Tasks:** reordered (tooling, then library, doctor, smoke and governance, then the skill, then the pilot), all within the file cap, with a separate root AGENTS trim and outcomes defined for each pilot round.
