# Spec Delta

## ADDED Requirements

### Requirement: Development builds expose a read-only agent playtest contract

In development builds only, the page SHALL publish `globalThis.__UPLIFT_AGENT_PLAYTEST__` with a contract major version, capability discovery, a summary, frame timing and paginated queries. Production builds SHALL NOT contain it. A failure to load it SHALL be recorded and SHALL NOT stop the frame loop. The contract SHALL expose no setters, and SHALL return plain data that holds no live references to game objects.

#### Scenario: Production build omits the contract

- **WHEN** the production bundle is built
- **THEN** it SHALL contain neither the contract's global name nor its module

#### Scenario: Reading the contract does not change the game

- **WHEN** two sessions built from the same fixture are stepped with identical frame deltas and every contract method is called on one of them between frames
- **THEN** both sessions SHALL have equal world state hashes and equal render frames, and the drawn camera's matrices SHALL be unchanged by the calls

#### Scenario: Unshipped capabilities are reported unavailable

- **WHEN** an agent reads capability discovery in this build
- **THEN**:
  - fixture selection, deterministic stepping, input replay, recent events, trace correlation, debug views and GPU timers SHALL each report unavailable, with a reason;
  - the summary, entity, prop, light, collision-footprint and door queries and frame timing SHALL report available

#### Scenario: Load failure is contained

- **WHEN** the contract module fails to load
- **THEN** the page SHALL keep drawing frames and SHALL record the failure for diagnostics

### Requirement: The contract summary describes the player's current view

The summary SHALL report the resident view: identity and stage state, camera, pause and lab state, tick, coordinate frames, canvas and pixel-ratio sizes, GPU string and theme palette roles. While the stage is warming, camera fields SHALL be null.

#### Scenario: Summary fields

- **WHEN** an agent reads the summary while the stage is drawing
- **THEN** it SHALL report:
  - the pack id, the focus entity id, the resident stage and space ids, and the resident generation;
  - the warming or drawing state;
  - the camera mode, position, target and field of view, and the zoom-out flag;
  - nullable `controlYawDegrees` from the current drawn render frame consumed by the next input frame, separate from smoothed view yaw;
  - the paused and lab-mode states, the discrete world tick and the elapsed simulation time;
  - each position's coordinate frame;
  - the canvas CSS size, the renderer pixel ratio and the drawing-buffer size;
  - the unmasked GPU renderer string, or null;
  - the theme palette roles as hex colours

#### Scenario: Focus moves under real input

- **WHEN** a held movement key walks the focus body for one second
- **THEN** a later summary SHALL report a different focus position in the stated frame and an advanced simulation time

#### Scenario: Room change while warming

- **WHEN** the summary is read on a frame where the new resident stage is warming
- **THEN** it SHALL report the new stage and space ids with the warming state and null camera fields, and SHALL NOT throw

### Requirement: Contract queries are bounded and deterministically ordered

Entity, prop, light, footprint and door queries SHALL cover only the resident stage. They SHALL be ordered by code-unit comparison (semantic id, or placement id and part index for footprints), with at most `64` records per page and an opaque cursor.

#### Scenario: Record identity and position

- **WHEN** an entity or prop record is returned
- **THEN** it SHALL carry its semantic id, shared-definition id, placement id, content pack, position in the stated frame, and a screen rectangle in canvas CSS pixels, or null when off-screen or not drawing

#### Scenario: Paging covers every resident record once

- **WHEN** an agent pages through the entities with a limit of `2`
- **THEN** the concatenated pages SHALL equal one unpaged ordered listing with no duplicates or gaps

#### Scenario: A limit above the cap

- **WHEN** a query asks for `500` records
- **THEN** it SHALL return at most `64` with a cursor for the rest

#### Scenario: A cursor from an earlier residency

- **WHEN** a query receives a cursor issued before the resident stage was swapped, including a swap away and back to the same stage
- **THEN** it SHALL return a stale-cursor error naming the cursor, and SHALL NOT return records

#### Scenario: A malformed cursor

- **WHEN** a query receives an unparseable cursor
- **THEN** it SHALL return a malformed-cursor error naming the cursor

#### Scenario: Screen rectangles while warming

- **WHEN** a query runs while the resident stage is warming
- **THEN** every screen rectangle SHALL be null

### Requirement: The contract reports collision geometry and door states

The contract SHALL report, for the resident space, every collision footprint part the movement step uses (door leaves at their current hinge state), the walkable floor already inset by the body radius, and each door's portal state and the space on its far side from the resident space. Footprint extents SHALL include the movement slop. Records SHALL join prop records by placement id and part index.

#### Scenario: Footprints match the movement geometry

- **WHEN** an agent pages through the footprints of the resident space
- **THEN** each record SHALL equal the placed shape the movement step uses for that prop part: kind, centre, extents including slop, yaw and hinge rotation

#### Scenario: A door read from either side

- **WHEN** an agent reads the door query in the room where the door's blueprint is authored, and again in its target room
- **THEN** the first read SHALL name the blueprint's target space and waypoint, and the second SHALL name the authored space and waypoint

#### Scenario: A door changes state

- **WHEN** a door's portal state changes from `closed` to `open` between two reads
- **THEN** the door query SHALL report the new state, and the door leaf's footprint SHALL be reported at its open hinge angle

### Requirement: The contract reports drawn mesh extents per part

Each prop part record SHALL carry its drawn ground extent and height range, taken from the drawn part's vertices in world space, and the tick its matrices were last drawn for. These fields SHALL be null while the stage is warming, or while the drawn frame is behind the simulation state (its tick, simulation time or a door's state). Entity records SHALL carry the drawn height range of the body.

#### Scenario: Mesh extents while warming

- **WHEN** props are queried while the stage is warming
- **THEN** their drawn extents and height ranges SHALL be null, and their footprints SHALL still be reported

#### Scenario: Mesh extents behind a state change

- **WHEN** a door's state has changed and no frame has been drawn since
- **THEN** the leaf's drawn extent SHALL be null until the next drawn frame, so the footprint and the drawing are never compared across ticks

#### Scenario: A yawed box

- **WHEN** a box part is drawn with a yaw of `30°`
- **THEN** its drawn extent SHALL come from its transformed vertices, not from a transformed bounding box

### Requirement: The contract reports exact drawn measurements for footprint comparison

Each prop part SHALL retain its world drawn extent and add nullable `drawnFootprintBounds`: the placed footprint's world XZ centre/effective yaw, signed local X/Z extrema of actual transformed mesh vertices, and maximum XZ vertex distance from that centre. Readings SHALL use actual vertices, not world-AABB corners, with constant-sized output computed on query rather than per frame.

#### Scenario: A rotated rectangle preserves exact local bounds

- **WHEN** a box with local half-extents `1` m and `0.5` m is drawn at `45°` around its footprint centre
- **THEN** its footprint-relative X/Z extrema SHALL remain `[-1, 1]` and `[-0.5, 0.5]`, rather than the larger bounds obtained by inverse-transforming world-AABB corners

#### Scenario: A radial mesh reports actual radius

- **WHEN** a unit-radius radial mesh has cardinal XZ extrema
- **THEN** its maximum XZ vertex distance SHALL be `1` m rather than the world-AABB corner distance of `sqrt(2)` m

#### Scenario: Comparison readings are unavailable

- **WHEN** a part has no corresponding footprint, or any required drawn-state freshness condition fails
- **THEN** its `drawnFootprintBounds` SHALL be null and SHALL NOT contain invented zero-size readings

#### Scenario: Fresh and read-only comparison data

- **WHEN** exact comparison readings are queried
- **THEN** they SHALL be finite, copied/frozen plain data and SHALL preserve all existing drawn tick, simulation-time, residency, door and view freshness gates
- **AND** reading them SHALL NOT mutate simulation, mesh matrices or geometry

### Requirement: The summary reports the input control yaw

The summary SHALL report nullable `controlYawDegrees` from the valid recorded drawn render frame used by subsequent input. It SHALL NOT infer that value from smoothed view placement. When no current matching drawn frame is available, it SHALL report null rather than an assumed zero.

#### Scenario: Control yaw differs from the rendered camera yaw

- **WHEN** the camera blends between volume yaws while input uses the active volume's unsmoothed control yaw
- **THEN** summary `controlYawDegrees` SHALL report the valid drawn frame's actual control yaw used for subsequent input, not a yaw inferred from smoothed camera placement
- **AND** it SHALL be null when no current matching drawn frame is available

### Requirement: Frame timing reports distribution, cost and hardware

The dev frame readout SHALL report, over its rolling window:

- the sample count;
- the median (lower middle when the count is even);
- the nearest-rank 95th percentile;
- the maximum frame interval;
- the renderer's draw calls and triangles for the last frame.

The contract SHALL return the same readings with the GPU string read at call time, and SHALL flag a software renderer as unrepresentative. Skipped intervals SHALL be excluded.

#### Scenario: Percentiles over a known window

- **WHEN** a window holds intervals of `16`, `16`, `17`, `17` and `50` ms
- **THEN** the readout SHALL report `5` samples, a median of `17` ms, a 95th percentile of `50` ms and a maximum of `50` ms

#### Scenario: Even count and a refilled window

- **WHEN** the window holds `16`, `17`, `18` and `40` ms after earlier, larger windows were read
- **THEN** the median SHALL be `17` ms, and no earlier sample SHALL affect the result

#### Scenario: Empty window

- **WHEN** no interval has been recorded in the window
- **THEN** the readout SHALL report `0` samples and null statistics, not zero

#### Scenario: Software renderer

- **WHEN** the GPU string names a software rasteriser
- **THEN** the frame timing SHALL be flagged unrepresentative of the target hardware
