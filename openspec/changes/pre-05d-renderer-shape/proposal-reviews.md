# Proposal reviews

Three independent proposal audits ran in parallel on the first draft of the artifacts. No auditor saw another's conclusions. Each auditor was read-only and was given an owned lens, the evidence paths, and a high-reasoning brief.

## Harness and model record

The audits ran in Claude Code. All three used `sonnet`, and each completed on its first run.

**Deviation.** At launch, the reviewer model policy (`.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md`) listed only Cursor slugs, which this harness cannot launch. The primary agent picked `sonnet` without recording the deviation. The owner then had the policy amended:

- the Cursor list is signposted "For Cursor framework and agents";
- a new "For Claude framework and agents" list reads `haiku`, then `sonnet`, with no third step.

Under that first amendment, these audits skipped step 1 (`haiku`) and ran step 2. The owner then said to continue with these audits rather than rerun them.

The owner later amended the policy again. The Claude list is now `sonnet` only, with no fallback, and a "For Codex framework and agents" list names `GPT-5.6-Sol` only. Under the current policy these three `sonnet` audits match the Claude list. All later reviews for this change use the current list.

| Slot | Lens | Model | Result |
| --- | --- | --- | --- |
| A1 | Architecture, adversarial, determinism and hardware | `sonnet` | 13 findings |
| A2 | Completeness, design alignment and atomicity | `sonnet` | 15 findings |
| A3 | Game standards, safety, accessibility and extensibility | `sonnet` | 21 findings |

## Verification

The primary agent checked every load-bearing claim against the source before deciding its disposition:

- **`compileAsync` (pinned three).** It calls `compile()` synchronously, then returns a promise that only resolves (`node_modules/three/src/renderers/WebGLRenderer.js`, `compileAsync`).
- **Program cache key.** It includes `numPointLights` (`webgl/WebGLPrograms.js`).
- **Module-private token schema.** `IdentifierTokenSchema` is not exported (`SceneVisualBlueprints.ts:15`).
- **Prop surface consumer.** `buildStagePropGroup` reads `prop.surfaceMaterial` through a non-optional parameter (`StageKitbashBuilders.ts:126,284`).
- **Fixture props without `kitbashId`.** Found at `tests/unit/interfaces/PlayInput.test.ts:188` and `tests/unit/application/PlaySessionStage.test.ts:184`.
- **Hard-coded surface.** `stageFor` hard-codes `surfaceMaterial: 'wood'` (`starterHoldStages.ts:68`).
- **Bodies built before any frame.** `StageInspectorDomMirror.test.ts:77` expects six bodies straight after build.
- **Per-frame retry.** `browserMain.applyStage` retries the build every frame while `built === null`. The focus-change path calls it from a pointer handler.
- **Highlight rule.** Highlight uses the nearest-semantic-id rule and skips non-toon materials (`ChiaroscuroStageRenderer.ts`, `applyRenderFrameToScene`).

Every finding's disposition is in [finding-inventory.md](finding-inventory.md).

## Outcome

The artifacts were revised: proposal, all three spec deltas, design, and a tasks re-split. `npx openspec validate pre-05d-renderer-shape --strict` passes on the revised change. The owner then chose multi-part library entries (`{ surface, parts }`), folded into the artifacts.

## Revision: dev room-change instrument (owner-approved)

During task 1.1 the owner found that the dev page could not trigger a room change: waypoint and focus commands list only the focus character's room. It also had no frame or program readout, so the manual baseline could not be captured. The owner approved inserting task 1.2, accepting a ninth task as a justified exception to the eight-task cap. The task adds connected-room waypoint commands and a dev frame readout (design D11), with a MODIFIED play-shell requirement "Play input stays on authored targets" and an ADDED "Dev frame readout". The MODIFIED copy also amends the scenario "A nearby floor click selects the waypoint", so its listed commands include connected spaces while the click still selects only within the active space. Task 1.2's architecture reviewer found that amendment unannounced; this note records it. The task stays in interfaces, so the layer count is unchanged. No new proposal audit ran; task 1.2's two task reviewers cover the revised artifacts as part of their briefs.
