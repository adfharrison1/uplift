---
name: uplift-playtest
description: Study owner-supplied visual references or play and inspect Uplift through real controls. Route requested experiments and owner comparisons to the prototype or judge workflow when available. Do not select for rendering-code work without a reference study, observation or comparison request.
---

# Uplift playtest

Select the narrowest workflow from the owner's intent. Announce the selected mode and why. Study and show requests authorize observation, not source edits or an art-direction choice. An explicit try/change request starts a reversible experiment within its scope. Use a reference study when the experiment depends on one. Match capture conditions for comparisons. The owner judges taste.

| Request                                                     | Workflow  | Availability / next read                                                                                 |
| ----------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------- |
| Explain a supplied still/clip, or measure its visual themes | study     | Available: [study](references/study.md). End after the study.                                            |
| Show, observe or measure a situation in the shipped build   | play      | Available: [play](references/play.md). Real inputs, inspected captures, unchanged source.                |
| Try or change a principle, then compare it                  | prototype | Available: [prototype](references/prototype.md). Scoped reversible patches and matched captures.         |
| Prepare a round for an owner's choice                       | judge     | Available: [judge](references/judge.md). Fair sheets, owner picks and exact words.                       |
| Code-only work with no study, observation or comparison     | none      | Use the requested engineering workflow; do not select this skill merely because a file renders graphics. |

[Routing cases](references/routing-cases.yaml) record expected selections, including near misses. They are evaluation cases, not a keyword router or proof of model behavior.

## Shared boundaries

- Operate on the one shipped page through real keyboard/mouse controls. Read game state only through the development observation contract. Do not call simulation internals, setters, manual stepping, replay or stage-lab save routes. Discover capabilities before relying on them.
- Use the installed Playwright CLI skill for browser mechanics and the relevant installed Three.js reference skill only when its specialist subject is needed. [Maintenance configuration](references/maintenance-matrix.yaml) owns source pins, shared/harness locations, controls and the canary.
- Captures, references and generated reports stay in ignored `.playtest/`. Owner reference media belongs under `.playtest/resources/`, sorted into one topic folder per item; keep a video and its sidecar together, with selected frames, readings, contact sheets, timestamps and helper outputs under that item's `evidence/` folder. The directory is local and may not exist on another developer's machine. Do not add `source` or `license` properties to reference metadata.
- When a study yields reusable findings, preserve a concise owner-attributed textual synthesis in an indexed, noncanonical snapshot under `notes/explorations/`; keep private media and pixels out of Git. Check the [exploration index](../../../notes/explorations/README.md) before a related study, design assessment, proposal or implementation.
- Current owner-sourced art direction lives in `design/look-library.md`. Only an owner's pick and exact words can enter the library. Readings describe captures; they do not endorse a look.
- `playtest:analyse`, `playtest:media` and `playtest:judge` are available. `playtest:doctor` and `playtest:smoke` are available for readiness and the headed canary; follow [readiness and browser setup](references/play.md#readiness-and-browser-setup). `playtest:probe` is available for the collision and bounds probe; run it only on request (see [play](references/play.md)).

“Keep this” retains the selected experiment for delivery and iteration. A recorded pick can guide later work within its stated scope. Ask before widening the experiment or promoting a preference to a requirement. Follow the [review attestations](../uplift-review-gates/references/delivery.md#review-attestations) for a requested commit.

The playtest architecture checks resolve each maintenance matrix file, command, test target and glob. Review agent-workflow impact through the [delivery procedure](../uplift-review-gates/references/delivery.md#optional-proposals). Assess model routing separately.

## Diagnostic guides

Use one guide for each study claim; read only the relevant topic. Each separates competing mechanisms and suggests a distinguishing observation. Experiments still require an explicit try request.

- [Environment and props](references/guides/environment-and-props.md): visible edges, blocking footprints and drawn bounds.
- [Level design and wayfinding](references/guides/level-design-and-wayfinding.md): landmarks, routes and camera occlusion.
- [Character and wardrobe](references/guides/character-and-wardrobe.md): silhouette, value, pose and role reading.
- [Gameplay and encounters](references/guides/gameplay-and-encounters.md): feedback, interaction state and timing.
