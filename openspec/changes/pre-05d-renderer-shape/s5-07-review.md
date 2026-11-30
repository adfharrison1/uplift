# S5-07 verification review (archive)

Ledger defect S5-07 (minor), "Per-part geometry/material allocation and caching", from the 2026-11-08 root-and-branch review: one geometry and one material per part, about 4.5 draw calls per character. The review assigned caching to 05d and a Tier-3 draw-call merge to later. By owner decision at archive, the caching half is verified here and the merge half is split into successor finding S5-07-merge, owned by `cm-presence-render-crowd`.

- **Fix:** `1c383ba` (`feat(interfaces): share stage resources through counted leases`), with follow-ups in `7b1c82c` and `0d1473c`.
- **Reviewer:** `claude-sonnet-s5-07-verification`, Claude Code on `sonnet` (Claude list step 1, first run), independent and read-only.
- **Brief:** verify that every stage geometry and material is acquired through a per-graph lease on the counted cache, keyed by exact dimensions and by theme id plus appearance, so equal parts share one geometry and one material; nothing is allocated per frame; and resources are disposed only when no graph holds them. The draw-call merge is not claimed.
- **Test run:** `npx vitest run tests/unit/interfaces/StageResourceCache.test.ts tests/unit/interfaces/StagePropShapes.test.ts tests/unit/interfaces/ChiaroscuroStageRenderer.test.ts` → 3 files, 25 of 25 passed.
- **Checked:** reference counting, one reference per lease per key, idempotent release, sweep only at zero, rollback, cache-owned resources skipped by plain-root disposal, highlight variants cached by base key and kind; `leaseToonMaterial` and the five `lease*Geometry` helpers key correctly; every builder (character parts, prop parts, motifs) and the renderer's floor, walls and god-rays acquire through the lease; no builder constructs a geometry or material directly.
- **Remaining direct constructors:** all inside lease build callbacks (`StageKitbashBuilders.ts` geometry helpers and `createChiaroscuroToonMaterial`, `ChiaroscuroStageRenderer.ts` god-ray cone and material). None is per part.
- **Not shared (unclaimed merge half):** each part is still its own `THREE.Mesh` and each prop or character its own draw calls.
- **Caveat:** the exported `createChiaroscuroToonMaterial` can still be called outside a lease; nothing in the repository does.
- **Verdict:** passed (caching half fixed).
