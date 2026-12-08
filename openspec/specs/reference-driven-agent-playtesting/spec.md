# reference-driven-agent-playtesting Specification

## Purpose

Let repository agents study owner-supplied references, play and inspect the shipped browser build through its real controls, and put fair visual variants in front of the owner for judgement. Owner picks are recorded as rebuildable art direction, with local instruments backing up what an agent's eye cannot see, and nothing is sent to the cloud or added as a second runtime authority.

## Requirements

### Requirement: The playtest skill routes requests to the narrowest workflow

The project SHALL provide one playtest skill with study, play, prototype and judge workflows. A request to study a reference SHALL end after the study. A request to show or observe SHALL not edit files. Only an explicit request to try or change something SHALL compose study, baseline play, the apply workflow and comparison. The skill SHALL state which workflow it selected and why.

#### Scenario: Studying a still stops after analysis

- **WHEN** the owner supplies a screenshot and asks what makes it read well
- **THEN** the skill SHALL select the study workflow, report observations separately from inferences, and stop without playing the build or editing files

#### Scenario: Showing an approach observes without editing

- **WHEN** the owner asks to see how the current build handles a situation
- **THEN** the skill SHALL select the play workflow, drive the build through real input, present inspected captures, and leave the working tree unchanged

#### Scenario: Trying an idea composes the workflows

- **WHEN** the owner asks the agent to try a principle inferred from a reference
- **THEN** the skill SHALL reuse or produce a study, capture a baseline, make the change through the project's apply workflow, and compare matched captures

#### Scenario: A near-miss request does not trigger the skill

- **WHEN** a request concerns rendering code but asks for no reference study, observation or visual comparison
- **THEN** the routing evidence SHALL show that the playtest skill was not selected

### Requirement: Studies separate observation from inference

A reference study SHALL inspect the complete frame before crops, sample a clip coarsely and revisit decision intervals, and label claims as observed or inferred with uncertainty. It SHALL record measurement caveats. Each claim SHALL use one of the four diagnostic guides.

#### Scenario: A specimen measured on other hardware

- **WHEN** a study cites a shader specimen whose performance tier was measured on hardware other than the 2019 target Mac
- **THEN** the study SHALL state that the tier does not transfer, and SHALL NOT present it as a budget for Uplift

#### Scenario: A specimen whose file licence differs

- **WHEN** a specimen's file header names a licence other than its repository's
- **THEN** the study SHALL verify the file's applicable terms before reuse and SHALL NOT reuse the specimen beyond those terms; it SHALL NOT add a licence property to visual-reference metadata

#### Scenario: The local reference folder is absent

- **WHEN** a clean checkout has no `.playtest/` directory
- **THEN** the project skill and indexed textual snapshots SHALL remain discoverable, and documentation verification SHALL NOT fail because local reference media or sidecars are absent

### Requirement: Reference identity does not require source or license metadata

A reference study SHALL identify its local item by item id/package and inspected frames by timestamp or frame id. Curated visual-reference metadata SHALL NOT contain `source` or `license` properties. When an external code specimen is proposed for reuse, its actual applicable terms SHALL be checked separately before reuse; that check SHALL NOT add source or license fields to visual-reference metadata.

#### Scenario: A visual reference is identified

- **WHEN** a study records which local reference and frames support a claim
- **THEN** it SHALL use the item id/package and frame identifiers without adding `source` or `license` properties

#### Scenario: An external code specimen is considered

- **WHEN** a study proposes reusing an external code specimen
- **THEN** the agent SHALL check the actual file's applicable terms before reuse and SHALL NOT exceed those terms

### Requirement: Useful study findings remain discoverable

Reusable findings SHALL be retained as concise tracked text snapshots indexed by `notes/explorations/README.md`. Snapshots SHALL distinguish owner impressions, observations, hypotheses and unresolved questions, and SHALL remain noncanonical until the owner adopts a conclusion.

#### Scenario: A useful study is retained

- **WHEN** a study surfaces an observation that may inform later Uplift work
- **THEN** its reusable textual findings SHALL be added to an indexed snapshot without copying the local reference media or pixels

#### Scenario: A reference gives numeric targets

- **WHEN** the owner supplies a reference image or clip to match or take themes from
- **THEN** the study SHALL analyse the named frames, with letterbox and overlay regions ignored, and SHALL report their lightness spread, value bands and dominant colours as descriptive targets that a matching round's variants are measured against

#### Scenario: Unassessable qualities are stated

- **WHEN** a study works from stills only
- **THEN** it SHALL state that motion, timing and sound were not assessed

### Requirement: Play passes use real controls and inspected captures

The play workflow SHALL drive the one shipped page through real keyboard and mouse input, and SHALL change the game only through those inputs. It SHALL read state only through the observation contract and SHALL call nothing else on the page. It SHALL open and inspect every capture it reports. It SHALL NOT use the stage lab's save routes. Lab-mode or debug-view work SHALL be reported as a diagnostic pass, separate from the player-view pass.

#### Scenario: A capture that was not inspected

- **WHEN** a play pass saves a capture that the agent did not open
- **THEN** the report SHALL NOT cite that capture as evidence

#### Scenario: Player view and diagnostics stay apart

- **WHEN** a pass enters lab mode to inspect collision outlines
- **THEN** its findings SHALL be labelled diagnostic and SHALL NOT be presented as what the player sees

### Requirement: Collision and bounds probes compare blocking with drawing

The probe SHALL compare each resident prop part's footprint with same-state actual-vertex measurements. It SHALL walk the operative at each part with real input and measure clearance at first contact. It SHALL cross each door in every state the door control reaches and reload the page afterwards. Findings SHALL be filed through the defect ledger.

#### Scenario: A footprint smaller than its mesh

- **WHEN** a part's actual-vertex measurement, plus the movement slop, reaches more than `0.01` m beyond its footprint on any side
- **THEN** the probe SHALL report the prop, the part, the side and the excess as a finding

#### Scenario: A conservative circle

- **WHEN** a circle footprint contains its part's actual maximum XZ vertex distance plus movement slop with room to spare
- **THEN** the probe SHALL report the spare clearance as a descriptive reading, not as a finding

#### Scenario: A rotated or round part fits correctly

- **WHEN** a `45°` box with true half-extents `1` m and `0.5` m, or a unit-radius radial mesh, fits its footprint including `0.03` m movement slop
- **THEN** the numeric pass SHALL use signed local extrema for rectangles and maximum XZ vertex distance for circles, reporting clean/descriptive clearance without substituting empty world-AABB corners

#### Scenario: Comparison measurements cannot be matched

- **WHEN** `drawnFootprintBounds` is unavailable or its basis, drawn tick or simulation time does not match the footprint and summary read in the pass
- **THEN** the probe SHALL retry rather than compare stale or mismatched geometry

#### Scenario: Direction selection during a camera transition

- **WHEN** the probe chooses a real movement key during a camera transition
- **THEN** it SHALL use observed `controlYawDegrees` and source-validated matrix directional bindings, release keys between feedback corrections, and retry when control yaw is unavailable rather than using smoothed view yaw

#### Scenario: A part that blocks above head height

- **WHEN** a blocking part's drawn height range starts above the operative's drawn height
- **THEN** the probe SHALL report it in the known overhead-blocking category, not as a new finding

#### Scenario: Clearance at first contact

- **WHEN** the operative walks at a part until its approach speed falls below a tenth of its walk speed
- **THEN** the probe SHALL report the signed clearance from that position to the footprint, and SHALL flag a clearance outside the body radius plus one movement sub-step

#### Scenario: Contact with something else

- **WHEN** the nearest limit at first contact is another body, the floor edge or a different part
- **THEN** the probe SHALL record the approach as obstructed, not as a mismatch

#### Scenario: Door states as the controls reach them

- **WHEN** the probe clicks a door through its states in the player view and walks through after each click
- **THEN** it SHALL report that `open` and `ajar` cross and `closed` and `barred` block, without distinguishing `closed` from `barred`, and SHALL report any other outcome as a finding

#### Scenario: Synthetic mismatches are detected

- **WHEN** the probe's comparison runs on fixture parts with a known under-size, a known spare circle and an overhead part
- **THEN** it SHALL classify each correctly

#### Scenario: Probes stay bounded

- **WHEN** a resident space holds more props than one run's limit
- **THEN** the probe SHALL continue with the contract's cursor in a further run, and SHALL report which props remain unreached

### Requirement: Judging captures match what the owner sees

A judging capture SHALL be of the game canvas only. It SHALL be taken while the contract reports the stage drawing and lab mode off, with the simulation paused at a recorded pose. It SHALL use the owner's display scale factor, with antialiasing and pixel ratio the same across variants. Each capture SHALL keep a sidecar with the contract summary. A capture whose sidecar shows warming, lab mode or a different pose SHALL be rejected.

#### Scenario: The HUD stays out of the picture

- **WHEN** a judging capture is taken with the dev HUD visible on the page
- **THEN** the captured image SHALL contain only canvas pixels

#### Scenario: A drifted pose is rejected

- **WHEN** a variant's sidecar reports a focus position or camera pose that differs from the round's recorded pose beyond its tolerance
- **THEN** the round SHALL recapture that variant before showing it

### Requirement: Owner-judged rounds compare fair, labelled variants

A sheet SHALL show two to four variants of one scenario. Each variant SHALL change one named variable, except in a declared bundle round, which SHALL name every variable in each bundle. Every challenger SHALL get a recorded tuning pass so its lightness distribution is comparable to the incumbent's. Letters SHALL be shuffled from a seed fixed before the owner views the sheet. Variant descriptions and readings SHALL be revealed only after the pick.

#### Scenario: The base-look round

- **WHEN** the first pilot round is prepared
- **THEN** it SHALL be a declared bundle round in one scenario comparing:
  - the shipped three-band toon look;
  - a toon look with a different ramp;
  - smooth shading;
  - smooth shading with a procedural surface texture;

  each challenger SHALL be tuned, and owner-named options SHALL go on a further sheet

#### Scenario: A bundle pick is followed by attribution

- **WHEN** the owner picks a bundle variant
- **THEN** its entry SHALL be recorded as a preference among options, and a single-variable round SHALL follow before any change cites the pick as a requirement

#### Scenario: An untuned challenger is held back

- **WHEN** a challenger's median or 10th/90th percentile lightness differs from the incumbent's beyond the round's tolerance
- **THEN** the round SHALL retune it, or record why it cannot be tuned, before showing it

#### Scenario: A blank variant is withheld

- **WHEN** an instrument flags a variant's capture as blank, flat or uniform
- **THEN** the round SHALL NOT present that variant until it is recaptured or explained

#### Scenario: The owner declines every variant

- **WHEN** the owner picks none of the variants
- **THEN** the round SHALL record the refusal and the owner's words in its evidence, and SHALL add no look-library entry

### Requirement: The comparison sheet is viewable without loss

The comparison sheet SHALL be a local page the owner opens on their own machine. It SHALL fit the variants without scaling at the owner's screen size, link each variant to its full-size capture and 1:1 crops, and offer greyscale and colour-vision-deficiency views. Instrument readings SHALL be folded away until the pick is recorded.

#### Scenario: Differences from reference targets

- **WHEN** a round names a reference's targets
- **THEN** after the pick, the fold SHALL show each variant's difference from those targets, and the round SHALL state whether challengers were tuned toward the incumbent or toward the reference

#### Scenario: Pictures before numbers

- **WHEN** the owner opens a sheet before picking
- **THEN** it SHALL show the lettered images and accessibility views, and SHALL NOT show readings, descriptions or the letter mapping

### Requirement: The look library holds only owner picks

Each library entry SHALL record an owner pick completely enough to rebuild and audit it. An agent SHALL NOT alter the owner's words. An entry's status SHALL change only on an owner instruction recorded in the superseding entry. Captures SHALL stay within the size limits.

#### Scenario: Entry contents

- **WHEN** an owner pick is recorded
- **THEN** its entry SHALL hold:
  - the owner's words, verbatim;
  - the scope, the status (current or superseded), the preference kind and the round kind;
  - the date, scenario and build commit;
  - the capture parameters, and the shuffle seed and order;
  - each variant's description, variables, parameters and patch against the build commit;
  - the readings and the capture paths

#### Scenario: A picked variant can be rebuilt

- **WHEN** a later rendering change works toward a library entry
- **THEN** it SHALL be able to apply the entry's patch to the recorded build commit and reproduce the picked variant

#### Scenario: A brief cites the library

- **WHEN** a later prototype brief asks for a look like a library entry
- **THEN** the prototype's comparison SHALL include that entry's capture as the reference image

#### Scenario: An entry references a missing file

- **WHEN** an entry names a capture or patch that does not exist, or a capture over the size limit
- **THEN** architecture verification SHALL fail and name the entry

### Requirement: Visual instruments report readings, not verdicts

The analysis tool SHALL report lightness, contrast, palette and frame-health readings for each capture on a perceptual lightness scale. Palettes, rectangles and reserved hues SHALL be inputs, never constants. Reports SHALL be labelled descriptive, with no pass or fail thresholds.

#### Scenario: Report contents

- **WHEN** a capture is analysed with a palette and screen rectangles
- **THEN** the report SHALL give:
  - a lightness histogram, value-band occupancy, and the median, 10th and 90th percentile lightness;
  - figure-to-ground contrast inside each rectangle, with other rectangles excluded from its surround;
  - the Oklab distance from each dominant colour to its nearest palette role;
  - blank, flat and uniform-frame flags;
  - tier occupancy and reserved-hue collision counts, when tier rectangles and reserved hues are supplied

#### Scenario: A uniform frame is flagged

- **WHEN** a capture whose pixels are all one colour is analysed
- **THEN** the report SHALL flag it uniform and give a value-band occupancy of one band

#### Scenario: A dark but valid room is not blank

- **WHEN** a calibration capture of a shipped room is analysed
- **THEN** it SHALL NOT be flagged blank or flat

#### Scenario: Palette distance follows the theme

- **WHEN** the same capture is analysed against two different supplied palettes
- **THEN** the reported palette distances SHALL differ, and no palette colour SHALL be read from the tool's source

#### Scenario: Reserved hue collision is counted

- **WHEN** a capture contains a region within the tolerance of a supplied reserved hue outside the signal rectangles
- **THEN** the report SHALL count that collision

#### Scenario: Analysis without a palette or with ignored regions

- **WHEN** a capture is analysed with no palette and with a letterbox region marked as ignored
- **THEN** the report SHALL give dominant colours without palette roles, and no reading SHALL include the ignored pixels

#### Scenario: Malformed input is rejected

- **WHEN** the tool receives a missing file, an undecodable image, an image over its pixel cap or a rectangle outside the frame
- **THEN** it SHALL exit nonzero with a message naming the input, and SHALL write no partial report

### Requirement: The media helper preserves sources and stays offline

The media helper SHALL accept a local regular file and an output directory as process arguments. It SHALL read only through the local file protocol. It SHALL refuse a source path that starts with `-` and an output that equals the source. It SHALL derive overlay text only from timestamps and variant letters. It SHALL cap sampled frames, excerpt length and decoded pixels, and SHALL report each excerpt's actual start and duration.

#### Scenario: A path with spaces and metacharacters

- **WHEN** the source path contains spaces, quotes and shell metacharacters
- **THEN** the helper SHALL process it without shell interpretation and leave the source byte-identical

#### Scenario: A network or option-like source

- **WHEN** the source is an `http://` URL, a `concat:` input or a path starting with `-`
- **THEN** the helper SHALL refuse it before running any tool

#### Scenario: A silent clip

- **WHEN** the source has no audio stream
- **THEN** the helper SHALL report the clip silent and SHALL NOT claim sound was assessed

#### Scenario: A missing tool

- **WHEN** ffmpeg or ffprobe is not installed
- **THEN** the helper SHALL exit nonzero, name the missing tool and point to the README setup section

### Requirement: The doctor reports component and overall readiness

The doctor SHALL report each component as `compatible`, `degraded` or `incompatible`, with a reason. The overall result SHALL be:

- `incompatible` when a core component fails: Playwright, its browser, the repository skill, or the contract version;
- `degraded` when only capability components fail: FFmpeg, ffprobe, the media helper, or the specialist skills or their harness links;
- `compatible` otherwise.

#### Scenario: A degraded machine

- **WHEN** Playwright and its browser are present but FFmpeg is missing
- **THEN** the doctor SHALL report the media helper `incompatible`, the overall state `degraded`, and exit with the degraded status

#### Scenario: A missing core tool

- **WHEN** Playwright is absent
- **THEN** the overall state SHALL be `incompatible` and the doctor SHALL exit with the incompatible status

#### Scenario: A dangling harness link

- **WHEN** the specialist skills are present in the shared skill folder but a harness folder listed in the matrix has a missing or dangling link to one of them
- **THEN** the doctor SHALL report that link `degraded`, naming the harness folder and skill, and the overall state SHALL be `degraded`

### Requirement: The smoke runner exercises the real page and cleans up

The smoke runner SHALL start the local page and drive a headed browser with real input. It SHALL wait for the contract with a timeout, read the contract, and capture, analyse and inspect a canvas screenshot. It SHALL page entities, and SHALL fail on console errors or on requests to anything other than the local page. It SHALL stop its processes on success, failure and interruption.

#### Scenario: The smoke reaches the contract's consumer

- **WHEN** the smoke runner walks the operative with a held movement key
- **THEN** the focus position read through the contract SHALL change, and the canvas capture SHALL pass the blank-frame check

#### Scenario: Interrupted smoke

- **WHEN** the smoke runner is interrupted after starting the page
- **THEN** it SHALL stop the page server and the browser session, and SHALL leave no process listening on the page port

#### Scenario: Occupied port

- **WHEN** the page port is already in use
- **THEN** the smoke runner SHALL exit nonzero without stopping the existing process

### Requirement: Smoke cleanup preserves unrelated work

The smoke runner SHALL establish ownership of its isolated browser session and process tree at launch, restrict teardown to its own session and processes, and preserve unrelated work. It SHALL NOT issue global browser-session cleanup.

#### Scenario: An unrelated browser session survives cleanup

- **WHEN** another browser session exists and the smoke runner fails, is interrupted, or cannot close its own session normally
- **THEN** it SHALL stop only its own session, browser process tree and page server, SHALL leave the unrelated session running, and SHALL NOT issue `kill-all`, including with a session flag

### Requirement: Prototypes stay reproducible without entering source history

Prototype source edits made for a round SHALL be reverted once the round ends, unless the owner asks for them to be delivered through an OpenSpec change. Before the revert, each variant's edit SHALL be saved as a patch. Owner-supplied reference images, frames and crops, and external code SHALL NOT be committed. Game captures outside the look library SHALL stay in ignored scratch space; chosen Uplift captures in the owner look library remain canonical pick evidence.

#### Scenario: A round ends

- **WHEN** a judge round with prototype variants is recorded
- **THEN** the working tree SHALL hold no prototype source edits, and each variant's patch SHALL exist in the entry or the evidence

### Requirement: Agent-workflow maintenance is mapped and checked

A machine-readable maintenance matrix SHALL map change surfaces to the skill parts, checks and canary they affect. Each surface SHALL list path globs. The surfaces are presentation, controls, camera, audio, interaction, browser composition, content loading and identity, saves and scenarios, telemetry and replay, media tools and external skills. External skills SHALL be pinned by source and commit.

#### Scenario: A matrix reference goes stale

- **WHEN** the matrix names a skill file, command, test target or path glob that matches nothing
- **THEN** architecture verification SHALL fail and name the stale reference
