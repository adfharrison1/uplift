# Task 6.3 evidence: round three, character and wardrobe distinction

This report covers task 6.3, `docs(design): record the wardrobe round`, run on 8 Dec 2026 at build `8def9c3` (full id in the round record). Round media, sidecars, patches and the sheet stay under ignored `.playtest/` (`rounds-input/wardrobe/`, `rounds/wardrobe-round-1/`). This file is frozen once committed.

## Owner words (verbatim)

- **Brief:** `go ahead, propose the property but also remember that wardrobe is not fixed right now, and none of this should constitute design decision` (SHA-256 `40321a67…7fa2`). The owner delegated the choice of property; the primary proposed the operative's cloak value.
- **Pick:** `C`, with words `i choose C - remember this is not a design decision` (SHA-256 `64a540e9…731f`). The reveal copied these bytes into the round record; a byte comparison with the words file is true. Both statements appear byte-equal in `design/look-library.md`.

**Outcome:** a pick in a skill-test round, as in 6.1: not a wardrobe decision, so no `entries.yaml` entry, capture or patch was published, deviating from the task's file list; the local `entry-draft.json` stays unpublished. The look library records both statements as a non-entry note.

## Before the round

- **Play through real controls:** the operative was walked with real keys into the yard and against the north wall at the chambers doorway jamb, at default zoom, and paused with `P`. Opened: `rounds-input/wardrobe/play/incumbent-0.png`.
- **Cues that travel with the figure versus the room** (figure-to-ground from the operative's contract screen rectangle, scaled to capture pixels, against a 50 % surround ring): the incumbent body reads inside L 0.213 against surround 0.220, ΔL −0.007. The body is almost the wall's value; only the light head (accent tone) separates the figure. Room cues (wall, jambs, floor) carry the scene's structure; the figure carries only head colour and silhouette edge.
- **Media helper on owner-supplied footage:** `npm run playtest:media -- probe` and `frames --count 12` on `resources/movement-and-interaction/pair-of-people-walking/pair-of-people-walking.mov` (3584 × 2240, 15.65 s), frames under its `evidence/wardrobe-round-scan/`. Opened: `frame-06.png`. Observation only: the two walking figures separate from a desaturated, snow-lit ground mostly by warm, saturated garment colours, as much as by value.

## Round

- **Variable:** the operative's `primaryColorHex` HSL lightness, hue (0.597) and saturation (0.12) fixed; single-variable. Variants were made as temporary edits to the content data (`starterHoldCharacterVisuals.ts`) with saved patches, rather than through the stage lab, so each is replayable; lab mode stays off for capture as the judge builder requires.
- **Scenario and pose:** as 6.1 but at default zoom: focus `[2.84, 0, -6.18]`, facing east (π/2), camera `[2.84, 6, 1.82]`, FOV 42°. Viewport 1000 × 700 CSS, device scale factor 2, renderer pixel ratio 1, antialiasing off. All 12 final captures share the pose and camera.
- **Shuffle:** seed `1970458812`, order `incumbent, value-034, value-048, value-062` (A–D). See the defect below.
- **Variants** (whole-frame median / p10 / p90 are 0.2840 / 0.2201 / 0.2871 for every variant; no lighting tuning was needed or applied, lights and camera held constant):

| Letter | Variant | `primaryColorHex` | HSL lightness | Figure inside L | ΔL against surround | Opened |
| --- | --- | --- | --- | --- | --- | --- |
| A | incumbent | `#2c3138` | 0.196 | 0.213 | −0.007 | yes |
| B | value-034 | `#4c5561` | 0.34 | 0.295 | +0.075 | yes |
| C | value-048 | `#6c7889` | 0.48 | 0.370 | +0.150 | yes |
| D | value-062 | `#929caa` | 0.62 | 0.444 | +0.224 | yes |

  Three captures per variant, reloaded and re-walked between them, gave identical readings; capture index 1 was kept (SHA-256: A `a7c4803f…`, B `6368df81…`, C `6c65dacb…`, D `25bf3455…`).
- **Patches:** saved before reverting (SHA-256: value-034 `f7bb8fa7…`, value-048 `2f2aeb5a…`, value-062 `b7510247…`, incumbent empty); each replays with `git apply --check`; `git status` was clean after each revert.
- **Frame timing** (headed, at the pose, unpaused, at least 250 samples; GPU `ANGLE (Intel, ANGLE Metal Renderer: Intel(R) UHD Graphics 630, Unspecified Version)`, representative for every variant): every variant 300–301 samples, median 16.7 ms, p95 17.5 ms, max 17.7–17.8 ms, 14 draw calls, 176 triangles.

## Defect found: `RDAP-SHUFFLE-01`

Both real rounds came out in the identity order, so A was the incumbent each time. `shuffled` in `scripts/playtest/judge-sheet.mjs` takes `value % (i + 1)` from the low bits of a 32-bit LCG: across 2,400 seeds (`s × 1789 + 7` for `s` in 0–2399) it reaches only 12 of 24 four-variant orders and returns the identity order 198 times (about 8 %; an independent check over seeds 0–2399 found 202); both real seeds map to the identity. Filed in the ledger as major, owned by this change, through `npm run defects -- add` (input [defect-rdap-shuffle-01.json](defect-rdap-shuffle-01.json)). The rounds' picks and words are recorded faithfully, but their letter blinding was weaker than designed; both were skill tests, so no decision rests on them.

## Checks

| Command | Outcome |
| --- | --- |
| `npx vitest run tests/architecture/` | passed, 66 tests |
| `npm run verify` | passed: format, lint, typecheck and tests |
| `npm run defects -- reconcile --check` | `{"ok":true,"active":26,"resolved":59}` |
