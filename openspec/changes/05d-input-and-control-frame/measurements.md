# Measurements

Manual input and camera evidence on the reference Mac (2019 MacBook Pro, Intel Core i7), dev server, proving slice. Readings come from the dev input readout (`data-dev-readout="input"`) and the frame readout in the `stage` dev-HUD panel.

## Run 1 — task 4.1 manual checks (2026-12-01)

Status: run by the owner. The backtick row failed as reported; the diagnosis is below. It passed its re-check after the fix, so every check now passes. The `Observed` column keeps the owner's wording. Rows marked "(owner, in chat)" were reported in the conversation and recorded here by the agent. The panel readouts the owner pasted are listed under the table.

| Check | Expected | Observed |
| --- | --- | --- |
| Yard picture at load | Unchanged from before the change | picture unchanged (readout A) |
| Chambers picture at load | Unchanged from before the change | same as above, picture unchanged |
| `Z` in the yard | Further-out view; `Z` again returns. Note body legibility and any wall or fog intrusion | zoom is all good in both in and out (owner, in chat); readout B shows `zoom out` |
| `Z` in the chambers | As above | zoom is all good in both in and out (owner, in chat); readout C |
| Hold `W` | Readout shows `steer 0.00, -1.00` at yaw `0` (or the room's forward) | yes |
| Hold `W`, switch tab or window | Steer clears | yes |
| Hold `W`, press Cmd | Steer clears; Cmd+Z does not toggle the zoom | yes |
| Hold `W` through a room change | The steer keeps its direction until release | yes |
| Dev-HUD button focused, press `Space` and `W` | The button is not clicked and the page does not scroll | yes - all good, tested on `reset peak` (owner, in chat) |
| Dev-HUD button focused, press `Enter` | The button activates | yes - all good, tested on `reset peak` (owner, in chat) |
| `P` | Pauses and unpauses | yes |
| `F3` | Does nothing | yes |
| Backtick, then held free-cam arrows | Lab mode toggles; the camera glides while an arrow is held | yes, but cannot un-pause/un-labmode. **Fails:** a second backtick does not leave lab mode (owner, in chat). `P` doing nothing inside lab mode is by design. |

Backtick diagnosis. The owner pressed backtick three times with a console key log attached. Each press logged one clean pair, `` keydown Backquote "`" repeat false composing false `` and then the matching `keyup`. Every press therefore reached the input state as a new press, and lab mode toggled on, off and on. Leaving lab mode was not visible: the status still read `paused`, the blue pick highlight stayed, and the freeze bit is kept until `P` by design. The owner chose to make lab mode visible (O-04). Lab mode now shows `lab` as the status, and leaving it clears the pick. Re-check: press backtick, pick a surface, press backtick again (expect status `paused` and no highlight), then press `P` (expect `ready`).

| Re-check | Expected | Observed |
| --- | --- | --- |
| Backtick, pick, backtick, then `P` | `lab`, then `paused` with no highlight, then `ready` | can confirm it works (owner, in chat) |

Readout A, yard at load:

```text
frame max 17.7 ms (5 s) · peak 166.7 ms
programs live 1 · created 1
last room change: none
steer none · yaw none · turn none · zoom normal · use 0
```

Readout B, yard zoomed out:

```text
frame max 17.8 ms (5 s) · peak 17.8 ms
programs live 1 · created 1
last room change: none
steer none · yaw none · turn none · zoom out · use 0
```

Readout C, chambers after a room change:

```text
frame max 17.7 ms (5 s) · peak 17.7 ms
programs live 1 · created 1
last room change: work 2.9 ms · next frame 16.0 ms
steer none · yaw none · turn none · zoom normal · use 0
```
