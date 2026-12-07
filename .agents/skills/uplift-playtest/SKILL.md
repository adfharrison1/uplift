---
name: uplift-playtest
description: Study owner-supplied visual references or play and inspect Uplift through real controls. Route requested experiments and owner comparisons to the prototype or judge workflow when available. Do not select for rendering-code work without a reference study, observation or comparison request.
---

# Uplift playtest

Select the narrowest workflow from the owner's intent. Announce the selected mode and why. Study and show requests authorize observation, not source edits or an art-direction choice. Only an explicit try/change request composes study, baseline play, the project's apply workflow and matched comparison. The owner judges taste.

| Request                                                     | Workflow  | Availability / next read                                                                                                         |
| ----------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Explain a supplied still/clip, or measure its visual themes | study     | Available: [study](references/study.md). End after the study.                                                                    |
| Show, observe or measure a situation in the shipped build   | play      | Available: [play](references/play.md). Real inputs, inspected captures, unchanged source.                                        |
| Try or change a principle, then compare it                  | prototype | Planned: `references/prototype.md` is not delivered yet. State that limit and stop rather than inventing its procedure.          |
| Prepare a round for an owner's choice                       | judge     | Planned: `references/judge.md` is not delivered yet. The judge-sheet command exists, but the full workflow is not yet available. |
| Code-only work with no study, observation or comparison     | none      | Use the requested engineering workflow; do not select this skill merely because a file renders graphics.                         |

[Routing cases](references/routing-cases.yaml) record expected selections, including near misses. They are evaluation cases, not a keyword router or proof of model behavior.

## Shared boundaries

- Operate on the one shipped page through real keyboard/mouse controls. Read game state only through the development observation contract. Do not call simulation internals, setters, manual stepping, replay or stage-lab save routes. Discover capabilities before relying on them.
- Use the installed Playwright CLI skill for browser mechanics and the relevant installed Three.js reference skill only when its specialist subject is needed. [Maintenance configuration](references/maintenance-matrix.yaml) owns source pins, shared/harness locations, controls and the canary.
- Captures, references and generated reports stay in ignored `.playtest/`. Owner reference media belongs under `.playtest/resources/`, sorted into one topic folder per item; keep a video and its sidecar together, with selected frames, readings, contact sheets, timestamps and helper outputs under that item's `evidence/` folder. The directory is local and may not exist on another developer's machine. Do not add `source` or `license` properties to reference metadata.
- When a study yields reusable findings, preserve a concise owner-attributed textual synthesis in an indexed, noncanonical snapshot under `notes/explorations/`; keep private media and pixels out of Git. Check the [exploration index](../../../notes/explorations/README.md) before a related study, design assessment, proposal or implementation.
- Current owner-sourced art direction lives in `design/look-library.md`. Only an owner's pick and exact words can enter the library. Readings describe captures; they do not endorse a look.
- `playtest:analyse`, `playtest:media` and `playtest:judge` are available. Doctor/smoke and collision-probe commands are planned and unavailable. Do not invoke them until delivered. Four diagnostic guides and prototype/judge references are also planned. Update these availability statements when the owning work ships.

The matrix currently has data/schema checks. Complete file/command/glob resolution and workflow-impact governance arrive later, after every referenced artifact exists. A valid initial matrix is not a claim that those future checks or tools already ship.
