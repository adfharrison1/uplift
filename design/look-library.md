# Owner look library

**Status:** partial — the library home, validation and judge tooling are shipped. It has no entries: entries arrive only when the owner runs a real round and picks a variant as direction; no roadmap row schedules one.

This is the home for owner-sourced visual direction. [entries.yaml](look/entries.yaml) is the canonical data; this guide explains how to use it. The library starts empty. The judge-sheet layout dry run tested viewing controls and created no art-direction pick or entry.

## Owner authority and scope

Only an owner's actual pick belongs in the library. Record their words verbatim, including whitespace, punctuation and line endings; do not paraphrase them or turn an agent's aesthetic judgement into owner direction. A refusal (`none`) stays in round evidence and adds no entry. Descriptive instrument readings do not determine taste.

Each entry names its scope, such as base-look, lighting or wardrobe. A preference among options is not a general requirement. A bundle pick remains `preference_among_options` until a single-variable round confirms attribution; later rendering work must cite that confirmation before treating the preference as a requirement. Keep the original round kind and wording rather than rewriting the earlier decision.

Later briefs cite current entry ids and include the picked game capture as a reference. Check the entry's scope and status before applying it to another scene or system. Captures and parameters support a comparison; the patch against the recorded build commit supports rebuilding the option.

## Viewing conditions

The owner's answer during the judge-sheet layout dry run was `no preference`. No additional visual condition was specified. Ask again if the owner requests a different viewing setup; record their words rather than inferring a condition. Each round records its actual display size, scale and capture parameters. Colour, greyscale and colour-vision simulation views are available in the comparison sheet; their readings are descriptive.

## Entry record

The YAML root is `entries`, a list. Architecture verification in `tests/architecture/playtest_tooling.test.ts` validates the following fields and their relationships:

| Fields                          | Meaning                                                                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `date`, `scope`           | Unique lower-case entry id, calendar date in YYYY-MM-DD form and the decision's scope.                                                                                          |
| `status`, `supersedes`          | `current` or `superseded`, and an earlier entry id or null.                                                                                                                     |
| `preference_kind`, `round_kind` | `preference_among_options` or `stated_requirement`; `bundle` or `single_variable`.                                                                                              |
| `scenario`, `build_commit`      | Pack, stage and pose; full Git commit id against which the variant patches were made. Pose holds position, yaw in radians, camera position/target and field of view in degrees. |
| `capture_params`                | Viewport width/height in CSS pixels, device scale factor, renderer pixel ratio, antialiasing and GPU string (or null when unavailable).                                         |
| `shuffle`                       | Seed and ordered stable variant ids: index zero is A, then B, C and D. Preserve the round's pre-viewing record.                                                                 |
| `variants`                      | Two to four variants, each with a unique stable `id`, letter, description, named variables, parameter object, patch path, capture path, crop paths and descriptive readings.    |
| `owner_pick`, `owner_words`     | One of the present variant letters, and the owner's exact nonblank words. `none` is invalid here.                                                                               |

Keep pose, camera and capture settings matched even when brightness varies. Most comparisons can show real lightness differences. Apply a numerical limit during round preparation only for an explicitly requested controlled comparison.

Readings retain `descriptive: true` and perceptual lightness `median`, `p10` and `p90`, along with the other supplied analysis fields. These are not pass/fail judgements. A single-variable round names the same one variable for every variant. A bundle names all variables it changes. The stable variant ids preserve the existing judge command's shuffle mapping.

The judge command's `entry-draft.json` is working material, not an entry ready to publish. Complete the date and scenario identity, retain the GPU field, place the actual analysis content under `readings`, and copy game captures/crops and patches into the locations below. Keep the recorded shuffle and per-variant parameters. Do not add layout dry runs, references from other games, or a draft without an owner pick. Run architecture verification before committing an entry.

When serializing YAML, preserve the parsed `owner_words` string byte-for-byte against the words file used for reveal. Use escaped strings where necessary to preserve carriage returns or other exact characters; YAML block styles can change trailing newlines. Schema checks can reject blank words, but cannot prove their provenance, fidelity to a conversation, or the authenticity of a pick. Those remain review obligations.

## Assets and limits

- Game captures and crops live at `design/look/captures/<entry-id>/`, as PNG, JPEG or WebP. Each is at most 600 KB (600,000 bytes).
- Our own variant patches live at `design/look/variants/<entry-id>/`, with a `.patch` extension, and apply against the entry's `build_commit`. An unchanged incumbent may have an empty patch.
- The whole `design/look/` tree, including its index, patches and any unreferenced files, is at most 25 MB (25,000,000 bytes). Paths must stay within the entry's asset folders; symbolic links are refused.

The checks name entries with missing assets, invalid fields, bad shuffle mappings or oversized captures. Image signatures are checked locally without a decoder; inspection of the actual pictures and a successful patch replay remain part of a real round's evidence. Reference images, clips and crops stay in ignored `.playtest/` scratch space. Only their numbers, hashes and provenance may be retained; they never become library capture assets.

## Supersession and retention

An entry's status changes only on an owner instruction recorded in the superseding entry's words. The successor names the earlier id in `supersedes`; retain the earlier entry and its original wording, mark it `superseded`, and update this guide's index. Verification checks the link, predecessor status and absence of cycles; it cannot interpret whether the words authorize the change.

Do not automatically delete or prune captures when the size cap approaches. Moving superseded captures to an archived note requires an owner instruction and a retained trace of the decision. Keep rebuild evidence and all unique owner wording. Any future archive arrangement must retain valid entry asset references before passing verification.

## Incumbent look

Asked before the first base-look round whether to treat the shipped three-band toon look as endorsed or open, the owner answered (verbatim, 8 Dec 2026):

> it is definitely not endorsed - in fact i weill be moving away from that look asap

This answer is not an entry and states no replacement look; it only removes the incumbent's standing as a default to preserve.

## Skill-test rounds

The first base-look round (yard, four variants) tested the comparison workflow end to end. The owner picked a letter and stated (verbatim, 8 Dec 2026):

> I prefer D, but remmber this is only to test the comparison skill - this does not constitute design direction

So it is not an entry, the index below stays empty, and it must not be cited as visual direction or as a requirement. A later round can produce a real pick.

The first wardrobe round (operative cloak value, four steps) tested the same flow. The owner briefed it (verbatim, 8 Dec 2026):

> go ahead, propose the property but also remember that wardrobe is not fixed right now, and none of this should constitute design decision

and picked a letter, stating (verbatim):

> i choose C - remember this is not a design decision

It is likewise not an entry and not a wardrobe decision.

## Current index

No entries. No base look, lighting option or wardrobe distinction has been endorsed through the library yet.
