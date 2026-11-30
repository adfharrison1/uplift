# shape-descriptor Specification

## Purpose

Give every drawn stage prop one content-authored shape entry (a surface and one or more primitive parts with dimensions and offsets) that the renderer, the later footprint builder and later footstep or door audio all read, so no consumer keeps its own copy of mesh numbers.

## Requirements

### Requirement: Shape vocabulary

A shape part SHALL name exactly one primitive from `box`, `cylinder`, `cone` and `icosahedron`, positive finite dimensions for that primitive no greater than `200` m, a local offset whose components lie in `[-200, 200]` m, and optionally a surface from the surface-material vocabulary (`mud`, `stone`, `wood`, `metal`, `earth`). Dimensions and offset are prop-local, before the prop's scale. A part breaking any rule SHALL be rejected when parsed.

#### Scenario: Each primitive parses with its own dimensions

- **WHEN** a box with width, height and depth, a cylinder with top radius, bottom radius and height, a cone with radius and height, and an icosahedron with radius are parsed, each with an offset and a surface
- **THEN** each SHALL parse as a part, and its parsed primitive, dimensions, offset and surface SHALL equal the authored values

#### Scenario: An unknown primitive is rejected

- **WHEN** a part naming primitive `torus` is parsed
- **THEN** parsing SHALL fail and SHALL report the primitive field

#### Scenario: Non-positive or non-finite dimensions are rejected

- **WHEN** a box part has a depth of `0`, or a cylinder part has a height of `NaN`, or an icosahedron has a radius of `Infinity`
- **THEN** parsing SHALL fail for each part

#### Scenario: The dimension ceiling is inclusive

- **WHEN** a box with width `200` and a box with width `200.001` are parsed
- **THEN** the first SHALL parse and the second SHALL fail

#### Scenario: Offsets are bounded and finite

- **WHEN** parts with an offset component of `200`, `-200.001`, `NaN`, or an offset of two components are parsed
- **THEN** the first SHALL parse and the others SHALL fail

#### Scenario: Dimensions for a different primitive are rejected

- **WHEN** a part names primitive `icosahedron` but supplies box width, height and depth instead of a radius
- **THEN** parsing SHALL fail

#### Scenario: A surface outside the vocabulary is rejected

- **WHEN** a part names surface `glass`
- **THEN** parsing SHALL fail and SHALL report the surface field

### Requirement: Shape entries hold one or more parts

A shape entry SHALL hold a surface from the surface-material vocabulary and between `1` and `16` shape parts in authored order. Unknown fields SHALL be rejected, so later fields such as state variants are explicit additions.

#### Scenario: A multi-part entry parses in order

- **WHEN** an entry with surface `wood` and three parts (a box top and two cylinder legs) is parsed
- **THEN** it SHALL parse with surface `wood` and the three parts in authored order

#### Scenario: An entry without parts is rejected

- **WHEN** an entry with an empty `parts` list is parsed
- **THEN** parsing SHALL fail and SHALL report the `parts` field

#### Scenario: The part cap is inclusive

- **WHEN** an entry with `16` parts and an entry with `17` parts are parsed
- **THEN** the first SHALL parse and the second SHALL fail

#### Scenario: An entry without a surface is rejected

- **WHEN** an entry with parts but no surface is parsed
- **THEN** parsing SHALL fail and SHALL report the surface field

### Requirement: Drawn geometry is fully determined by application data

The radial segment count for cylinders and cones and the subdivision detail for icosahedra SHALL be fixed values owned by the application shape contract, and the renderer SHALL draw with those values, so a later footprint builder can derive the drawn mesh's extent without Three.js.

#### Scenario: The renderer uses the contract's tessellation

- **WHEN** a cylinder prop and an icosahedron prop are built by the stage renderer
- **THEN** the cylinder geometry's radial segment count and the icosahedron geometry's detail SHALL equal the values exported by the application shape contract

### Requirement: Shape library keyed by kitbash id

A shape library SHALL map lowercase identifier-token keys to shape entries. The library SHALL be content data supplied through the launch payload. Application and domain SHALL NOT contain exemplar shape ids or shape tables.

#### Scenario: A library with an invalid key is rejected

- **WHEN** a shape library with the key `Oak Door` is parsed
- **THEN** parsing SHALL fail and SHALL name that key

#### Scenario: Application stays free of shape tables

- **WHEN** the application source files are scanned as raw text by the architecture tests
- **THEN** none SHALL import from `src/content/`, and none SHALL contain any key of the proving-slice shape library

### Requirement: Every stage prop names its shape

A stage prop SHALL name its `kitbashId` explicitly; the stage schema SHALL NOT supply a default shape id. A prop's own surface SHALL be optional, with no default, so the shape's surface applies unless the prop overrides it.

#### Scenario: A prop without a kitbash id is rejected

- **WHEN** a stage blueprint whose prop omits `kitbashId` is parsed
- **THEN** parsing SHALL fail and SHALL name that prop's `kitbashId` field

#### Scenario: A prop without a surface keeps it unset

- **WHEN** a stage blueprint whose prop omits its surface is parsed
- **THEN** the parsed prop SHALL have no surface value

### Requirement: One prop-to-shape resolver

A single pure resolver SHALL return, for a stage prop and a shape library, the entry the library owns under the prop's `kitbashId`, the prop surface (the prop's own surface when authored, otherwise the entry's), and each part with its effective surface (the part's own surface when authored, otherwise the prop surface). Inherited object properties SHALL NOT count as entries. The resolver SHALL NOT mutate either input.

#### Scenario: A prop without its own surface takes the shape's surface

- **WHEN** a prop with `kitbashId` `crate_prop` and no authored surface is resolved against a library whose single-part `crate_prop` entry has surface `wood`
- **THEN** the resolver SHALL return the `crate_prop` entry, the prop surface `wood`, and its part with effective surface `wood`

#### Scenario: A prop's own surface wins

- **WHEN** a prop with `kitbashId` `crate_prop` and an authored surface `metal` is resolved against the same library
- **THEN** the prop surface and the part's effective surface SHALL be `metal`, and the returned entry SHALL be unchanged

#### Scenario: A part's own surface wins for that part only

- **WHEN** a prop with authored surface `wood` resolves to an entry whose first part has surface `metal` and whose second part has none
- **THEN** the prop surface SHALL be `wood`, the first part's effective surface SHALL be `metal`, and the second part's SHALL be `wood`

#### Scenario: An unknown kitbash id resolves to a typed miss

- **WHEN** a prop whose `kitbashId` is not in the library is resolved
- **THEN** the resolver SHALL return a miss naming that `kitbashId` and SHALL NOT throw

#### Scenario: An inherited property name is a miss

- **WHEN** a prop whose `kitbashId` is `constructor` is resolved against a library without that key
- **THEN** the resolver SHALL return a miss naming `constructor`

#### Scenario: The renderer draws what the resolver returns

- **WHEN** a stage with one prop at scale `[1, 1, 1]` whose entry has a single box part `0.9 × 0.9 × 0.9` m with offset `[0, 0.45, 0]` is built by the stage renderer
- **THEN** that prop's mesh bounding box in prop-group space SHALL equal the box's dimensions centred on the offset

### Requirement: Interim launch check for shapes

Building a launch session SHALL parse the shape library and check every prop in every launch stage against it before the session changes any state. All unknown shape ids SHALL be collected into one error naming each stage id, prop id and `kitbashId`, and the session SHALL NOT be constructed. `validateLaunch` absorbs this check later.

#### Scenario: Every unknown shape is reported at once

- **WHEN** a launch has two stages, one with a prop whose `kitbashId` is `missing_a` and one with a prop whose `kitbashId` is `missing_b`
- **THEN** constructing the session SHALL throw one error that names both stage ids, both prop ids, and both `missing_a` and `missing_b`

#### Scenario: An invalid library rejects the launch

- **WHEN** a launch's shape library has an entry whose box part has depth `-1`
- **THEN** constructing the session SHALL throw an error naming that library key

#### Scenario: A rejected launch leaves the world unchanged

- **WHEN** constructing a session fails because of the shape library or an unknown shape
- **THEN** the coordinator's `WorldState` SHALL equal its state before construction was attempted

#### Scenario: The proving-slice launch passes

- **WHEN** the proving-slice pack, its stage directory and its shape library are used to construct a session
- **THEN** construction SHALL succeed and the yard door SHALL resolve to a single-part entry whose box part is `1.2 × 2.2 × 0.14` m
