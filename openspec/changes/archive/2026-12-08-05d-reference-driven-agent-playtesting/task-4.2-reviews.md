# Task 4.2 — two independent task reviews

## Dispatch and briefs

Read the canonical reviewer-model policy before dispatch. Each lens first attempted `GPT-5.6-Sol` with high reasoning and received an unavailable-model error. Each then launched a fresh isolated reviewer with `fork_turns: none`, omitting model/reasoning to inherit the parent session. The harness did not expose a more precise model/reasoning identity; no slug is invented. Reviewers did not see each other's conclusions. Follow-ups below return to those same reviewers to confirm their own findings and the final scoped changes.

**Slot A, `/root/task42_correctness_fallback`:** correctness, adversarial inputs, failure containment and performance. Read-only review of doctor/smoke, package scripts, new tests and real-help fixture against task 4.2, D7 and spec; inspect caps/deadlines, no shell, occupied-port races, route order, real controls/contract reads, readiness, process ownership and SIGINT/orphan cleanup. No duplicate real browser/full verification.

**Slot B, `/root/task42_coherence_fallback`:** architecture, specification/types/coverage, document fidelity and coherence. Independently inspect those files plus root/test README/AGENTS, SKILL/play/judge and matrix; compare HEAD for no loss, navigation/status, root budget, actual behavior, offline operation, dependencies and planned probe/full resolution. Unrelated concurrent exploration edits excluded.

## Findings and adjudication

| ID | Source / severity / trigger | Disposition, fix and verification |
| --- | --- | --- |
| T42-R1-01 | A / P2 / rejected matrix assigned before validation; `external_skills: bad` escaped the component check and threw a path TypeError instead of reporting readiness. Newly authored tooling issue. | Fixed by primary in `doctor.mjs`: validate a temporary Zod candidate, check required controls/Playwright, assign only after success. Regressions cover string, null and malformed rows. A replayed the original reproduction and independently confirmed incompatible exit 1 without throwing. |
| T42-R2-01 | B / minor / accepted T32-P-01 required reporting drawtext capability, but doctor checked only versions. | Fixed by primary: optional FFmpeg filter check reports overlay capability separately; absent drawtext degrades overall state while extraction helper remains compatible. Fixture covers this distinction; real doctor reports exactly that justified degraded state. B confirmed fix. |
| T42-R2-02 | B / minor / matrix canary prose still called delivered smoke planned. | Fixed the description only, retaining planned full-reference validation and future fixture selection. B confirmed fix; matrix/governance semantics unchanged. |

No findings deferred or rejected. Newly authored issues were fixed within this approved task, not silently shipped or moved into another task. Prior accepted capability limitation remains retained in its original inventory record; this report supplies its delivered consumer evidence without rewriting history.

## Independent results and follow-ups

A's initial result was FAIL for T42-R1-01; remaining bounded-output, shell-free argv, pre-navigation guards, real movement, contract reads and owned/native cleanup paths passed. After the fix A returned PASS, reproduced the malformed case successfully and found the optional drawtext behavior coherent.

B's initial result was FAIL for T42-R2-01/02; remaining architecture, task/spec scenarios, three implementation files, dependencies, offline operation, navigation and no-loss passed. Root independently measured 1,042 → 1,044 words. After fixes B returned PASS and independently ran 35 focused tests successfully outside the sandbox; its initial sandbox run encountered the same process-table `spawn EPERM` restriction.

Both reviewers noticed that a primary status brief claimed CLI cwd had changed when an automated replacement had missed the formatted source. The primary acknowledged the discrepancy, actually changed `withBrowser` to use its ignored run directory and added a success-case assertion for every Playwright command's cwd. Both then returned a final PASS on that actual source: close/list use the same wrapper, session lookup stays consistent and PID/group ownership is independent of cwd. No adverse cleanup effect or remaining findings.

The owner subsequently requested excluding generated `.playwright-cli/` from Git. The one-line ignore rule was checked with `git check-ignore`; no previously tracked artifacts were removed. It is an additional local-artifact safeguard, not a change to tested browser cleanup or workflow authority.

Primary adjudication: all three verified findings fixed, retained and independently confirmed. Final task evidence is in [the evidence report](task-4.2-evidence.md). Native cleanup proof uses controlled processes; real smoke/capture/port evidence is separate. Neither reviewer substituted for the owner or selected art direction.
