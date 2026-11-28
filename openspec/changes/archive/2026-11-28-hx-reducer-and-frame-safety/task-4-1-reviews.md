# Task 4.1 independent reviews

Two Grok reviewers. Controller adjudicated; fixes applied before commit.

## Correctness — `6315dfe5-b13e-4e16-a40e-7eee89884f56`

| ID | Disposition |
| --- | --- |
| T4.1-01 | **Fixed.** Lab picking requires both `isLabMode` and `isPaused`; bindings still run when unpaused. |
| T4.1-02 | **Partial.** Mirror test uses `setLabMode(true)`; stage panel auto-lab hook deferred (backtick is the shipped entry). |
| T4.1-03 | **Fixed.** Frame test asserts `onError` receives message; README documents play-status recording. |
| T4.1-04 | **Accepted.** F3/backtick coverage retained; player-pause raycast block covered by existing paused pointer test. |
| T4.1-05 | **Fixed.** README hud bullet and frame_error note updated. |

## Architecture — `c8b898c6-a58e-44f6-89ea-c7609e9e6211`

| ID | Disposition |
| --- | --- |
| T41-G6-FRAME | **Fixed.** Error recorder asserted; boot path documented. |
| T41-G6-PICK | **Fixed.** Lab pick gated on paused; mirror test uses lab mode. |
| T41-SPEC-HOLD | **Fixed.** Unpaused lab allows gameplay bindings; F3 pause-only unchanged. |
| T41-DOC-F3 | **Fixed.** README purpose bullet. |

Verify: `npx vitest run tests/unit/interfaces/PlayInput.test.ts tests/unit/application/PlaySession` — 28 passed.