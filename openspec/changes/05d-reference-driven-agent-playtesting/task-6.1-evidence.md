# Task 6.1 evidence: round one, the base look

This report covers task 6.1, `docs(design): record the owner's base-look round`, run on 8 Dec 2026 at build `3e97d3296cc81f20946b0bfc9f9292244bf9780a`. Round media, sidecars, patches and the sheet stay under ignored `.playtest/` (`rounds-input/base-look/`, `rounds/base-look-round-1/`). This file is frozen once committed.

## Owner answers (verbatim)

- **Endorsement question** ("treat the current look as endorsed, or open?"): `it is definitely not endorsed - in fact i weill be moving away from that look asap` (SHA-256 `a8fba076…930d0`).
- **Pick:** `D`, with words `I prefer D, but remmber this is only to test the comparison skill - this does not constitute design direction` (SHA-256 `64ffad10…06161`). The reveal copied these bytes into the round record; a byte comparison with the words file is true. Both statements appear byte-equal in `design/look-library.md`.

**Outcome:** a pick in a skill-test round. The primary read the owner's words as declining a library entry, so no `design/look/entries.yaml` entry, capture or patch was published, deviating from the task's file list; the generated `entry-draft.json` stays local, and the owner can still order an entry from it. The owner named no further options, so there is no further sheet.

**Task 6.2:** it follows a bundle pick, and D is a bundle, but this pick is not direction; its disposition is the owner's decision at this checkpoint. The look library records the endorsement answer and that this round created no entry. The owner then asked to keep further interaction to what the skill and flow need.

## Round

- **Scenario:** the glass yard from the gameplay camera, zoomed out with the player's `Z` control. The operative is walked with real keys (west, north to the wall, east along it) until the chambers doorway's left jamb stops it, then paused with `P`. Pose: focus `[2.84, 0, -6.18]`, facing east (`yawRadians` π/2, from the last held key at control yaw 0), camera `[2.84, 9.6, 6.62]`, FOV 42°. All 12 final captures share the pose and camera to within 1e-9 m. The yard walker NPC is free to move between captures and is not part of the pose check.
- **Capture parameters:** viewport 1000 × 700 CSS, device scale factor 2, renderer pixel ratio 1, antialiasing off; images 2000 × 1400. Screen 1792 × 1120 CSS at 2× (recorded at the 3.3 dry run). The capture driver first recorded a 960 × 600 viewport that the launcher does not use; the sidecars' `capture_params.viewport` was then set to each sidecar's own captured `summary.canvas` size (1000 × 700), with no other field changed, before the sheet was built.
- **Shuffle:** seed `1248905412`, order `incumbent, five-band, smooth, surface` (A–D).
- **Variants and tuning** (median / p10 / p90 perceptual lightness; incumbent 0.2384 / 0.2205 / 0.2840; tolerance 0.05):

| Letter | Variant | Retained parameters | Tuning pass | Readings |
| --- | --- | --- | --- | --- |
| A | Shipped three-band toon (incumbent) | ramp 45/135/235 | — | 0.2384 / 0.2205 / 0.2840 |
| B | Five-band toon ramp | ramp 45/90/135/185/235 | t0 retained | 0.2384 / 0.2062 / 0.2840 |
| C | Smooth `MeshStandardMaterial` | roughness 0.9, ambient × 1.25, key × 1.1 | 1/1, 1.25/1.1, 1.6/1.0 (ambient barely moves lightness) | 0.2384 / 0.1924 / 0.3002 |
| D | Smooth plus procedural worn surface (seeded value noise generated in code, no external pixels) | as C with key × 1.3, surface low 0.72 | 1.25/1.1, 1.6/1.0, 1.25/1.3 | 0.2384 / 0.1913 / 0.2962 |

  Each variant's readings were measured from its own captures. Three captures per variant, reloaded and re-walked between them, gave identical readings, so the median-of-three choice was degenerate and capture index 1 was kept. The shared median 0.2384 is the dominant floor and background lightness, which the tuning left in place; the variants differ in p10 and p90.
- **Patches:** saved before reverting (SHA-256: five-band `c38e7bd5…`, smooth `2e769c30…`, surface `6fc3be6d…`, incumbent empty). Each replays with `git apply --check` against the build commit; `git status` was clean after every revert.
- **Frame timing** (headed, at the pose, unpaused, at least 250 samples; GPU `ANGLE (Intel, ANGLE Metal Renderer: Intel(R) UHD Graphics 630, Unspecified Version)`, representative for every variant):

| Variant | Samples | Median ms | p95 ms | Max ms | Draw calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- |
| incumbent | 294 | 17.0 | 18.0 | 19.0 | 18 | 232 |
| five-band | 301 | 16.7 | 17.5 | 17.7 | 18 | 232 |
| smooth | 294 | 17.1 | 17.9 | 18.3 | 18 | 232 |
| surface | 300 | 16.7 | 17.5 | 17.7 | 18 | 232 |

  Frame intervals show missed frames, not GPU headroom.

## Checks

| Command | Outcome |
| --- | --- |
| `npx vitest run tests/architecture/` | passed, 66 tests |
| `git status --short` after the round | clean apart from this task's documentation |
| `npm run verify` | passed: format, lint, typecheck and tests |
| `npm run defects -- reconcile --check` | `{"ok":true,"active":25,"resolved":59}` |

## Independent reviews

Two reviewers on `sonnet` (Claude list step 1), read-only and blind to each other. Evidence fidelity: every number, hash and owner word matches the local files; no high or medium findings. Process and documents: the round follows D5 and the judge guide; findings on the unrecorded outcome, the 6.2 disposition, the library notes' status and missing evidence lines were fixed in this task. Dispositions: rows T61-* in `finding-inventory.md`.

## Workflow observations

- The judge builder rejected the first round on mismatched capture parameters, which caught the driver's wrong viewport before any sheet existed.
- Exact pose matching needs clamped positions: feedback walking reaches about 0.1 m, while the builder demands 0.01 m.
- The capture driver is scratch tooling, not committed; a reusable capture command remains unshipped.
