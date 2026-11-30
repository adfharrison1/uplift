# Measurements

Manual room-change evidence on the reference Mac (2019 MacBook Pro; `sysctl machdep.cpu.brand_string` on the host reports Intel Core i7-9750H), dev server, proving slice. Readings come from the dev frame readout (design D11).

## Run 1 — first readout, inconclusive (2026-11-29)

The readout at this point showed the 5 s window maximum, the peak since reset and the live program count only.

| Point | Window max | Peak | Programs (live) |
| --- | --- | --- | --- |
| Page load | 17.7 ms | 33.3 ms | 1 |
| Just after clicking the yard gate (chambers → yard); the peak fell from 33.3 ms, so it had been reset | 17.7 ms | 17.7 ms | 1 |
| Yard trip, after settling | 999.8 ms | 999.9 ms | 1 |
| Just after reset and clicking the chambers hearth (yard → chambers) | low (as above) | low | — |
| Chambers trip, after settling | 17.7 ms | 16616.2 ms | 1 |

Why the run is inconclusive:

- A `999.8` ms window maximum that persists after settling is consistent with a browser throttling animation frames to about one per second while the window was hidden or covered. The `16616.2` ms peak is consistent with a single gap while frames stopped. Neither matches a one-off swap hitch.
- `renderer.info.programs` lists live programs only. Today's swap releases the shared toon program and compiles a new one, so the live count reads `1` either way. It cannot show the recompile.
- The swap happens partway through the walk, so the "just after clicking" readings may predate it.

The readout was revised before the baseline:

- it skips hidden-page gaps;
- it shows created programs, counted from program ids;
- it holds the last room change's frame work and next interval.

Run 2 records the baseline.

## Run 2 — baseline (2026-11-29)

Revised readout. The browser window was kept in front, and the peak was reset before each trip. The owner reported both trips with identical readings, except the created count.

| Point | Window max | Peak since reset | Programs live · created | Last room change |
| --- | --- | --- | --- | --- |
| Page load | 17.7 ms | 32.4 ms (boot) | 1 · 1 | none |
| After chambers → yard | 17.7 ms | 50.0 ms | 1 · 2 | work 12.5 ms · next frame 15.8 ms |
| After yard → chambers (A→B→A) | 17.7 ms | 50.0 ms | 1 · 3 | work 12.5 ms · next frame 15.8 ms |

Reading:

- **Every swap compiles a new program, the return leg included.** The live count stays `1`, while the created count goes 1 → 2 → 3. This confirms the proposal's premise: disposing the old stage releases the shared toon program, and the next room compiles it again.
- **The swap frame does 12.5 ms of work** (dispose, build and first render), and the next frame takes 15.8 ms. Both fit within one 60 Hz frame on this machine.
- **Each trip also had a 50.0 ms frame**, three 60 Hz frame periods. The readout cannot say which frame it was. It is not the swap frame or the one after it; a deferred shader link or upload stall in a later frame is the likely cause, but this is unconfirmed.

Baseline for the D9 acceptance check in task 7:

| Measure | Baseline |
| --- | --- |
| Created programs added by the return leg | 1 |
| Room-change frame work | 12.5 ms |
| Room-change next frame | 15.8 ms |
| Longest frame during a trip (peak after reset) | 50.0 ms |

## Run 3 — warm room change (2026-11-30)

Same readout, page and machine as run 2, after task 7 (shared counted cache, warm-up before drawing). The owner reported the page loading normally and three readings.

| Point | Window max | Peak since reset | Programs live · created | Last room change |
| --- | --- | --- | --- | --- |
| Page load | 17.7 ms | 17.7 ms | 1 · 1 | none |
| After one room change | 17.7 ms | 17.7 ms | 1 · 1 | none |
| After the second room change (A→B→A) | 17.7 ms | 17.8 ms | 1 · 1 | work 1.0 ms · next frame 16.7 ms |

Reading:

- **No swap recompiles.** The created count stays `1` across the round trip, against 1 → 2 → 3 at baseline. The shared cache keeps the toon program alive.
- **The swap frame does 1.0 ms of work**, against 12.5 ms at baseline. This is not like for like: the baseline's work included the first render of the new room, while a held swap frame does not draw, so the first render and its uploads land in a later frame that the work figure does not time. That later frame is inside the trip peak, which bounds it at 17.8 ms.
- **The trip peak is 17.8 ms**, against 50.0 ms at baseline; the 50 ms frame is gone.
- **The next frame is 16.7 ms**, against 15.8 ms at baseline: 0.9 ms longer. Both are one 60 Hz display refresh (16.7 ms); the interval is paced by vsync, so the difference is within one refresh rather than added work.
- The first room change still showed `last room change: none`. The readout records only swaps made by the frame step (a focus-button swap is not timed), or the reading was taken before the readout's next publish; the owner's report does not say which.
- No hold or status line was reported. The hold itself (frames between the swap and the first draw, while the canvas still shows the old room) is not measured: the readout records no hold duration, and the frame interval stays at one refresh while drawing is paused.
- Both proving rooms share one toon program and no point-light difference, so this run covers warm same-program rooms only. Rooms with differing light counts compile distinct programs (D9 risk) and are untested here.

Acceptance against run 2 (D9):

| Measure | Baseline | Run 3 | Result |
| --- | --- | --- | --- |
| Created programs added by the return leg | 1 | 0 | pass |
| Room-change frame work | 12.5 ms | 1.0 ms | pass (first render moved to a later frame; bounded by the trip peak) |
| Longest frame during a trip | 50.0 ms | 17.8 ms | pass |
| Room-change next frame | 15.8 ms | 16.7 ms | pass: within one display refresh of baseline (owner decision, 2026-11-30; D9 reworded to match vsync pacing) |
