# Delivery review procedure

## Scoped delivery

Read [the base policy](../../../../AGENTS.md#worktree-and-documentation-policy), the relevant section guides and the supported entry points. A scoped request to commit supplies owner authority. Prepare the ordered intent, verify the exact combined candidate and use the enabled guards. Preserve unrelated edits in the working tree and index. Keep each changed test step immediately after its production step. Push only on explicit request. [Working and delivering](../../../../README.md#working-and-delivering) describes the commands.

Use the policy's review count and cover all six dimensions across the independently owned briefs. Include intended scope, base, exact candidate, checks, evidence paths and exclusions. Read [reviewer model fallback](subagent-reviewer-models.md) before dispatch. Keep initial reports independent. Reproduce load-bearing claims, record every disposition and disagreement, recheck changed evidence, and record G1–G6 against the final revision. Periodic reviews, design assessment and document integrity follow their specialist procedures.

## Six review dimensions

1. **Adversarial:** malformed inputs, edges, races, G2 trust boundaries and G4 failure containment.
2. **Architecture and adherence:** inward imports, zero-`any`, registry contracts, spec behavior, hierarchical README/AGENTS and document integrity.
3. **Performance:** G3 allocation and cloning costs, algorithmic scaling, 2019 Intel i7 / 16 GB, 60 FPS and measured verification timing.
4. **Testing:** G6 positive, boundary and negative coverage, deterministic local tests, `<3s` suite target and actual consumer assertions.
5. **Logic and simulation integrity:** mathematical/bitwise correctness, reducer purity, state invariants and actual end-to-end consumers (G1).
6. **Design coherence:** accepted owner wording, pillars/rules spine, design notes and roadmap, thematic consistency and future integration.

## Optional proposals

Read the design notes, status index, roadmap and inbox for affected work. State scope, alternatives, decisions needed, scenarios and how verification reaches the real consumer. Ask the independent proposal reviewer to assess architecture and determinism, trust and failure boundaries, hardware fit, completeness and evidence readiness, player consequences and accessibility, and future integration. Apply the proposal review count from the base policy. Resolve findings and obtain owner approval before implementation.

When a delivery affects what an agent can perceive, identify, control, reproduce, compare or modify, trace it to the [playtest maintenance matrix](../../uplift-playtest/references/maintenance-matrix.yaml). Record a reason for unaffected work, named evidence for compatible work, or skill, contract, matrix and test changes for modified work. A new surface needs its path globs, checks and canary. Record unverified impact with the missing evidence.

## Compact evidence package

The default tracked package is **one task evidence report and one review record**, reusing any required change-wide scenario matrix and review manifest. The task report contains scope, finding IDs and dispositions, commands with observed outcomes/counts, relevant measurements, fix references and limits. The review record preserves each independent reviewer’s identity, brief, findings, disagreements and final disposition in separate sections; multiple manifest entries may reference that same file. Review counts count independent judgments, not files.

Keep routine stdout/stderr, intermediate retries, full CLI response dumps, draft reports and one-off diagnostic scripts in ignored scratch space or temporary storage. Summarize the meaningful failure, cause and regression in the task report. If an essential failure cannot be explained by that summary and a maintained regression test, retain one minimal reproducer or excerpt and state why it is needed. Do not create a tracked transcript per command or rename executable probes as `.txt` to retain them. Reuse the ledger's structured history instead of duplicating full command responses; use commit references or one small binding table rather than repeated hash inventories.

Consolidate and review the package **before staging evidence, recording digests or transitioning defects to verified**. Freeze referenced reports; later substantive work uses a concise supplement, not copies of earlier reports or repeated green logs. Committed evidence and history stay intact. Owner-requested consolidation of uncommitted evidence must preserve findings, independent judgments and operation order, rebuild affected uncommitted references through checked commands, and pass reconciliation before old files are removed.

## Persistent findings and bootstrap G5

Keep stable finding IDs and retained repository evidence. Each finding record includes:

- source report/anchor and a self-contained claim;
- severity, gate/scenario, concrete trigger, and code defect versus process/document finding;
- disposition (`accepted`, `fixed`, `rejected`, `deferred`, `blocked`, or `unverified`), rationale, fixing owner or explicit unscheduled state, and revisit condition/blocker when relevant;
- fix reference or content digest, test command/result/evidence path, independent reviewer/brief/result/evidence path;
- changes in disposition with their reason, preserving earlier evidence and disagreement.

Do not label a fix verified until its fix, passing tests and independent review are all recorded. Do not drop minor defects. Process/document findings receive explicit dispositions rather than invented runtime-defect entries. Rejected decisions remain visible.

Use the checked defect commands to record defects and run `npm run defects -- reconcile --check` at delivery checkpoints. Keep evidence immutable after recording its digest. Resolve defects through the checked command with accepted fix, test and review evidence. Keep process and documentation findings in the review record with explicit dispositions.
