# Project reviews

Occasional deep root-and-branch reviews of Uplift, run about quarterly with no fixed schedule. Each one covers delivered code, the undelivered roadmap (`openspec/roadmap.yaml`) and `DESIGN_NOTES.md`.

Record review findings here. The owner decides which findings enter ordered work, amend `DESIGN_NOTES.md` or warrant a proposal. Use the live OpenSpec procedure for approved OpenSpec work. This folder is a working register, not a source of truth for the project.

| Review | Status |
| --- | --- |
| [2026-11-08-root-and-branch](2026-11-08-root-and-branch/README.md) | Phase 1 merged; Phase 2 next (see HANDOFF.md) |

## Layout

```text
reviews/
  <date>-<name>/
    README.md                   status, slice index, how to resume
    framework.md                the process and the owner's decisions about it
    register.md                 every finding with its status and the owner's position
    slices/NN-<slice>.md        adjudicated digest for each slice
    briefs/                     the briefs scouts were given
    raw/                        scout and challenger JSON (evidence trail)
```

Use the [periodic review skill](../.agents/skills/root-and-branch-review/SKILL.md) to check quotations and adjudicate current findings. Dated review folders preserve their original evidence and instructions.
