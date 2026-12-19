# Prepare an owner judging round

Judge prepares a fair choice; only the owner supplies the pick. Read [the look library](../../../../design/look-library.md) for existing decisions and visual conditions. Reuse the recorded direction on whether the current look is endorsed. Ask only when the owner has left that decision open. Ask once for screen size/display scale and whether any visual condition or viewing preference should shape the sheet; reuse recorded answers rather than repeatedly asking. The layout dry run already records no visual-condition preference. Verify the actual display settings when no size/scale was specified; do not assume a Retina factor from a machine name.

Use existing authorized variants or [prototype](prototype.md) to obtain them. Preparing a sheet does not grant source-edit scope. A layout dry run sets `dry_run: true`, tests viewing controls and creates no library entry. Record a decline as `none`. A deferred choice stays pending.

## Prepare matched captures

1. Name one scenario and two to four variants. Prefer one shared named variable; a declared bundle lists every changed variable and stays a bundle preference until attribution. Record full build commit, scope, pose and parameters. Use the schema in [judge-sheet.mjs](../../../../scripts/playtest/judge-sheet.mjs), not an invented input shape. In `matched_capture`, the first variant is the declared incumbent target. Do not reorder it to change the target.
2. Follow [play](play.md): headed context at the owner's viewport/display scale, real input to the pose, pause with `P`, drawing state, lab off and canvas-only screenshot with screenshot-time HUD isolation. Keep antialiasing and renderer pixel ratio identical. Take three captures with reload and real-input pose restoration between them, analyse each, and retain the median-lightness capture. Open every reported image. Save the selected capture, bound analysis report and sidecar together. Sidecar is `{ yawRadians, capture_params, summary }`; yaw must be separately evidenced because the current summary omits it.
3. Reject warming, lab mode or unmatched identity/pose. Builder tolerances include focus/camera position `0.01 m` and yaw `0.5°`; camera target/FOV and capture parameters must match too. Inspect before/after summaries for drift. Do not invent sidecar values to make validation pass. Recapture blank or broken images and any capture with transparency in the decoded 8-bit frame. Explain a genuinely valid flat or uniform scene before showing it.
4. Use `comparison_mode: unconstrained` (the default) for ordinary comparisons with matched capture conditions. Show lightness variation without tuning it away. If the owner requests lightness control, select `matched_capture` to tune challengers to the first variant, or `reference_target` with `targets: { reference, lightness: { median, p10, p90 } }`. Supply a finite tolerance between 0 and 1 inclusive and record each challenger's tuning pass, including values tried and retained. Recapture or retune when readings exceed the agreed limit. Keep reference identity local-item based, with no `source`/`license` properties in curated metadata. Use readings to describe the result.
5. Save each variant patch before reverting temporary edits. Supply capture, sidecar, readings, patch, variables and parameters in round JSON under `.playtest/`. Build with `npm run playtest:judge -- <round.json>`. The builder binds reports to capture hashes, refuses capture mismatches and unmet constraints, then records a random seed/order before writing the sheet to a fresh `.playtest/rounds/<id>/`. On rejection fix the inputs; do not disable checks. Doctor/smoke now provide readiness and canary checks; use doctor `--probe` to check context display scale. They do not replace the manual matched-pose capture protocol.

A saved earlier round keeps its original tuning mode and tolerance when revealed. Current inputs follow the comparison modes above.

## Owner choice and exact reveal

Open the resulting `sheet.html` for the owner. Check that the one-scenario grid fits their screen, and walk them through full-size views, Back to comparison, 1:1 centre crops and greyscale/deutan/protan toggles if needed. Before the choice show neutral letters only; keep variant descriptions and readings hidden. Ask for a letter or `none` and a short phrase. If the reply is ambiguous praise rather than a pick, clarify; never infer A or B from “pretty good”.

Write only the owner's supplied feedback to a local UTF-8 words file, preserving spelling, punctuation, whitespace and line endings; do not append a newline or improve their prose. Run:

```bash
npm run playtest:judge -- reveal .playtest/rounds/<id> <A|B|C|D|none> --words-file <words-file>
```

The reveal copies those bytes, shows the owner's words and makes descriptions/readings available in folds. Explain that readings help detect failed captures and brightness imbalance; the owner's preference needs no numerical justification. `none` records a decline and creates no entry draft; a dry run also creates none. If the owner defers instead of choosing, leave the round unrevealed and the task pending. A recorded pick cannot be overwritten with a different answer; use a new round for reconsideration.

A letter in a real round produces `entry-draft.json`, not a publishable library entry. Follow the library's canonical completion, asset-budget and validation procedure; preserve parsed `owner_words` byte-for-byte against the words file. Retain parameters, shuffle, rebuildable patches and only our game captures in the library. Reference-game pixels stay private under ignored `.playtest/`. An entry starts as `preference_among_options`; promote to `stated_requirement` only on the owner's explicit words. Bundle picks need single-variable attribution before claiming which component mattered. Supersession also needs owner instruction. Do not add an entry for agent taste or a declined round.

## Further rounds, on request

Keep each follow-up single-variable: tone mapping; fog density; key light; rim light; outline; antialiasing on/off with separately measured headed cost. Owner-named alternatives go on a further sheet. The owner may nominate a real-game still: study it privately, record descriptive targets and compare game captures without committing its pixels. Motion, sound and interaction feel require separate real-time evidence, not a still-sheet conclusion.

The [shader-skills project](https://github.com/gokayfem/shader-skills) is credited for its patterns of isolating an effect in an editable study, inspecting diagnostic views and challenging it in another shot. This workflow adopts those study patterns only; GLSL Lab is reference material, and no GLSL bundler, texture pipeline, external shader code or reference pixels are imported. For a proposed code reuse, check the actual file's applicable terms separately from visual-reference metadata.
