# starter-hold-embodied-slice Specification

## Purpose
Provide a three-room embodied proving slice for Epoch 1, authored only in content, where the headless session can walk a direct operative through open and ajar portals, stop at closed or barred doors and collision props, while NPCs retain waypoint locomotion.

## Requirements

### Requirement: Starter yard and chambers pack
`src/content/worlds/starterHoldPack.ts` SHALL export an `EpochModulePackInput` containing the starter yard, chambers and record hall, the three portals joining them, collision props, and exactly three embodied characters, without leaking content ids into domain or application.

#### Scenario: Starter pack topology and occupants
- **WHEN** the starter pack is exported
- **THEN** `src/content/worlds/starterHoldPack.ts` SHALL export an `EpochModulePackInput` with an `outdoor_area` yard, an `indoor_room` chambers and an `indoor_room` record hall, `connectedSpaceIds` linking the yard and the chambers, the chambers and the hall, and the hall and the yard, yard waypoints that form a walkable chain or explicit neighbor graph, three portal props, and exactly three embodied characters: the yard walker (waypoint locomotion), the player operative (`direct` locomotion) and a hall clerk (waypoint locomotion, idle on a hall waypoint). The portals SHALL be: the chambers door, yard to chambers, initially `open`; the hall door, chambers to hall, initially `ajar`; and the postern, at the far end of the yard to the far end of the hall, initially `closed`.

#### Scenario: Starter scope and engine independence
- **WHEN** the pack and engine source are defined
- **THEN** The pack SHALL contain no offices, rivals, or threads. Domain and application source SHALL NOT reference these Highglass ids.

#### Scenario: Pack registers through EpochModuleRegistry
- **WHEN** `registerPack` is called with the starter hold pack
- **THEN** all three spaces, all three portal props, every collision prop and all three characters SHALL be retrievable by id, and each portal's target waypoint SHALL belong to the space it leads into

#### Scenario: The operative walks directly and the others keep their waypoints

- **WHEN** the starter pack is registered and the world is spawned
- **THEN** `char_player_operative` SHALL be a direct body, and `char_yard_walker` and the hall clerk SHALL be waypoint bodies standing on their starting waypoints

#### Scenario: Every room has collision props

- **WHEN** the starter stages are exported
- **THEN** each of the three stages SHALL place at least two registered clutter props, together using at least one box, one radial and one multi-part shape across the pack, and each clutter prop SHALL lie at least `1` m clear of every waypoint and of every door's crossing approach. Static doorway jambs MAY be closer to their portal, but SHALL leave the threshold and crossing lane clear.

### Requirement: Matching stage blueprints and headless door crossing
`src/content/scene/starterHoldStages.ts` SHALL export matching starter-space stage blueprints, and headless tests SHALL verify open-door crossing, return-path planning, and barred-door rejection.

#### Scenario: Matching stage and portal visual
- **WHEN** starter stage blueprints are exported
- **THEN** `src/content/scene/starterHoldStages.ts` SHALL export one `StageSceneBlueprint` per starter space, each `spaceId` matching the pack, and every door prop SHALL be `isPortal: true` so the existing portal hinge yaw applies. Each portal SHALL be drawn in both rooms it joins, in front of that room's threshold waypoint, as the same portal prop. Each leaf SHALL pivot at one leaf edge and swing away from its threshold, so `open` and `ajar` swing it off the doorway while `closed` and `barred` keep it across. Every portal side SHALL have paired, registered stone jambs with a clear centre lane. In each room a door is crossed either by walking into the picture (`W`) or toward the camera (`S`). The yard-to-chambers door SHALL sit at the yard perimeter in a visible opening in the boundary wall, aligned with a reachable room-side threshold; the wall SHALL leave the doorway unobstructed.

#### Scenario: Yard exit is reachable and passable
- **WHEN** the starter hold is built and the operative walks to the yard threshold
- **THEN** the door and threshold SHALL be at the yard perimeter doorway, the room-side approach SHALL be clear, and an open door SHALL allow the operative to cross into the chambers. A closed or barred leaf SHALL span the opening and hold the operative in the yard.

#### Scenario: Headless passable door crossing
- **WHEN** the headless test exercises open-door travel
- **THEN** A headless test SHALL register the pack on `SimulationCoordinator`, call `requestWaypointMove` from the yard through the open door, step frames, and observe the traveler's `spaceId` become the chambers. Planning from the chambers threshold back to the yard SHALL also return a path while the door stays passable.

#### Scenario: Headless barred door rejection
- **WHEN** the headless test exercises barred-door travel
- **THEN** The barred case SHALL call `requestSetPortalState(propId, 'barred')` and then `requestWaypointMove`, which SHALL return `blocked` with the traveler still in the yard.

#### Scenario: Open door crossing in a headless coordinator
- **WHEN** the starter portal is `open` and the yard character is requested to move to the chambers threshold across unpaused frames at `FAST_EVAL_PACING_CONFIG` or with a sufficient `dtSeconds`
- **THEN** the character's `spaceId` SHALL become the chambers space id and a waypoint arrival SHALL have been recorded for the chambers threshold

#### Scenario: Barred door refuses the move
- **WHEN** the test calls `requestSetPortalState` with `barred` and then `requestWaypointMove` toward the chambers threshold
- **THEN** the move result SHALL be `blocked` and the character's `spaceId` SHALL remain the yard

#### Scenario: Return path across the same open door
- **WHEN** the traveler has arrived in the chambers and the portal is still `open`
- **THEN** `planWaypointPath` from the chambers threshold back to the yard threshold SHALL return a path

#### Scenario: Headless direct walk through the open door and back

- **WHEN** a headless `PlaySession` on the starter launch, focused on the operative, applies input frames that walk it from the hearth to the chambers yard-door threshold, hold the key that crosses that door into the yard, then hold the key that crosses back, with the chambers door `open`
- **THEN** the operative's `spaceId` SHALL become the yard and then the chambers again, and each frame's resident stage SHALL follow it once the warm-up settles

#### Scenario: Headless direct walk through the ajar hall door and back

- **WHEN** the operative walks from the chambers to the hall door threshold and holds the key that crosses it with the hall door `ajar`, then crosses back
- **THEN** it SHALL enter the record hall and return to the chambers

#### Scenario: Headless direct walk stops at the closed postern

- **WHEN** the operative walks to the postern threshold in the yard or in the hall and holds the key that crosses it while the postern is `closed`
- **THEN** it SHALL stay in its room and SHALL be held by the leaf

#### Scenario: An opened postern closes the loop

- **WHEN** the postern is set `open` through a portal request and the operative crosses it from the hall
- **THEN** it SHALL arrive in the yard, so a walk can go yard to chambers to hall to yard

#### Scenario: Doors in any state block correctly

- **WHEN** a door is `closed` or `barred`
- **THEN** the operative SHALL stay in its room and SHALL be held by that door's leaf in either room

#### Scenario: Props and the clerk block

- **WHEN** the operative walks into a collision prop or into the standing clerk
- **THEN** it SHALL be held clear of the prop's footprint and of the clerk's disc, and SHALL slide along them

#### Scenario: Every passable landing and approach is clear

- **WHEN** any door is in any state
- **THEN** neither of its threshold waypoints SHALL lie within `0.22` m of its leaf's footprint in that room, each threshold SHALL be reachable within `0.5` m from its room's floor without crossing a prop, and the closed leaf SHALL lie across the line from its threshold along the crossing direction
