## Purpose

Lets the player walk a direct-mode body over the stage floor with the keyboard steer, blocked by the floor edge, other bodies and prop footprints, and through open doorways into the next room, while NPCs keep their waypoint paths.

## ADDED Requirements

### Requirement: Locomotion mode is authored per character

A character blueprint MAY declare `locomotionMode` as `waypoint` or `direct`; an absent mode SHALL mean `waypoint`. A spawned entity SHALL carry its blueprint's mode, and a loaded world SHALL take each entity's mode from the registered blueprint. Entity state from before this change SHALL load as `waypoint`.

#### Scenario: An absent mode means waypoint

- **WHEN** a character blueprint omits `locomotionMode`
- **THEN** it SHALL parse without the field, and its spawned entity SHALL be a waypoint body

#### Scenario: A direct character spawns direct

- **WHEN** a pack registers a character with `locomotionMode` `direct` and the coordinator spawns the world
- **THEN** that entity SHALL be a direct body, and every other character SHALL be a waypoint body

#### Scenario: An unknown mode is rejected

- **WHEN** a character blueprint sets `locomotionMode` to a value other than `waypoint` or `direct`
- **THEN** registration SHALL fail on that field

#### Scenario: A coordinator save keeps the steer and lockout

- **WHEN** the coordinator saves a world whose direct body holds a steer, a turn and a hop lockout, then loads it
- **THEN** the loaded body SHALL be direct with the same steer, turn and lockout, and the loaded world's hash SHALL equal the saved world's hash

#### Scenario: Loading takes the mode from the registry

- **WHEN** a save made while a character was a waypoint body is loaded into a registry that authors it `direct`, or the reverse
- **THEN** the loaded entity SHALL have the registry's mode, and a body loaded as waypoint SHALL hold no steer, turn or lockout

#### Scenario: An old save loads unchanged

- **WHEN** a snapshot whose entities carry no mode, steer or lockout is loaded
- **THEN** its hash SHALL equal the hash it had before this change

#### Scenario: A malformed direct snapshot is rejected

- **WHEN** a snapshot gives an entity a steer with a non-finite component or a length outside `(0, 1]`, a lockout of `0` or outside `(0, 0.4]` (no lockout is stored by omission), both a steer and a turn, or a steer, turn or lockout without the direct mode
- **THEN** decoding SHALL fail with a validation error and no world SHALL be loaded

### Requirement: A direct steer is stored without moving the body

The simulation SHALL accept a direct steer effect for a direct body: a ground direction whose length is in `(0, 1]` and no turn, or no direction and a turn of `left`, `right` or none. Applying it SHALL store them, clear the body's waypoint path, leave a `moving` phase as `idle`, and leave position and facing unchanged.

#### Scenario: A steer is stored

- **WHEN** a direct steer of `[1, 0]` with no turn is applied to a direct body that has a waypoint path
- **THEN** the body SHALL hold steer `[1, 0]` and no turn, its path SHALL be empty, and its position and facing SHALL be unchanged

#### Scenario: Clearing the steer

- **WHEN** a direct steer of none with no turn is applied
- **THEN** the body SHALL hold no steer and no turn

#### Scenario: A non-direct body refuses a steer

- **WHEN** a direct steer is applied to a waypoint body or to an unknown entity id
- **THEN** the effect SHALL be rejected with reason `not_direct_body` or `unknown_entity`, and the world SHALL be unchanged

#### Scenario: An invalid steer is refused

- **WHEN** a direct steer has a non-finite component, a length of `0` or more than `1 + 1e-6`, or both a direction and a turn
- **THEN** the effect SHALL be rejected with reason `invalid_steer`, and the world SHALL be unchanged

### Requirement: Waypoint movement refuses a direct body

A waypoint path effect for a direct body SHALL be rejected with reason `direct_body`. A coordinator waypoint move request SHALL check pause, then the entity, then the direct mode, and SHALL return `direct_body` for a direct body without changing the world.

#### Scenario: A waypoint request for a direct body

- **WHEN** the simulation is unpaused and a waypoint move is requested for a direct body
- **THEN** the result SHALL be `direct_body`, and the body's position, path, steer and phase SHALL be unchanged

#### Scenario: A paused waypoint request for a direct body

- **WHEN** the simulation is paused and a waypoint move is requested for a direct body
- **THEN** the result SHALL be `paused`

#### Scenario: A waypoint path effect for a direct body

- **WHEN** a waypoint path effect is applied to a direct body
- **THEN** the effect SHALL be rejected with reason `direct_body`, and the body's path SHALL stay empty

### Requirement: A direct body walks along its steer and faces it

Each unpaused simulation step SHALL move a direct body holding a steer at its walk speed times the steer's length, in sub-steps of at most `1/60` s, and turn its facing toward the steer at its yaw speed. Movement SHALL NOT wait for facing. With no steer and no turn the body SHALL not move. Paused steps SHALL move nothing. Waypoint bodies SHALL step exactly as before.

#### Scenario: One second of forward

- **WHEN** a direct body with walk speed `1.4` m/s on open floor holds steer `[1, 0]` for 60 unpaused steps of `1/60` s
- **THEN** it SHALL have moved `1.4` m along `+X` within `1e-6` m, and its height SHALL be unchanged

#### Scenario: A diagonal keeps full speed

- **WHEN** a direct body holds steer `[√½, −√½]` for one second on open floor
- **THEN** it SHALL have moved `walkSpeed` metres along that steer

#### Scenario: A shorter steer walks slower

- **WHEN** a direct body holds steer `[0.5, 0]` for one second on open floor
- **THEN** it SHALL have moved half of `walkSpeed` along `+X`

#### Scenario: A large step is sub-stepped

- **WHEN** a direct body walking toward a footprint `0.5` m thick is stepped once with `dtSeconds` `0.25`
- **THEN** it SHALL stop at the footprint and SHALL NOT pass through it

#### Scenario: Facing turns toward the steer

- **WHEN** a direct body facing yaw `0` with yaw speed `6` rad/s takes one `1/60` s step holding steer `[1, 0]`
- **THEN** its yaw SHALL have moved by `0.1` rad toward `π / 2`, and after enough further steps it SHALL equal `π / 2`

#### Scenario: A reversal turns by increasing yaw

- **WHEN** a direct body's steer points exactly opposite its facing
- **THEN** its yaw SHALL turn by increasing yaw, the same way every time

#### Scenario: Releasing stops the body that step

- **WHEN** a walking direct body's steer is cleared
- **THEN** the next step SHALL leave its position and yaw unchanged

#### Scenario: Turn in place

- **WHEN** a direct body with yaw speed `6` rad/s holds turn `left` and no steer for `1/60` s
- **THEN** its position SHALL be unchanged and its yaw SHALL have increased by `0.1` rad; with `right` it SHALL have decreased by `0.1` rad. Left and right are the body's own, so a body facing into the picture turns toward screen left on `left`, and a body facing the camera turns toward screen right on `left`

#### Scenario: A body with no walk speed only turns

- **WHEN** a direct body with walk speed `0` holds a steer
- **THEN** its position SHALL be unchanged and its facing SHALL still turn toward the steer

#### Scenario: Paused steps do not move

- **WHEN** the world is paused and a direct body holds a steer
- **THEN** stepping SHALL leave its position and yaw unchanged

#### Scenario: A walking step is reported

- **WHEN** a direct body moves during a step
- **THEN** the step result SHALL report that body, its space and the distance it moved, so later consumers such as footsteps and noticing can read it

#### Scenario: Waypoint bodies are unchanged

- **WHEN** a world with no direct body is stepped
- **THEN** every entity's position, yaw, arrivals and the world hash SHALL equal those produced before this change

### Requirement: The floor, other bodies and prop footprints block a direct body

A direct body SHALL stay on its space's walkable floor and out of other bodies' discs and prop footprints. Each sub-step SHALL apply the X part of the move, then the Z part, dropping either part that would break a limit; when both are dropped it SHALL try the move along the blocking edge. A space with no floor SHALL not move a direct body.

#### Scenario: The floor edge stops the body

- **WHEN** a direct body holds a steer toward its stage's edge for long enough to cross it
- **THEN** it SHALL stop with its centre at least `0.22` m and at most `0.22` m plus one sub-step inside the stage footprint on that axis

#### Scenario: The body slides along a straight edge

- **WHEN** a direct body at the floor's `+X` edge holds steer `[√½, √½]`
- **THEN** its X SHALL stay within one sub-step of the edge and its Z SHALL increase by `walkSpeed × √½` per second

#### Scenario: The body slides along an angled face

- **WHEN** a direct body walks diagonally into a footprint turned `45°` so that both the X and the Z part of each move point into it
- **THEN** it SHALL move along the face instead of stopping

#### Scenario: Another body blocks

- **WHEN** a direct body walks straight toward a standing embodied body in the same space
- **THEN** their centres SHALL stay at least `0.44` m apart

#### Scenario: Bodies in other spaces or off stage do not block

- **WHEN** another body occupies the same coordinates but in a different space, or in an off-stage region
- **THEN** it SHALL NOT block the direct body

#### Scenario: A prop footprint blocks

- **WHEN** a direct body walks toward a prop on open floor
- **THEN** its centre SHALL stay at least `0.22` m outside that prop's footprint

#### Scenario: A body that starts overlapping walks out, never deeper

- **WHEN** a direct body starts inside another body's disc, inside a prop footprint or outside the floor, and is given steers in every direction
- **THEN** no step SHALL increase its penetration into any limit it already breaks, a step that reduces the penetration SHALL be taken, and no step SHALL break a limit it did not already break

#### Scenario: A closing door does not trap the body

- **WHEN** a door's state changes so that its leaf's footprint covers a standing direct body
- **THEN** the body SHALL be able to walk out of the leaf and SHALL NOT be able to walk deeper into it

#### Scenario: No floor, no movement

- **WHEN** a direct body is in a space that has no walkable floor
- **THEN** holding a steer SHALL leave its position unchanged

### Requirement: Prop footprints come from the shape descriptor

The shell SHALL build each stage prop's footprint from its resolved shape: one ground rectangle per box part and one circle per radial or icosahedron part, scaled, offset and turned exactly as the renderer places the mesh, plus `0.03` m. A portal's footprint SHALL turn with its hinge state by the renderer's hinge rule. Every stage prop SHALL block.

#### Scenario: A box prop's footprint

- **WHEN** a prop at `[2, 0, 3]` with yaw `0` and scale `1` resolves to one box part `0.9 × 0.9` with no X or Z offset
- **THEN** its footprint SHALL be the rectangle centred on `[2, 3]` with half-extents `0.48 × 0.48`

#### Scenario: Scale, yaw and part offset

- **WHEN** a prop is scaled, turned and has a part offset from its origin
- **THEN** its footprint SHALL be that part's rectangle after the same scale, offset and yaw the renderer applies to the part mesh

#### Scenario: Multi-part props

- **WHEN** a prop resolves to several parts
- **THEN** a point inside any part's footprint SHALL be blocked, and a point outside all of them SHALL NOT

#### Scenario: Radial and icosahedron parts

- **WHEN** a part is a cylinder, cone or icosahedron whose largest radius is `r`, and the prop's larger ground scale is `s`
- **THEN** its footprint SHALL be a circle of radius `r × s + 0.03` m about the part centre, which contains every drawn vertex

#### Scenario: A door footprint follows its hinge

- **WHEN** a portal prop is `closed` or `barred`, then `ajar`, then `open`
- **THEN** its footprint SHALL turn about the prop's origin by the same hinge angle the renderer draws for each state, in the same sense

#### Scenario: An unresolvable prop is reported

- **WHEN** a stage prop's shape cannot be resolved while the footprints are built
- **THEN** that prop SHALL have no footprint, and a warning naming the stage and prop SHALL be recorded

#### Scenario: The walkable floor

- **WHEN** a space's stage footprint is `12 × 10` m and its space origin is `[ox, 0, oz]`
- **THEN** its walkable floor SHALL be `ox ± 5.78` on X and `oz ± 4.78` on Z

### Requirement: An open doorway moves the body into the next room

Each side of a portal SHALL have a crossing direction, taken from its stage's portal prop. A direct body within `0.5` m of a side's waypoint, steering within `60°` of that side's crossing direction, SHALL be placed in the other room when the portal is `open` or `ajar`: on the other side's waypoint, or on the first clear point `0.25` or `0.5` m from it into the other room. `closed` and `barred` SHALL not move it, and after a crossing the body SHALL not cross again for `0.4` s.

#### Scenario: Open door crossing

- **WHEN** a direct body holds a steer along the crossing direction within `0.5` m of the near waypoint of an `open` portal
- **THEN** within that step its space SHALL become the far space, its position SHALL equal the far waypoint, its steer and facing SHALL be kept, and the crossing SHALL be reported for the step

#### Scenario: The crossing works from both sides

- **WHEN** a direct body on the far side holds a steer along the far side's crossing direction within `0.5` m of the far waypoint
- **THEN** it SHALL cross to the near side

#### Scenario: Ajar crosses, closed and barred do not

- **WHEN** the portal is `ajar`, then `closed`, then `barred`
- **THEN** the `ajar` portal SHALL move the body and the `closed` and `barred` portals SHALL NOT, leaving it in its space

#### Scenario: Walking past or away does not cross

- **WHEN** a direct body within `0.5` m of the near waypoint steers more than `60°` away from the crossing direction, including along the doorway or back into its room
- **THEN** it SHALL NOT cross

#### Scenario: A side with no crossing direction never crosses

- **WHEN** a portal side's stage has no portal prop for it, or the portal's two waypoints are not in different spaces
- **THEN** a body SHALL NOT cross from that side, and a warning naming the portal SHALL be recorded once when the geometry is set

#### Scenario: The lockout stops ping-pong

- **WHEN** a body has just crossed and steers back along the other side's crossing direction
- **THEN** it SHALL NOT cross again until `0.4` s of unpaused steps have passed

#### Scenario: An occupied waypoint lands beside it

- **WHEN** the far waypoint is covered by another body's disc, but a point `0.25` m from it into the far room is clear
- **THEN** the body SHALL land on that point

#### Scenario: A fully blocked landing refuses and says so

- **WHEN** the far waypoint and both fallback points are blocked
- **THEN** the body SHALL stay in its space, the step SHALL report a refused crossing naming the portal, and the play status SHALL read `landing_blocked` as text

#### Scenario: A crossing is logged

- **WHEN** a body crosses a portal
- **THEN** a telemetry record SHALL name the body, the portal and both spaces

#### Scenario: A crossing swaps the stage and cuts the camera

- **WHEN** the focus body crosses a portal during a frame
- **THEN** that frame's resident stage SHALL be the far space's stage, the body SHALL be marked as teleported so its drawn pose snaps, and the camera SHALL be placed for the new stage without blending from the old one

### Requirement: The session drives the focus body from the page's steer

`PlaySession` SHALL pass the frame's steer to a direct focus body as a direct steer whenever it differs from what the body holds, before stepping. A turn SHALL take effect only after it has been held for `0.1` s of frame time. A frame with no steer input SHALL change nothing. A focus change, a rejected steer, and a page that can no longer act SHALL clear the body's steer.

#### Scenario: Holding forward walks the focus body

- **WHEN** a direct focus body receives frames whose steer is `[0, -1]` for one second, unpaused
- **THEN** it SHALL have moved `walkSpeed` metres along `−Z`, less any blocking

#### Scenario: A held steer is dispatched once

- **WHEN** the same steer arrives on many consecutive frames
- **THEN** exactly one direct steer SHALL be dispatched for it

#### Scenario: Release stops the body

- **WHEN** a frame's steer and turn are both empty after a walk
- **THEN** a clearing steer SHALL be dispatched, and the body SHALL not move on later frames

#### Scenario: A brief turn between chords is ignored

- **WHEN** a held diagonal becomes a turn for less than `0.1` s of frames before the keys are released or the diagonal returns
- **THEN** the body's facing SHALL NOT turn in place during those frames

#### Scenario: A held turn turns the body

- **WHEN** a turn is held for more than `0.1` s of frames
- **THEN** the body SHALL turn in place from that point

#### Scenario: Pausing stops the body and keeps it stopped

- **WHEN** a walking body's page pauses, enters lab mode or starts a room warm-up, and the keys are released before the page can act again
- **THEN** a clearing steer SHALL be dispatched while the page cannot act, and the body SHALL not move after it can

#### Scenario: A frame without steer input changes nothing

- **WHEN** a frame carries no steer input
- **THEN** no direct steer SHALL be dispatched

#### Scenario: A focus change clears the old body

- **WHEN** the focus moves from a walking direct body to another entity
- **THEN** the previous body SHALL hold no steer and no turn

#### Scenario: A rejected steer clears instead of repeating

- **WHEN** a dispatched direct steer is rejected
- **THEN** a clearing steer SHALL be dispatched, and the same rejected steer SHALL NOT be dispatched again on later frames

#### Scenario: A waypoint focus body ignores the steer

- **WHEN** the focus body is a waypoint body and frames carry a steer
- **THEN** no direct steer SHALL be dispatched, and the body SHALL not move except along its waypoint path

#### Scenario: A direct floor click is refused

- **WHEN** the simulation is unpaused and the focus body is direct, and the floor is clicked anywhere
- **THEN** the result SHALL be `direct_body` and no waypoint SHALL be queried; while paused it SHALL be `paused`

#### Scenario: A direct character needs a stage

- **WHEN** a launch authors a direct character whose starting space has no stage
- **THEN** the session SHALL refuse the launch with an error naming the character and space, before the world changes

#### Scenario: The page's keys reach the body

- **WHEN** the input frame holds `W` and the stage can draw, unpaused, and the result of applying it is passed as the frame's steer
- **THEN** the direct focus body SHALL walk along the latched forward; with the game paused, in lab mode or warming it SHALL stand

#### Scenario: The page walks the operative through the door

- **WHEN** on the reference Mac the player walks the operative from the hearth to the chambers door and through it, then back, using the keys whose steer points through the doorway
- **THEN** the operative SHALL walk, face its direction of travel, stop at the floor edge and at the door leaf, cross into the other room, and the drawn stage SHALL change each time
