# waypoint-navigation-and-portals Specification

## Purpose
Plan deterministic waypoint routes that cross a portal only while it is passable, truncate an in-flight path when that portal closes, and expose the plan through `SimulationCoordinator.requestWaypointMove`.

## Requirements

### Requirement: Deterministic waypoint path planning with portal gates
The domain layer SHALL plan a deterministic route with `planWaypointPath` from a current waypoint to a destination waypoint, using undirected waypoint edges, runtime portal gates, and breadth-first search.

#### Scenario: Authored neighbor edges and fallback chain
- **WHEN** the planner determines intra-space edges for a route
- **THEN** The domain layer SHALL plan a route with `planWaypointPath` from a current waypoint to a destination waypoint. Within a space, neighbor lists on `WaypointBlueprint` SHALL be undirected edges, and a listed neighbor SHALL count even when only one waypoint declares it. A space in which every neighbor list is empty or omitted SHALL use a single undirected chain in declaration order. A space in which any waypoint declares a neighbor SHALL use only those explicit edges, and registration SHALL have rejected any waypoint in that space whose undirected degree is 0.

#### Scenario: Runtime portal edge gates
- **WHEN** a route considers a portal prop
- **THEN** A portal prop that sets both target ids SHALL add one undirected edge between its waypoint and `portalTargetWaypointId` only when that prop's runtime `portalState` is `open` or `ajar`. `closed` and `barred` SHALL remove both directions. A portal with `portalState` and no target ids SHALL add no edge.

#### Scenario: Deterministic search and path endpoints
- **WHEN** the planner searches and returns a route
- **THEN** Search SHALL be breadth-first and SHALL expand each waypoint's neighbors in ascending waypoint-id order. The returned path SHALL omit the start waypoint and include the destination as `WaypointTarget` entries.

#### Scenario: Open portal connects two spaces
- **WHEN** a yard waypoint chains to a door waypoint and the door's `portalState` is `open` toward a chambers waypoint
- **THEN** `planWaypointPath` SHALL return a path that ends on the chambers waypoint and includes that waypoint's `spaceId`

#### Scenario: Ajar portal connects both directions
- **WHEN** the door's runtime `portalState` is `ajar` and no shorter route exists
- **THEN** `planWaypointPath` SHALL return a path that includes the far-side waypoint, and planning from that far-side waypoint back to the near side SHALL also return a path

#### Scenario: Closed or barred portal is not an edge
- **WHEN** the same door's `portalState` is `closed` or `barred` and no other route exists
- **THEN** `planWaypointPath` SHALL return `blocked` and an empty path

#### Scenario: Already at the destination and unknown ids
- **WHEN** the current waypoint equals the destination, or either waypoint id is absent from the directory
- **THEN** the result SHALL be `already_there` with an empty path, or `unknown_waypoint`, and SHALL NOT invent coordinates

#### Scenario: Explicit outdoor neighbors do not fall back to a chain
- **WHEN** a space declares `neighborWaypointIds` on at least one waypoint
- **THEN** planning SHALL traverse only those undirected neighbor edges and SHALL NOT also link consecutive waypoints that were left unconnected

### Requirement: In-flight path truncation when a portal closes

`truncatePathAtClosedPortals` SHALL run once per unpaused frame before the kinematics loop without re-reading portal state mid-`dt`. It SHALL drop portal hops that became impassable and SHALL pair with locomotion `Blocked` outcomes when truncation would otherwise cause silent doorway dwell (**S3-11**).

#### Scenario: Already on the near side when the door bars

- **WHEN** the entity's current waypoint is the near side, `activePath` contains only the far-side waypoint, and the portal becomes `closed` or `barred` before an unpaused `stepFrame` whose `dtSeconds` is large enough to cross
- **THEN** truncation SHALL clear that far-side entry, the entity's `spaceId` SHALL stay on the near side, and kinematics SHALL emit `outcome: Blocked` rather than silent dwell at the threshold

#### Scenario: Door bars while an entity still has the far side on its path

- **WHEN** an active path contains the near-side door waypoint followed by the far-side waypoint and the portal then becomes `barred`
- **THEN** truncation SHALL keep the near-side waypoint and remove the far-side waypoint and any targets after it, and the entity SHALL be allowed to finish the near-side hop if still in motion

### Requirement: Coordinator move request does not mutate on failure

`SimulationCoordinator` SHALL dispatch waypoint and portal effects only for successful requests, preserve state on failures, revalidate active paths against portal states before unpaused kinematics, and plan from the entity's live position anchor when replanning after partial movement (**S3-12**).

#### Scenario: Successful move dispatch and cognitive phase

- **WHEN** planning returns `path`
- **THEN** `SimulationCoordinator.requestWaypointMove(entityId, destinationWaypointId)` SHALL dispatch only `move_entity_to_waypoint` when planning returns `path`. The existing reducer SHALL set `cognitivePhase` to `moving` unless the entity is already `deliberating`, in which case the path SHALL be stored and the phase SHALL stay `deliberating`.

#### Scenario: No-op success and failure immutability

- **WHEN** `requestWaypointMove` returns `already_there` or a failure status
- **THEN** `already_there` SHALL succeed with no dispatch. `blocked`, `unknown_waypoint`, `unknown_entity`, and `paused` SHALL leave `WorldState` unchanged.

#### Scenario: Portal update dispatch and unknown props

- **WHEN** `requestSetPortalState(propId, portalState)` is called
- **THEN** `requestSetPortalState(propId, portalState)` SHALL dispatch the existing `update_prop_state` effect, and SHALL leave state unchanged with `unknown_prop` when the prop id is absent.

#### Scenario: Active path truncation precedes movement

- **WHEN** an unpaused frame is stepped
- **THEN** `stepFrame` SHALL truncate active paths against current portal states, including the hop from the entity's current waypoint, before `stepKinematics` whenever the frame is not paused.

#### Scenario: Unknown entity and paused request preserve state

- **WHEN** `requestWaypointMove` is called with an `entityId` absent from `WorldState`, or while `WorldState.paused` is true
- **THEN** the result SHALL be `unknown_entity` or `paused`, and no entity position, path, or phase SHALL change

#### Scenario: Blocked request preserves positions

- **WHEN** `requestWaypointMove` is called toward a waypoint behind a `barred` portal
- **THEN** the entity's `position`, `spaceId`, `activePath`, and `cognitivePhase` SHALL equal the pre-call state

#### Scenario: Successful request then a closing door stops at the threshold

- **WHEN** a move through an `open` portal is dispatched and the portal is set to `barred` before the entity reaches the far side
- **THEN** the next unpaused `stepFrame` SHALL truncate the path so the entity can still reach the near side and SHALL NOT enter the far `spaceId`

#### Scenario: Retarget uses current body anchor

- **WHEN** an entity is mid-hop between waypoints and `requestWaypointMove` is called toward a new destination while the body is within `ZERO_SEGMENT_EPSILON_METERS` of an intermediate position
- **THEN** planning SHALL treat the start anchor as the entity's current position and nearest in-space waypoint by ascending id tie-break rather than only the last snapped `waypointId`, and the returned path SHALL be reachable from the current `spaceId`

### Requirement: Hop metadata in metres

Each `WaypointTarget` on an active path SHALL carry the straight-line segment length in metres from the previous hop anchor (entity position at assignment or prior waypoint) to the target position, computed deterministically from registry coordinates.

#### Scenario: Path assignment records hop length

- **WHEN** `move_entity_to_waypoint` stores a planned path on an entity
- **THEN** every path entry SHALL include `hopMeters` within float tolerance of the Euclidean distance from the prior anchor to that target's position

#### Scenario: Golden harness reads hop metres

- **WHEN** a golden script advances an entity across the proving-slice portal pair
- **THEN** checkpoint assertions SHALL observe monotonic `hopMeters` consistent with authored waypoint positions in the pack

### Requirement: Portal plane space identity

When integration crosses a hop whose target lies in a different `spaceId` than the segment start, `stepKinematics` SHALL set the entity's `spaceId` to the target's `spaceId` at the arrival snap (or equivalent commit boundary), not only after lagging waypoint-id updates.

#### Scenario: Mid-hop portal crossing updates space

- **WHEN** an entity traverses an open portal hop from a near-side waypoint to a far-side waypoint in a single frame with sufficient `dtSeconds`
- **THEN** the entity's `spaceId` after the step SHALL match the far-side target and coordinator telemetry for `waypoint_arrival` SHALL report the same space

#### Scenario: Truncation before crossing keeps near space

- **WHEN** a portal becomes `closed` or `barred` while the far-side hop remains on `activePath`
- **THEN** truncation SHALL remove the far-side hop before commit runs and the entity SHALL remain in the near `spaceId` unless it already arrived at the near waypoint
