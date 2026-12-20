# Delivery review procedure

## Scoped delivery

Read [the base policy](../../../../AGENTS.md#worktree-and-documentation-policy), the relevant section guides and the supported entry points. A scoped request to commit supplies owner authority. Prepare the ordered intent, verify the exact combined candidate and use the enabled guards. Preserve unrelated edits in the working tree and index. Keep each changed test step immediately after its production step. Push only on explicit request. Use the [attestation procedure](#review-attestations) to prepare, and [Recover delivery](#recover-delivery) for registered intents.

Use the policy's review count and cover all six dimensions across the independently owned briefs. Include intended scope, base, exact candidate, checks, evidence paths and exclusions. Read [reviewer model fallback](subagent-reviewer-models.md) before dispatch. Keep initial reports independent. Reproduce load-bearing claims, record every disposition and disagreement, recheck changed evidence, and record G1–G6 against the final revision. Periodic reviews, design assessment and document integrity follow their specialist procedures.

## Review attestations

An attestation records who reviewed a particular change, what they assessed, what they found and how the findings were resolved. The implementing agent prepares it from the independent review report. Start clear, scoped fixes when asked. Use this process when preparing a commit, whether the work started directly or used an optional Superpowers plan. Keep private plans outside the delivery.

1. **Establish the review scope.** Include the production changes and accompanying tests in one delivery. Order prerequisites before consumers and put each test step immediately after the production step it covers. Describe the candidate from the target checkout with the pinned Node runtime.

   ```sh
   node scripts/delivery.mjs prepare --draft /absolute/scratch/draft.json
   ```

   | Draft field | What to supply                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
   | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `id`        | A local delivery ID of 1–80 lowercase letters, digits, underscores or hyphens, starting with a letter or digit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
   | `base`      | The full commit ID at the head of the branch to deliver on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
   | `scope`     | Unique repository-relative paths for the selected changes. Include both paths for a move. Preserve unrelated hunks in partially selected files.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
   | `steps`     | Ordered records with `kind`, `message`, `testsFollow` and `patch`. Use `production`, `test` or `documentation` for the kind. The message is the exact commit message, trimmed and up to 200 characters. A documentation step contains only Markdown paths. Set `testsFollow` to `true` on production steps with an immediately following test step. Supply each Git patch as a string against the previous step’s tree. Generate a patch that includes each selected new file as well as changes and deletions. An optional `formatPatch` records the expected formatter changes to that step’s existing paths. |

   The draft command reports the ordered trees, final tree, policy, binding, checks, review count, risk categories and `coverageRisk`. It uses a temporary index and writes Git objects. The normal index stays available for existing work. The policy committed at the base sets the obligations for each step and the combined candidate.

2. **Commission independent reviews.** Give reviewers the original request, intended behavior, exact combined changes and ordered steps, architectural constraints, retained knowledge and applicable specialist instructions. Include what they should assess and where they can find evidence. Collect separate first reports before sharing conclusions. Use the [compact evidence package](#compact-evidence-package) to retain the briefs, original reports and disagreements.

3. **Convert the reports to JSON attestations.** Prepare one file for each independent reviewer. Use the exact draft binding and carry over the reviewer’s identity, brief and judgments. The following is a partial example. Replace the placeholders with actual facts and add all assessments and findings from the report.

   ```json
   {
     "kind": "review",
     "reviewer": "<actual reviewer identity>",
     "brief": "<brief given to the reviewer>",
     "binding": "<binding from draft output>",
     "verdicts": [
       { "area": "logic", "status": "verified", "reason": "<specific evidence from the reviewer>" }
     ],
     "findings": [
       {
         "finding": "<finding ID or precise description>",
         "findingDisposition": "fixed",
         "reason": "<correction and recheck evidence>"
       }
     ]
   }
   ```

   Use distinct reviewer identities. Across the reports, include the exact area values `adversarial`, `architecture`, `performance`, `testing`, `logic`, `design`, `G1`, `G2`, `G3`, `G4`, `G5` and `G6`. Give each verdict a reason and list each area at most once per report. The statuses are `verified`, `not-applicable` with a genuine rationale, and `unverified`, which blocks preparation. When the draft reports `coverageRisk: true`, every reviewer must assess coverage loss and bypass and record a `coverage` verdict of `verified`. Ask for a missing assessment.

4. **Resolve findings.** Use `fixed` after correction and recheck, `rejected` with evidence, `deferred` with a rationale and tracking where applicable, or `unresolved` for an open issue that blocks preparation. Preserve original reports and targeted rechecks. Escalate consequential unresolved decisions. If the binding changes, regenerate the draft and refresh affected reviews. Prepare fresh authorization and review attestation files for the new binding. Each must reflect actual authority or independent judgment that covers the revised candidate. Keep the original reports tied to what their reviewers assessed. A registered intent keeps its original binding and ID. Follow [Recover delivery](#recover-delivery) to cancel an unstarted intent or reconcile the existing prefix before preparing a replacement.

5. **Record authority and locate the evidence.** A scoped request to commit supplies authority for that scope. With implementation authority alone, stop before preparing a commit and obtain the owner’s scoped commit request. Record the actual authority and the draft binding and scope.

   ```json
   {
     "kind": "authorization",
     "origin": "<actual owner's scoped commit request or authority reference>",
     "binding": "<binding from draft output>",
     "scope": ["<exact repository-relative path from the draft scope>"]
   }
   ```

   Use `git rev-parse --absolute-git-dir` to locate this worktree’s Git directory. Store the JSON files below it, for example at `uplift-delivery/attestations/<id>/authorization.json` and `uplift-delivery/attestations/<id>/review-1.json`. Hash each saved file with `shasum -a 256 "$actual_file"`, then freeze its bytes. Use a path relative to the Git directory and the lowercase digest. Keep these candidate-bound files outside the patch. Include any tracked reports in the reviewed scope only when the delivery calls for them.

   ```json
   {
     "kind": "private",
     "path": "uplift-delivery/attestations/<id>/review-1.json",
     "sha256": "<SHA-256 of the exact saved file bytes>"
   }
   ```

6. **Prepare delivery.** Start the full input with the same `id`, `base`, `scope` and `steps` as the draft input. Add the following fields. Copy each attestation’s field values and array order exactly, omit its outer `kind`, and add its locator under `evidence`. The locator keeps its own `kind`.

   | Full input field | JSON shape                                                                                            |
   | ---------------- | ----------------------------------------------------------------------------------------------------- |
   | `authorization`  | Object containing `origin`, `binding`, `scope` and `evidence`.                                        |
   | `reviews`        | Array of objects containing `reviewer`, `brief`, `binding`, `verdicts`, `findings` and `evidence`.    |
   | `blockers`       | Array of open blocking reasons. Prepare succeeds only when it is empty and the remaining checks pass. |

   ```sh
   node scripts/delivery.mjs prepare /absolute/scratch/input.json
   ```

   Full preparation validates the attestations, runs the base policy’s checks on the exact candidate in an isolated checkout, generates check evidence and registers the intent. It installs locked dependencies from the local npm cache. Continue using `npm run verify` during development. Preparation records its own checks.

7. **Commit and confirm archival.** Stage only the next reviewed step. If unrelated changes are staged, initialize a separate index from the current `HEAD` and use the same `GIT_INDEX_FILE` for staging, checking, committing and recovering. The branch advances for both indexes. Reconcile the normal index against the new `HEAD` while preserving unrelated staged hunks. Run these commands with the enabled guard hooks for each step.

   ```sh
   node scripts/delivery.mjs check
   node scripts/delivery.mjs commit
   ```

   Read back the receipt after the last step. In the worktree Git directory under `uplift-delivery/intents/<id>/`, check that `receipt.json` lists the expected `completed` commits and that its `archiveSha256` matches the digest of `archive.json`. On interruption, follow [Recover delivery](#recover-delivery). The tooling checks evidence bytes, recorded fields, coverage, the actual parent, index, commit message and completion. The implementing agent is responsible for confirming owner authority and reviewer independence and for reconciling the substantive judgments.

## Recover delivery

Inspect `git status --short` and the current commit before retrying a failed step. Use the original checkout, intent ID and effective index. Confirm authority and that the original Git attempt has stopped. For alternate-index delivery, keep the same `GIT_INDEX_FILE` for check, commit and recovery.

```sh
node scripts/delivery.mjs recover <local-intent-id>
```

- If Git created an approved prefix, recover that progress and inspect the next step before staging it. Stop on divergent history or unexpected staging. Preserve the index.
- If all steps committed, recover archival for the same intent. Read `receipt.json` and `archive.json` under `uplift-delivery/intents/<id>/` in the worktree Git directory. Compare `completed` with the expected commit sequence and `archiveSha256` with the digest of `archive.json`.
- If the intent is unstarted and the candidate changed, confirm `uplift-delivery/active.json` under the worktree Git directory selects that exact intent. Then use `node scripts/delivery.mjs recover --cancel` only when the guard permits. This command acts on the active intent. Prepare the revised candidate under a new ID with a fresh binding and relevant review evidence. If there is no intent, follow [Review attestations](#review-attestations) for an authorized new delivery. If the standard Husky hooks are inactive, run `npm run prepare` in the checkout and recheck with `node scripts/delivery.mjs check`. Restore any approved custom hooks through their existing setup.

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

## Project records

`npm run roadmap:next -- --json` validates the ordered roadmap against the portable record index and reports eligible work in declared order. The index retains historical active and archived identities. An optional proposal does not change the roadmap status. Record completed work with its evidence-backed review disposition. Historical completions retain their original receipt or evidenced review disposition. Validation links do not become dependencies. `npm run defects -- list --json` lists active records; add `--include-resolved` for terminal receipt records or `--status open` to filter. These commands are read-only.

Confirm that this checkout is the authorized record writer before any mutation. The tracked ledger is `project/defect-ledger.yaml`. The ordered roadmap is `project/roadmap.yaml`. IDs, severity, fixing owner and workflow status are separate. Open records enter through a JSON input containing `id`, `summary`, `source` (an array of path/anchor/description objects), `severity`, `status` and `fixing_change`. Parked inputs also require `parked_reason` and `revisit_when`; their owner may be null. Split findings use `parent_id`.

```sh
npm run defects -- add --file finding.json --expect-ledger-revision 0
npm run defects -- transition EXAMPLE --to in_progress --expect-revision 1 --reason 'Fix underway'
npm run defects -- transition EXAMPLE --to blocked --expect-revision 2 --reason 'Dependency unavailable' --blocker 'Required contract missing'
npm run defects -- update EXAMPLE --file patch.json --expect-revision 3 --reason 'Ownership adjudicated'
npm run defects -- reconcile --check
```

Mutation inputs must be repository-relative JSON files. Commands reject unknown fields/options, stale revisions, no-op changes and unsafe paths. Updates can add sources or change summary, severity, owner, blocker/revisit details and evidence. The transition graph is:

| From        | Permitted destinations          |
| ----------- | ------------------------------- |
| open        | in_progress, blocked, parked    |
| in_progress | open, blocked, verified, parked |
| blocked     | open, in_progress, parked       |
| verified    | open, in_progress, blocked      |
| parked      | open                            |

Every transition needs a reason. Use `--blocker`, `--revisit-when` and `--owner` for destination prerequisites. `--owner null` unschedules parked work. Leaving blocked or parked clears the obsolete current fields and keeps history. Verification uses `--evidence evidence.json` with a `fix_ref`, successful `tests` (command, outcome and locator) and independent `reviews` (reviewer, brief, disposition and locator). Git fixes use `{ "kind": "git", "commit": "<commit object ID>" }`. For tracked current evidence use `{ "kind": "repo", "path": "proof.md", "sha256": "<digest>" }`. For relocated evidence use a reachable commit, path and original digest. Existing change locators still resolve through the retained record index. The commands check evidence identity and leave semantic judgment to verification and review.

Verified ownership, summary and core evidence changes require a transition out of verified first. Supplementary evidence may be added while verification remains intact. Keep evidence files immutable: an externally changed historical digest fails closed, including a requested reopening. Restore the retained original bytes and put new evidence in a separate file before recording the new decision; never rewrite historical events to conceal the mismatch. Resolved records remain immutable in receipts; `defects reopen OLD --new-id NEW --owner example --reason 'Recurrence' --expect-ledger-revision N` creates a linked successor.

Reconciliation checks the historical receipts and detects incomplete defect resolutions. Writers within the checkout share an exclusive lock, hash rechecks and atomic replacement. For a stale lock, inspect its reported PID and confirm the writer has stopped before recovery.

Resolve a verified defect with the command below. The operation keeps its owner and evidence, creates one terminal receipt and advances the ledger once. Use the same operation ID and arguments to retry. A different request with that ID is rejected.

```sh
npm run defects -- resolve EXAMPLE --expect-revision 3 --expect-ledger-revision 12 --operation-id example-resolution --reason 'Independent verification passed'
npm run defects -- reconcile --repair --operation-id example-resolution
```

A prepared resolution blocks defect reads and further writes until repair verifies the preimages and finishes the operation. The repair command above selects the existing operation by ID. Finish with `npm run defects -- reconcile --check` and confirm exactly one terminal receipt and one ledger advancement. Test and review evidence can name a reachable Git commit, repository path and SHA-256 digest when the working file has moved.

The portable selector and index bind the accepted baseline and retained evidence. Preserve the original receipt bytes. A missing or corrupt selector blocks use of the store. Diagnose conflicts from the accepted revision and receipts before restoring a preimage.
