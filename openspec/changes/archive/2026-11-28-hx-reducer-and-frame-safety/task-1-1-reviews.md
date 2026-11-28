# Task 1.1 independent reviews

Two Grok reviewers (correctness/logic/edges and architecture/spec/types/coverage). Controller verified each finding; dispositions recorded before owner approval.

## Correctness — `reducer_task1_correctness`

| ID | Disposition |
| --- | --- |
| T1.1-01 | **Fixed.** Domain README orbital paragraph now documents reason codes, not throws. |
| T1.1-02 | **Fixed.** Coordinator comment restored to paused skip until task 2.1. |
| T1.1-03 | **Accepted.** Fourth source file is `SimulationCoordinator.ts` return plumbing only; no pause-behavior change. |
| T1.1-04 | **Fixed.** Added `unknown_prop`, schema-invalid continuation, and orbital prefix tests. |

## Architecture — `reducer_task1_architecture`

| ID | Disposition |
| --- | --- |
| T11-DOC-ORBITAL | **Fixed.** Same README update as T1.1-01. |
| T11-DOC-DISPATCH-COMMENT | **Fixed.** Same as T1.1-02. |
| T11-G6-UNKNOWN-PROP | **Fixed.** New domain test. |
| T11-G6-SCHEMA | **Fixed.** New domain test (`weight: 2`). |
| T11-G6-ORBITAL-BATCH | **Fixed.** Orbital rejection test prefixes pressure apply. |
| T11-TYPE-INVALID-CAST | **Fixed.** `RejectedWorldEffect.effect` is `unknown`; schema failures store raw input. |

Verify: `npx vitest run tests/unit/domain/WorldEffectReducer.test.ts` — 7 passed. Full `npm run verify` with tasks 2–4 stashed: format/lint/typecheck PASS; `docs_truth` validator timed out once at 5658ms (628/629 unit tests passed).