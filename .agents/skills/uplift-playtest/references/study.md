# Study a supplied reference

Study explains a reference and ends there. It does not launch or edit Uplift, choose an art direction, or turn a mechanism inferred from a screenshot into an implementation request.

## Inspect and record

Open the complete still before crops. For clips, use the media helper to sample coarsely, inspect representative frames, then revisit decision intervals and scene transitions. Name every measured frame (one per shot, agent-chosen with the reason or owner-chosen) and its timestamp. Do not imply that sampled frames describe an unseen interval.

Record the local item ID/package and inspected frame identifiers so findings can be traced to the owner's local evidence. Do not add `source` or `license` properties to reference metadata. Reference images and recordings remain private local material; do not repurpose them as game assets. Reading a reference is not permission to download/run an installer or vendor code. If proposing code reuse, check the actual file's applicable terms separately and do not exceed them; repository-level terms alone may differ. Keep this check out of curated visual-reference metadata.

Separate claims into **observed** (visible pixels or measured readings) and **inferred** (a possible mechanism), with uncertainty and an alternative explanation. Use one of the four [diagnostic guides](../SKILL.md#diagnostic-guides) for each claim, naming competing mechanisms and the observation that distinguishes them. Still-only work explicitly leaves motion, timing, sound and interaction feel unassessed. Hardware tiers measured on another machine do not establish a 2019 Intel Mac GPU budget.

## Descriptive numeric targets

Use `npm run playtest:media -- frames <local-clip> --count <n>` when needed; its frames are sRGB BT.709 full-range PNG and its manifest retains timestamps, cuts and source information. HDR/wide-gamut input is refused: request an appropriate export rather than silently treating it as sRGB. The helper does not assess sound.

Run `npm run playtest:analyse -- <image> --input <input.json>`. The input schema is in `scripts/playtest/analysis-core.mjs`; use its `ignore` rectangles for letterbox bars and overlays. Regions must be within the decoded image's pixel dimensions, not CSS display coordinates. First analyse without a palette to obtain dominant colours without roles; a second analysis may compare against a supplied resident-theme palette. Use a recorded existing palette without launching the build as an unrequested extra workflow; if none is available, disclose that comparison as unrun.

Retain each named frame's lightness median/p10/p90, bands and dominant colours; summarize each numeric metric by the median of its named-frame readings, weighting frames equally and listing those frames. Label this a median across frames, not a quantile of all pooled pixels. These targets describe one reference, not a pass threshold: scene content, framing, aspect ratio and colour/alpha/orientation handling can differ. Preserve the tool's caveats. For a later owner-requested reference target, retain `targets: { reference, lightness: { median, p10, p90 } }`. State the requested tolerance and the reference item's scope. Ordinary comparisons can retain these readings as context. Round preparation and reveal belong to the [judge workflow](judge.md).

## Deliver and stop

Give the inspected full frame/frame list, concise observed-versus-inferred claims, measurements with caveats, and a possible next experiment only if useful. Do not run that experiment or start baseline play without an explicit request. Keep reference images/frames/crops/sheets under `.playtest/`. If a finding is likely to be useful later, add an owner-attributed, noncanonical textual synthesis to an indexed snapshot in `notes/explorations/`; keep private media out of Git. Say which captures were actually opened and what remains unassessed.
