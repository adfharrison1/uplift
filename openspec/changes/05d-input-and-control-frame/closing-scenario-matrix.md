# Closing scenario matrix (G6)

Three delta specs contribute **82 scenarios**: encoded-visual-framework-and-render-frame **17**, play-shell **35**, player-input **30**. Each row names the automated test (file key and test name) or the manual evidence, and the result. Automated results come from `npm run verify` at the task 5.1 checkpoint (all four checks PASS). Manual results come from run 1 in `measurements.md` on the reference Mac, including its re-check.

File keys:

- **RFB** `tests/unit/application/RenderFrameBuilder.test.ts`
- **PSC** `tests/unit/application/PlaySessionControls.test.ts`
- **PSS** `tests/unit/application/PlaySessionStage.test.ts`
- **CF** `tests/unit/application/ControlFrame.test.ts`
- **SH** `tests/unit/content/StarterHoldStage.test.ts`
- **PI** `tests/unit/interfaces/PlayInput.test.ts`
- **IS** `tests/unit/interfaces/InputState.test.ts`
- **RPL** `tests/unit/interfaces/ResidentPlayLists.test.ts`
- **M** manual run 1 in `measurements.md`, with the row named

## encoded-visual-framework-and-render-frame

| Scenario | Evidence | Result |
| --- | --- | --- |
| Camera containment priority and fallback | RFB "selects CameraVolumeBlueprint by priority then smallest AABB, falls back when outside all volumes, and interpolates smoothly via critically damped springs" | PASS |
| Camera spring fields and delta clamp | RFB "selects CameraVolumeBlueprint by priority…" (its oversized `dtSeconds` block asserts the clamp); RFB "cuts a volume yaw change under reduced motion"; RFB "cuts the zoom on the next frame under reduced motion" | PASS |
| Emergency and burn modifier values | RFB "applies Emergency and orbital Zenith Burn camera tilts & fog density, respects reduceMotionAndFlashing, and switches to debug_free_cam with +0.40 desaturation (clamped to 1.0)"; RFB "tilts the real pitch for Emergency alone and for the zenith burn alone" | PASS |
| De-anchored debug camera settings | RFB "applies Emergency and orbital Zenith Burn…"; RFB "de-anchors the camera without building inspector cards" | PASS |
| Smooth critically damped spring transition and overlapping camera volume priority | RFB "selects CameraVolumeBlueprint by priority…" | PASS |
| Emergency and zenith burn tilts, accessibility motion reduction, and F3 De-Anchored Free-Cam | RFB "applies Emergency and orbital Zenith Burn…" | PASS |
| Yaw, pitch and distance place the camera | RFB "places the camera at yaw 0, pitch -30 and the offset length, looking at the target" | PASS |
| Yaw turns the camera around the target | RFB "turns the camera a quarter turn about the target at yaw 90" | PASS |
| Only the offset's length is read | RFB "reads only the offset length, not its direction" | PASS |
| Authored content keeps its picture | SH "keeps every authored camera volume on focus plus offset"; M "Yard picture at load", "Chambers picture at load" | PASS |
| Modifiers tilt the real pitch | RFB "tilts the real pitch for Emergency alone and for the zenith burn alone"; RFB "clamps a steep pitch with modifiers so the camera stays above and in front" | PASS |
| The zoom-out moves the camera back along its own line | RFB "settles at the zoom-out factor times the distance with the same yaw and pitch"; PSC "toggles the zoom-out and builds frames at the zoomed distance"; M "`Z` in the yard", "`Z` in the chambers" | PASS |
| Reduced motion cuts the zoom | RFB "cuts the zoom on the next frame under reduced motion" | PASS |
| Reduced motion cuts a volume's yaw change | RFB "cuts a volume yaw change under reduced motion" | PASS |
| Without reduced motion the zoom eases | RFB "eases the zoom without reduced motion" | PASS |
| The control yaw is the target volume's yaw | RFB "reports the target volume yaw as the control yaw while the camera blends" | PASS |
| A degenerate offset does not escape | RFB "keeps a zero-length or non-finite offset finite at the minimum distance"; RFB "falls back to a finite pitch and yaw for a non-finite volume angle" | PASS |

## play-shell

| Scenario | Evidence | Result |
| --- | --- | --- |
| Authored movement and portal requests | PI "updates a portal from a pointer hit and does not raycast the floor or portal while paused"; PSC "ignores a distant floor point and moves to the nearest in-range waypoint"; PI "adds the space origin to a stage-local floor hit" | PASS |
| Waypoint commands and status vocabulary | PI "lists a text command for every waypoint in the active space"; RPL "lists the focus space waypoints, then each connected space in authored order" | PASS |
| A connected-room command changes the stage | PI "walks the proving operative to a connected-room command and swaps the stage" | PASS |
| Paused commands and raycast gating | PI "shows paused for a waypoint command and does not dispatch"; PI "updates a portal from a pointer hit and does not raycast the floor or portal while paused" | PASS |
| Pause and free-cam controls | PI "toggles pause once for a held P, and F3 no longer pauses"; PI "toggles lab mode on backtick, shows lab as status, and reports each change"; PI "keeps the lab status when P is pressed in lab mode"; PI "moves the free-cam 3 m along -X for one second of a held left arrow at yaw 0"; PI "ignores the free-cam keys outside lab mode"; M "`P`", "Backtick, then held free-cam arrows" | PASS |
| Leaving lab mode is visible | PI "toggles lab mode on backtick, shows lab as status, and reports each change"; PI "mirrors a paused pick and does not change a portal from the stage panel while paused" (`clearSelection`); M re-check "Backtick, pick, backtick, then `P`" | PASS |
| A barred door does not change space | PSS "swaps to the yard stage after an open door and keeps the chambers stage when the door is barred" | PASS |
| A paused click does not move | PI "shows paused for a waypoint command and does not dispatch"; PSC "ignores a distant floor point and moves to the nearest in-range waypoint" (paused `clickFloor`) | PASS |
| A distant floor click is not a move | PSC "ignores a distant floor point and moves to the nearest in-range waypoint" | PASS |
| A nearby floor click selects the waypoint | PSC "ignores a distant floor point and moves to the nearest in-range waypoint"; PI "lists a text command for every waypoint in the active space" | PASS |
| A portal click requests a state | PI "updates a portal from a pointer hit and does not raycast the floor or portal while paused" | PASS |
| An unknown prop is not a portal change | PSC "reports unknown_prop and does not change a prop" | PASS |
| Pause de-anchors without moving the body | PSC "couples lab mode to freeze and de-anchored camera without player pause alone moving the camera"; PI "moves the free-cam 3 m along -X for one second of a held left arrow at yaw 0" (entities unchanged) | PASS |
| Status is text | PI "shows missing_stage when the focus space has no stage"; PI "retains an accessible save error through frame synchronization and replaces it on explicit retry" | PASS |
| Request status is recomputed per call | PSC "refreshes status when a portal succeeds after a blocked move" | PASS |
| A held pause key toggles once | PI "toggles pause once for a held P, and F3 no longer pauses" | PASS |
| F3 no longer pauses | PI "toggles pause once for a held P, and F3 no longer pauses"; M "`F3`" | PASS |
| Free-cam moves while an arrow key is held | PI "moves the free-cam 3 m along -X for one second of a held left arrow at yaw 0" | PASS |
| Free-cam follows the camera's yaw | PI "moves the free-cam along the yaw-90 control basis" | PASS |
| A stalled frame does not throw the free-cam | PI "caps a stalled frame at 0.75 m of free-cam travel" | PASS |
| Space and the move keys do not click the dev HUD | IS "acts on and prevents a mapped code on a button or with no target"; IS "prevents the default only when the state says so"; IS "maps every default code to its action" (`Enter` and `Tab` unmapped); M "Dev-HUD button focused, press `Space` and `W`", "Dev-HUD button focused, press `Enter`" | PASS |
| Steer is empty while a new room warms | PI "shows no steer while the stage cannot draw, then the latched forward" | PASS |
| Steer resumes when the stage draws | PI "shows no steer while the stage cannot draw, then the latched forward" | PASS |
| Release and re-press during a warm-up re-latches | PI "re-latches to the new stage yaw after a release and re-press during a warm-up" | PASS |
| No steer while paused or in lab mode | PI "shows no steer or turn while paused or in lab mode" | PASS |
| Holding forward shows the steer | PI "reads forward at yaw 0, then no steer and the Space count"; M "Hold `W`" | PASS |
| Releasing every key shows no steer | PI "reads forward at yaw 0, then no steer and the Space count" | PASS |
| Space presses are counted once each | PI "counts each Space press once" | PASS |
| Z toggles the zoom-out | PI "toggles the session zoom on Z, including while paused"; PSC "toggles the zoom-out and builds frames at the zoomed distance" | PASS |
| The zoom survives pause and lab mode | PSC "keeps the zoom-out through pause and lab mode, and paused frames use it"; PI "toggles the session zoom on Z, including while paused" | PASS |
| The zoom survives a room change | PSS "keeps the zoom-out and clears the focus override when the resident stage changes" | PASS |
| An override frames a point | PSC "frames an override point, then hands the camera back to the focus entity" | PASS |
| Clearing the override returns to the player | PSC "frames an override point, then hands the camera back to the focus entity" | PASS |
| A room change clears the override | PSS "keeps the zoom-out and clears the focus override when the resident stage changes" | PASS |
| Player input never moves the override | PI "never sets or clears the camera focus override" | PASS |

## player-input

| Scenario | Evidence | Result |
| --- | --- | --- |
| The move keys map by position, not by character | IS "maps the move keys by code, whatever character the layout gives" | PASS |
| A held key is held until it comes up | IS "holds a key until its keyup" | PASS |
| A press is reported once | IS "reports a held press on the first frame only"; PI "counts each Space press once" | PASS |
| Auto-repeat is not a new press and does not revive a key | IS "neither presses nor revives on a repeat" | PASS |
| A second keydown for a held key is not a new press | IS "does not press twice for a duplicate keydown" | PASS |
| A press and release within one frame still counts | IS "keeps a press made and released within one frame" | PASS |
| An unmapped key is ignored | IS "ignores unmapped codes, including prototype names" | PASS |
| Frames are independent values | IS "folds frozen frames that later folds do not change" | PASS |
| A browser shortcut is not an action | IS "does not act on or prevent Ctrl, Meta or Alt chords"; IS "prevents the default only when the state says so"; M "Hold `W`, press Cmd" (Cmd+Z) | PASS |
| Composition input is ignored | IS "ignores composition input" | PASS |
| Typing into a text field drives nothing | IS "ignores editable targets and returns false"; IS "prevents the default only when the state says so" | PASS |
| A mapped key on the page is prevented | IS "acts on and prevents a mapped code on a button or with no target"; IS "prevents the default only when the state says so"; M "Dev-HUD button focused, press `Space` and `W`" | PASS |
| Losing window focus releases held keys | IS "releases on window %s" (`blur`, `pagehide`); M "Hold `W`, switch tab or window" | PASS |
| Hiding the page releases held keys | IS "releases on visibilitychange only when hidden" | PASS |
| A press just before focus loss is dropped | IS "releases on window %s" (asserts no presses) | PASS |
| Focusing a text field releases held keys | IS "releases on focusin only for an editable target" | PASS |
| A release inside a text field still releases | IS "releases on a keyup in an editable target without preventing it" | PASS |
| Meta releases held keys | IS "releases every held key and pending press when Meta goes down"; M "Hold `W`, press Cmd" | PASS |
| A key released after focus returns does not stick | IS "does not stick on a late keyup after a release" | PASS |
| Forward at zero yaw points into the picture | CF "points forward into the picture and right to screen right at yaw 0"; PI "reads forward at yaw 0, then no steer and the Space count" | PASS |
| A diagonal keeps full speed | CF "keeps a diagonal at unit length halfway between its keys" | PASS |
| Opposite keys cancel | CF "cancels opposite keys with no steer and no turn" | PASS |
| Left or right alone turns in place | CF "turns in place with left or right alone"; CF "reports the turn for left alone once latched" | PASS |
| The basis follows the yaw | CF "turns the basis a quarter turn at yaw 90"; CF "steers along the yaw-90 basis and a back diagonal" | PASS |
| A missing or non-finite yaw gives no steer | CF "gives no steer and no latch for a null or non-finite yaw"; CF "gives no steer for a non-finite basis" | PASS |
| A volume change mid-walk does not turn the held direction | CF "holds the latched yaw through a yaw change" | PASS |
| A room change mid-walk keeps the held direction | CF "holds through a stage change while keys stay held"; M "Hold `W` through a room change" | PASS |
| Releasing every move key takes the new yaw | CF "clears when every move key is up and takes the new yaw on the next press" | PASS |
| Changing keys while one stays held keeps the latch | CF "keeps the latch when a second key is added" | PASS |
| A stale yaw is not latched | CF "does not latch a yaw for a different stage, then latches the current one"; PI "does not latch the previous stage yaw on a swap-frame first press" | PASS |

## Limits

- `bootCampaignPage` has no Vitest boot test, because it needs WebGL. Its input wiring is evidenced by the `applyInputFrame` and `bindInputEvents` tests and by manual run 1.
- Real browser key delivery is evidenced manually (run 1 and the backtick key log), not in Vitest.
