# Task 3.1 independent reviews

Two Grok reviewers. Controller adjudicated; fixes applied before commit.

## Correctness — `e00d4020-82c1-4258-b55f-598e44103891`

| ID | Disposition |
| --- | --- |
| T3.1-01 | **Fixed.** Recovery test expects `null` release and `ready` status. |
| T3.1-02 | **Fixed.** Known `setFocusEntity` sets `ready` when not `missing_stage`. |
| T3.1-03 | **Fixed.** Lab test uses lab-only entry; asserts freeze, camera modes, pause held on lab exit, resume via `setPaused(false)`. |
| T3.1-04 | **Fixed.** `setPaused` only forwards coordinator (no lab clear). |
| T3.1-05 | **Fixed.** AGENTS documents lab entry freeze and exit behavior. |
| T3.1-06 | **Accepted.** Documented floor `miss` retains prior status. |
| T3.1-07 | **Accepted.** Verify uses `tests/unit/application/PlaySession` glob (Stage + Controls). |

## Architecture — `18b6c324-74f6-4528-9054-83161d54b77c`

| ID | Disposition |
| --- | --- |
| T31-RECOVERY | **Fixed.** Same as T3.1-01. |
| T31-STATUS | **Fixed.** Focus refresh test added. |
| T31-G6-LAB | **Fixed.** Same as T3.1-03. |
| T31-INDEX | **Fixed.** Worktree matches design; staged with docs. |

Verify: `npx vitest run tests/unit/application/PlaySession` — 15 passed.