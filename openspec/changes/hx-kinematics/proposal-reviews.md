# Proposal reviews — hx-kinematics

Three independent audits after artifact revision (strict validate PASS). Models: **composer-2.5-fast** (slots A–C; haiku quota unavailable).

## Slot A — architecture / adversarial / determinism

**Reviewer:** composer-2.5-fast ([5c6461ef-5a2e-4c2f-bcdb-fe055ab58889](5c6461ef-5a2e-4c2f-bcdb-fe055ab58889))

| ID | Sev | Disposition |
| --- | --- | --- |
| HXKM-PROP-A-01 | major | **fixed** — task 6 domain-primary; design outcome table |
| HXKM-PROP-A-02 | major | **fixed** — stale field list in design |
| HXKM-PROP-A-03 | major | **fixed** — Blocked vs Interrupted split in spec/design |
| HXKM-PROP-A-04 | medium | **fixed** — epsilon named in retarget scenario |
| HXKM-PROP-A-05 | medium | **fixed** — zero-speed Blocked channel in spec |
| HXKM-PROP-A-06 | medium | **deferred** — roadmap `kinematics` label sync at archive |
| HXKM-PROP-A-07 | minor | **fixed** — g6-trace extended |
| HXKM-PROP-A-08 | minor | **accepted** — golden baseline locked tasks 2–3 in design |
| HXKM-PROP-A-09 | — | **rejected** (positive) |
| HXKM-PROP-A-10 | minor | **deferred** — pack policy |

**Pass** after revisions.

## Slot B — completeness / G6 / atomicity

**Reviewer:** composer-2.5-fast ([1e44b7a4-28af-4d9b-8a49-f10d8b3fd1ff](1e44b7a4-28af-4d9b-8a49-f10d8b3fd1ff))

| ID | Sev | Disposition |
| --- | --- | --- |
| HXKM-PROP-B-01 | critical | **fixed** — MODIFIED carry-forward scenarios |
| HXKM-PROP-B-02 | high | **fixed** — Vitest paths |
| HXKM-PROP-B-03 | medium | **fixed** — g6-trace rows + telemetry scenario |
| HXKM-PROP-B-04 | medium | **fixed** — coordinator telemetry scenario |
| HXKM-PROP-B-05 | medium | **accepted** — hop/space task 8 after mode split (documented) |
| HXKM-PROP-B-06 | medium | **fixed** — >8 task justification in tasks header |
| HXKM-PROP-B-07 | low | **deferred** — apply-time file caps |
| HXKM-PROP-B-08 | low | **fixed** — embodied presence wording |
| HXKM-PROP-B-09 | info | **fixed** — truncation requirement shortened |

**Pass** after revisions.

## Slot C — game standards / extensibility

**Reviewer:** composer-2.5-fast ([520cd4ee-a779-4e69-9cd9-2aae5b4de81c](520cd4ee-a779-4e69-9cd9-2aae5b4de81c))

| ID | Sev | Disposition |
| --- | --- | --- |
| HXKM-PROP-C-01 | major | **fixed** — `teleportEntityIds` in design + task 8 |
| HXKM-PROP-C-02 | minor | **fixed** — glossary in design/spec |
| HXKM-PROP-C-03 | minor | **accepted** — proving slice defaults `idle` |
| HXKM-PROP-C-04 | minor | **fixed** — proposal Impact dev-only visibility |
| HXKM-PROP-C-05 | minor | **accepted** — defer a11y to 05d |
| HXKM-PROP-C-06 | minor | **accepted** — design notes player steer shares engine |
| HXKM-PROP-C-07 | minor | **accepted** — g6 optional at archive |

**Pass (conditional)** satisfied.

## Controller

No proposal blocker after revisions. Owner review before apply.