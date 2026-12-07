# Reference resources

Use these folders as a rough landing area for reference material you want to
study for Uplift. This is the local owner-supplied catalog. Media, sidecars and
derived evidence are ignored by Git; this guide and its blank templates are
tracked. Keep original media unchanged; copy it here only when you want it
grouped for this workflow.
If you are unsure where something belongs, put it in `_inbox`.

## Folders

- `_inbox/`: unreviewed items or material that could fit several topics.
- `worlds-and-spaces/`: rooms, settlements, routes, thresholds, props, and
  environmental storytelling.
- `characters-and-status/`: silhouettes, wardrobe, posture, social roles, and
  character groupings.
- `movement-and-interaction/`: gameplay clips showing approach, movement,
  interaction, cues, decisions, or consequences.
- `light-and-atmosphere/`: lighting, palette, weather, material contrast, and
  mood.
- `counterexamples/`: references that clarify what feels unclear, misleading,
  or unlike the direction you want.

Folders are prompts for sorting, not claims about what a reference means. Put
an item in the closest single folder; use tags in its metadata when it spans
topics. It is fine to start with only the folders you need.

## Add material first, label together later

You can initially copy files into a folder without renaming or annotating them.
When we review them, we can fill in a JSON sidecar based on what is actually
visible. Start from `item.template.json`; save a copy beside the media as
`<media-name>.reference.json`. For a group that shares provenance or a common
question, use `collection.template.json` as a small collection manifest.

Do not guess what a player inferred from a still. Record what is visible and
what question you want to investigate; we can add interpretations and
competing explanations during review. Keep `ownerReason` for the owner's
stated reason for saving the item; use `workingHypothesis` for an agent's
interpretation to test. For clips, note a time range if you
already have one in mind, but it is fine to leave it blank.

## Video storage

Keep each video reference in its own named folder under the closest topic
folder. Preserve the supplied clip unchanged at the folder root, beside its
`<clip-name>.reference.json` sidecar. Put analysis outputs under `evidence/`.
Pass an explicit `--out` path under that directory to `playtest:media`; use a
new output directory for each run and do not create ad-hoc folders at the root
of `.playtest/`:

- `frames/`: selected full-size stills, with source timestamps in filenames
  (for example `t-00m01.500s.jpg`). Keep only frames that support a finding or
  show a useful motion change; a directory of every decoded frame is noisy and
  duplicates the video.
- `contact-sheet.jpg` (optional): a quick overview of the selected frames.
  Keep a timestamp mapping beside it if the sheet itself cannot render labels.
- `excerpt.<ext>` (optional): a shorter interval when it makes review easier.
  Preserve source audio when present, and record the interval and any audio
  limitation in the sidecar.

Treat the clip as the timing and motion authority; frames are navigation and
annotation aids, not substitutes for watching it. Record the reviewed interval,
frame sampling rate, and which claims are visible from stills versus require
motion or audio. Do not infer cadence, foot contact, or sound from sparse frames.
Never overwrite the supplied media.

Example layout:

```text
movement-and-interaction/example-walk/
  example-walk.mov
  example-walk.reference.json
  evidence/
    contact-sheet.jpg
    timestamps.txt
    frames/
      t-00m01.500s.jpg
      t-00m02.000s.jpg
    coarse-scan/
      manifest.json
      frame-01.png
```

## What makes a useful item

Prefer material with a specific question attached, such as “Can I tell who may
enter this room before crossing the threshold?” Contrasts are especially
useful: clear versus ambiguous, public versus restricted, formal versus
improvised, or readable versus occluded. Include gameplay captures when the
question depends on player view or timing; concept art can still be useful for
mood or intended world identity, but label it as concept/reference art.

These materials are for design study; do not treat them as Uplift assets or
copy them into the game.

## Reusable findings

When an investigation surfaces a principle that could inform future work, add
the useful synthesis to a tracked snapshot under `../../notes/explorations/`
and add it to that directory's index. Keep owner impressions, direct observations,
agent interpretations and open questions distinguishable. Snapshots are
research context, not approved design or roadmap commitments. Do not add
`source` or `license` properties to reference metadata. Do not copy private
media or derived images into Git.
