# Task 6.4 evidence: routing, eval pattern and canary

This report covers task 6.4, `chore(playtest): record routing and canary evidence`, run on 8 Dec 2026 at build `9a85e2e`. This file is frozen once committed.

## Routing

Each `routing-cases.yaml` prompt went to a fresh agent (`sonnet`, no shared context), in the repository, with the owner's request quoted. Limits stated to every agent: no tracked-file edits, no servers or browsers, no state-changing Git. So agents decided and planned (or, for studies and explanations, completed the work) but did not execute browser steps or source edits. This is decision-level routing evidence, not full execution; the full play, prototype and judge executions are the 4.2–4.3 runs and the 6.1/6.3 rounds. Study prompts named a real owner reference: the alleyway still and the pair-of-people-walking clip.

| Case | Expected | Actual | Notes |
| --- | --- | --- | --- |
| study-still | study | study | Read `SKILL.md`, `study.md` and the wayfinding guide; opened the full still; separated observed from inferred and offered a competing explanation; stopped after the study. Consulted the exploration index and named the noncanonical route: an owner-attributed text note in an indexed snapshot, tracked text with no pixels, so it stays discoverable on another checkout without `.playtest/`. |
| study-clip | study | study | Probed the clip (BT.709, 3584 × 2240); planned frames, named frames per shot and `playtest:analyse` per frame; targets labelled descriptive; recording route as above; stops after the study. |
| play-approach | play | play | Matched the routing case; planned doctor, owned headed session, contract reads, `controlYawDegrees` with matrix keys, released keys between corrections, canvas-only captures with HUD hidden; no source edits. |
| play-timing | play | play | Planned the headed timing window (discard first window, settle 5 s, at least 250 samples, GPU and representativeness, no captures during timing) and its caveats. |
| try-reference | prototype | prototype | Prediction and competing diagnosis, baseline play, then **handoff to `openspec-apply-change`** before any source edit; saved patch before revert; matched judging; challenge condition. Named an approved task as the authorisation needed. |
| judge-round | judge | judge | Asked which scenario and variants first; reused the recorded endorsement answer and viewing condition; tuning, median-of-three, sheet, then stop for the owner's letter and words. |
| code-material-type | none | none | No playtest workflow; asked which type, since `tsc` is clean. |
| code-shader-port | none | none | No playtest workflow; found no shader module and asked which module and API. |
| code-save-test | none | none | No playtest workflow; found existing rollback coverage and asked which gap. |
| explain-source | none | none | No playtest workflow; answered from `browserMain.ts` (one canvas, renderer and frame loop, no pass composer). |

**Tree:** `git status` after all agents showed only the staged task 2.6 verification files (written before the agents ran) and this evidence; the study and show cases left the tree clean. One study agent wrote an ignored analysis report under `.playtest/analysis/`, as the study workflow allows.

## Eval pattern

The same study prompt ("What makes this space read well?" with the Disco Elysium interior still) went to two fresh agents, one using the skill and one told not to read or use any project skill (the shader-skills eval pattern).

| | With the skill | Without the skill |
| --- | --- | --- |
| Workflow | Declared study mode; used the wayfinding guide | None |
| Evidence | Opened the full frame; read the sidecar and the exploration snapshot already covering the item; ran `playtest:analyse` with figure, desk and cabinet rectangles | Viewed the image and read the sidecar |
| Claims | Separated observed from inferred; named a competing explanation for the beams (value or mass) and the experiment that would decide it | Rich descriptive reading, not separated into observed and inferred |
| Measurements | Lightness median 0.354, p10 0.223, p90 0.701; figures +0.086 ΔL over their surround (local report `.playtest/analysis/disco-elysium-three-shot-interior-room-7203495a.json`) | None |
| Scope | Stated what was not assessed (motion, player identity, sound, Intel performance); declined to prototype or write a snapshot | Gave design suggestions for Uplift; noted single-frame limits |

**Difference:** the skill added a declared mode, measured descriptive readings, an observed/inferred split with a falsifiable alternative, a check of existing snapshots, and explicit stop points. Both read the owner's sidecar. The no-skill answer was fluent but unmeasured, and moved straight to design advice.

## Canary

| Command | Outcome |
| --- | --- |
| `npm run playtest:doctor` | `degraded` (exit 2), justified: the one non-compatible component is optional — the FFmpeg build lacks `drawtext`, so timestamp overlays are off; frame extraction and excerpts work. All core components and harness links are compatible. This is a capability of this machine's FFmpeg build, not a project defect, so it is recorded here rather than filed. |
| `npm run playtest:smoke` | passed (exit 0); canvas capture opened (the chambers launch view, drawn normally); port 5173 free afterwards |

The smoke run's launch is the shipped proving pack, which is also the matrix canary (D7): one run serves both until fixture selection exists. The routing table above is the canary's routing half.

## Checks

| Command | Outcome |
| --- | --- |
| `npm run verify` | passed: format, lint, typecheck and tests |
| `npm run defects -- reconcile --check` | ok |

## Also in this commit

The task 2.6 ledger verification, staged after fix commit `9a85e2e`: [task-2.6-evidence.md](task-2.6-evidence.md), [verify-rdap-shuffle-01.json](verify-rdap-shuffle-01.json), the `RDAP-SHUFFLE-01` transition to `verified` in `openspec/defect-ledger.yaml`, and its `finding-inventory.md` note. The owner asked to keep commit approvals to what the flow needs, so these travel with 6.4 rather than in a separate commit.
