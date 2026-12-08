# Task 3.3 — judge sheet and owner dry run

Implementation is uncommitted; the task checkbox remains open pending owner commit approval. The task touches three source/tooling files plus its focused suite: the new judge-sheet command, package script and two exported analysis decoding helpers. Root README and tests README/AGENTS describe the shipped command and its verification. No runtime code or library schema is changed.

## Verification and limits

- `npx vitest run tests/unit/tooling/PlaytestJudgeSheet.test.ts`: 20 passed, latest focused run 728 ms (before the evidence-only additions).
- Final `npm run verify` passed with the input-cap retry regression and separate 16 MiB saved-round cap: formatting 4135 ms, lint 4625 ms, types 3107 ms, tests 49182 ms. These are measured durations, not timing assertions.
- Initial verification failures were an unused test import, scratch Playwright YAML formatting, README inline-code references caught by documentation checks, and sandbox refusal to bind loopback in existing HTTP tests. The import and guide formatting were corrected; scratch output is removed; full verification runs with loopback access. No architecture assertion was weakened.
- `npm run defects -- reconcile --check`: ok, 25 active / 59 resolved. No new runtime defect was discovered; dry-run procedure and usability dispositions are below and in the paired review record.
- A real two-variant build at 1680×840 pixels per capture took 3230 ms with 117 MiB RSS observed at completion, including decoding and all eight views plus crops. This measures the image-generation path before the small viewer-page additions, on the developer machine, not a CI bound or a frame-time assertion. The command runs only on demand, caps at four images and reuses the analysis tool's 16-million-pixel cap; one decoded source and four RGB views are live per variant. No frame-loop cost is added. Maximum-size RSS and speed have not been measured.

## Consumer and owner dry run

Final scratch round: `.playtest/rounds/task-3-3-final/`. It uses the current build's paused chambers launch pose, two capture encodings (PNG lossless and JPEG quality 55), a recorded 1792×1120 CSS screen and 2× display factor, 840×420 CSS canvas, renderer pixel ratio 1 and antialiasing off. Each image is 1680×840 pixels. The focus yaw is recorded separately as zero from the unchanged launch state; the read-only contract does not expose it. Developer/diegetic overlays were temporarily hidden for the captures and restored afterwards. The source and analysis hashes are bound by the builder. Both captures pass blank/flat/uniform checks and the recorded median/p10/p90 tolerance. Source captures, sheet images, patches and intermediate rounds stay ignored under `.playtest/`.

The owner supplied `no preference` for screen/viewing conditions, so the MacBook-reported screen and scale were used. Feedback was gathered with a guided browser walk-through:

1. Side-by-side fit: `Yes, both fit comfortably`.
2. Greyscale/deutan/protan/colour controls: `Yes, all work`.
3. Initial navigation problem: `i cant click out of crop image`, then `An image by itself, with no buttons`. Bare-image links were replaced with local viewers carrying an explicit Back to comparison link. The crop toggle now says Back to full pictures when active.
4. Return-link check: `yes that works. the full size versions of each individual image could be bigger though`. Full-size views now open larger, with Larger, Smaller, 1:1 pixels and Fit window controls. Exact 1:1 remains the crop default.
5. Updated viewer feedback: `yes thats pretty good`.
6. Reveal fold: `that works - the capture readings are quite long - is it necassary? what would i use them for?`. The owner confirmed open/close works. The reveal was then shortened to variant descriptions and a compact dark/middle/bright summary; raw diagnostics and shuffle stay in a separate, closed Technical details fold. A focused regression preserves the separate closed fold. The page explains that the numbers check capture quality and fairness and do not justify the owner's taste.

The exact bytes `yes thats pretty good` were written without an added newline and passed to `reveal ... none --words-file ...`. This is layout feedback with no art-style pick, not an aesthetic refusal. The round is explicitly a dry run and no entry draft or library entry is created. The revealed page contains the owner's words and the descriptions/readings fold. Letter-pick draft generation and `none` suppression are separately exercised in the focused suite.

## Review and document integrity

[Paired review record](task-3.3-reviews.md) retains both requested briefs, the unavailable-model failures and primary adjudication under the canonical exhaustion exception. Neither independent slot succeeded; no independent review pass is claimed.

Guidance edits are additive: command/schema/capture usage in root README; suite capability and preservation rules in tests README/AGENTS. No paragraphs or owner wording were moved or cut. Status index, Where-facts-live table, roadmap ordering and design dispositions remain unchanged because this task implements the already-approved tooling and creates no art direction or library home. Root AGENTS remains 1049 words and config context is unchanged. Before/after counts observed for the initial additive guidance: root README 3387→3787, tests README 2003→2057, tests AGENTS 2194→2238; the final small viewer wording is not a new policy or budget exception.

## G1–G6 and task scenario trace

| Gate | Evidence and result |
| --- | --- |
| G1 consumer | npm command → validated round/sidecars/reports → persisted shuffle → lettered HTML/assets → owner local browser → exact feedback → reveal fold. Owner fit, accessibility and viewer feedback are above; fold open/close was confirmed by the owner; the subsequent shorter summary is covered by the focused regression. No library entry is published. |
| G2 trust | Named axes: malformed sidecars, stale report/capture hash, bad state/pose/settings, fifth variant, empty variable, path links, invalid owner words and conflicting picks. Bounded regular-file inputs, escaped revealed content, confined fresh outputs, no shell, offline CSP and neutral pre-pick HTML. Focused tests exercise the major refusal paths; local concurrent hostile filesystem writers are outside this single-operator tool. |
| G3 cost | On-demand offline build, at most four variants, bounded decode, per-variant transforms; observed real-build time/RSS above. No target-hardware maximum-size performance claim. |
| G4 containment | Tests inject decode failure (owned build directory removed, retry possible) and reveal publication failure (pick/words preserved, same reveal can retry). A 1 MiB owner-words regression verifies that an accepted input remains readable and retryable in the larger bounded saved-round envelope; oversized saved records are rejected before publication. Existing rounds and conflicting picks remain unchanged. |
| G5 findings | Process/usability findings have explicit dispositions in the paired review record and owner sequence above; no new runtime defect or ledger transition. Reconciliation passed. |
| G6 scenarios | Drawing/lab/paused/pose/settings refusals → parameterized sidecar test; retuning/blank flags → fairness test; seed-before-assets and blind sheet → shuffle test; exact words/retained draft → letter reveal test; none/dry-run suppression → parameterized reveal test; reference tuning/differences → reference test; fifth variant/report binding/empty variable → refused-input test; confinement/build cleanup → failure test; interrupted reveal recovery → recovery test; maximum accepted words remain retryable → input-cap regression. Browser fit/toggles/1:1 sizing were checked manually and then by the owner; explicit viewer return/zoom controls were iterated from owner feedback. The owner confirmed the fold works; the long-data complaint was addressed by a separate closed diagnostic fold. |

## Final checkpoint

Owner dry-run feedback is recorded and addressed. Final verification passed (four checks above), `git diff --check` is clean and defect reconciliation is ok. Only owner commit approval remains pending. No staging, commit, task completion mark, push or archive has occurred.
