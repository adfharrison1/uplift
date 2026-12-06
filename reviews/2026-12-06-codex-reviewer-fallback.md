# Codex reviewer fallback wording review — 6 Dec 2026

Scope: the owner-requested edit to `.agents/skills/uplift-review-gates/references/subagent-reviewer-models.md`. The final Codex fallback uses whichever model and reasoning setting the parent session is using. No earlier implementation or pending task review is covered by this record.

## Independent reviewers

Each lens first attempted the canonical `GPT-5.6-Sol` choice at high reasoning; both launches failed as unavailable. Each then successfully launched a separate reviewer with model/reasoning overrides omitted, inheriting the parent. The owner described the parent as GPT-6.1-Sol medium; the harness did not expose the underlying identity, so that identity is not independently asserted.

- **Fidelity:** `/root/fallback_wording_fidelity`, read-only. Compared the policy diff to the owner request, protecting framework choices, counts, lenses, concurrency and separate reviewer semantics. Final result: PASS, no fidelity findings.
- **Coherence:** `/root/fallback_wording_coherence`, read-only. Checked the dispatch recipe against the tool schema, reasoning defaults, exhaustion language and review isolation. Initial findings and fixes are below. Final result: PASS, both findings resolved.

Both initial reviewers launched before either returned conclusions; neither received the other's report. They independently rechecked the final diff after corrections. Their initial full-context launches succeeded; the final documented fresh-context recipe is supported by the tool parameter definitions but was not separately execution-probed in this check.

## Findings and dispositions

| Finding | Disposition |
| --- | --- |
| Exhaustion still said “every slug,” potentially omitting the unpinned inherited step. | Fixed: success/retry/exhaustion wording refers to fallback steps, and every step including parent inheritance must fail before primary replacement. Independently rechecked and passed. |
| Full-history forks could expose prior reviewer conclusions in later waves. | Fixed: omit model/reasoning overrides but use `fork_turns: "none"`, with a self-contained brief and evidence paths excluding other reports. Independently rechecked and passed. |

Parent inheritance changes model selection, not reviewer independence or required counts. Other framework choices are unchanged. The high-reasoning default explicitly defers to the parent's reasoning setting for this fallback. Model identity is recorded only when known, without guessing.

## Integrity and validation

Only the canonical policy and this review record belong to this edit; other pending working-tree changes were preserved. Root/section guides already point to the canonical policy, so no duplicate model lists or capability edits were added. Design status/fact-home/roadmap/dispositions and owner wording remain unchanged.

Full `npm run verify` passed: format 3,116 ms, lint 4,710 ms, typecheck 4,254 ms and tests 53,941 ms. Final wording corrections also passed targeted Prettier checking and diff whitespace checks. Durations are observations, not assertions. No new tests mirror policy prose. Nothing is committed.
