# Task 4.5 browser pilot

## Environment

- Host reports macOS 26.6.2, Intel Core i7, and 16 GB RAM. `system_profiler` returned `Model Identifier: Unknown`, so the exact Mac model was not established.
- Global Playwright CLI reports version 1.65.1. The Playwright-managed browser cache is absent; the pilot used the installed Google Chrome channel.
- Vite served this checkout at `http://127.0.0.1:5174/` because port 5173 was already occupied by a listener that did not respond to a local HTTP request.
- Browser viewport: 1200 × 989 CSS pixels at device pixel ratio 2.

## Result

The page loaded and reached `ready`; its waypoint controls and frame readout were visible. A fresh normal-camera capture was made after the jamb and overlay changes (`evidence/chambers-jamb-normal-camera.png`), followed by an attempted approach capture (`evidence/chambers-jamb-approach.png`). The Playwright key sequence did not produce a steer in the readout or a reported room change (`last room change: none`). The owner reviewed the normal-camera capture and accepted the doorway cues as clear enough. The capture and automated run still do **not** establish an approach or a successful portal crossing; those manual movement checks remain unverified.

The HUD showed a 17.7–17.8 ms frame maximum in its five-second sample and a 383.3 ms peak during browser automation. These are browser HUD observations from an automated session, not a controlled hardware performance measurement; they do not establish the 60 FPS target. No target-performance claim is made.

The captures under `evidence/` document the view; the owner's acceptance of doorway readability is recorded above. They do not demonstrate movement or a successful crossing.
