/**
 * Epoch 1 starter hold pack (`src/content/worlds/starterHoldPack.ts`).
 *
 * A yard, chambers and record hall joined by three portals, plus a yard walker,
 * player operative and idle hall clerk. Seed exemplar only. The domain never
 * names these ids.
 */
import type { EpochModulePackInput } from '../../domain/index.js';

function staticProp(id: string, name: string, spaceId: string, waypointId: string) {
  return { id, name, spaceId, waypointId, tier: 'static' as const, initialState: {} };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
  }
  return value;
}

export const STARTER_HOLD_PACK: EpochModulePackInput = deepFreeze({
  epochId: 'epoch_1_highglass',
  packId: 'starter_hold',
  packVersion: 1,
  imports: [],
  spaces: [
    {
      id: 'space_glass_yard',
      name: 'Glass Yard',
      kind: 'outdoor_area',
      earshotRadiusMeters: 14,
      surfaceMaterial: 'mud',
      acousticClass: 'open_court',
      ambientMaskLoudness: 0.25,
      connectedSpaceIds: ['space_player_chambers', 'space_record_hall'],
      waypoints: [
        { id: 'wp_glass_yard_gate', position: [0, 0, 0] },
        { id: 'wp_glass_yard_threshold', position: [4, 0, -5.8] },
        { id: 'wp_glass_yard_postern', position: [2, 0, 3] },
      ],
    },
    {
      id: 'space_player_chambers',
      name: 'Player Chambers',
      kind: 'indoor_room',
      earshotRadiusMeters: 6,
      surfaceMaterial: 'stone',
      acousticClass: 'tight_interior',
      ambientMaskLoudness: 0.1,
      connectedSpaceIds: ['space_glass_yard', 'space_record_hall'],
      waypoints: [
        { id: 'wp_player_chambers_threshold', position: [6, 0, 1] },
        { id: 'wp_player_chambers_hearth', position: [8, 0, 1] },
        { id: 'wp_player_chambers_archway', position: [7, 0, -2] },
      ],
    },
    {
      id: 'space_record_hall',
      name: 'Record Hall',
      kind: 'indoor_room',
      earshotRadiusMeters: 6,
      surfaceMaterial: 'stone',
      acousticClass: 'tight_interior',
      ambientMaskLoudness: 0.1,
      connectedSpaceIds: ['space_player_chambers', 'space_glass_yard'],
      waypoints: [
        { id: 'wp_record_hall_entry', position: [20, 0, 2] },
        { id: 'wp_record_hall_desk', position: [22, 0, 0] },
        { id: 'wp_record_hall_postern', position: [20, 0, -2] },
      ],
    },
  ],
  props: [
    {
      id: 'prop_chambers_door',
      name: 'Chambers Door',
      spaceId: 'space_glass_yard',
      waypointId: 'wp_glass_yard_threshold',
      tier: 'interactive',
      initialState: {},
      portalState: 'open',
      portalTargetSpaceId: 'space_player_chambers',
      portalTargetWaypointId: 'wp_player_chambers_threshold',
    },
    {
      id: 'prop_record_hall_door',
      name: 'Record Hall Door',
      spaceId: 'space_player_chambers',
      waypointId: 'wp_player_chambers_archway',
      tier: 'interactive',
      initialState: {},
      portalState: 'ajar',
      portalTargetSpaceId: 'space_record_hall',
      portalTargetWaypointId: 'wp_record_hall_entry',
    },
    {
      id: 'prop_record_hall_postern',
      name: 'Record Hall Postern',
      spaceId: 'space_glass_yard',
      waypointId: 'wp_glass_yard_postern',
      tier: 'interactive',
      initialState: {},
      portalState: 'closed',
      portalTargetSpaceId: 'space_record_hall',
      portalTargetWaypointId: 'wp_record_hall_postern',
    },
    {
      id: 'prop_yard_crate',
      name: 'Yard Crate',
      spaceId: 'space_glass_yard',
      waypointId: 'wp_glass_yard_gate',
      tier: 'static',
      initialState: {},
    },
    {
      id: 'prop_yard_barrel',
      name: 'Yard Barrel',
      spaceId: 'space_glass_yard',
      waypointId: 'wp_glass_yard_postern',
      tier: 'static',
      initialState: {},
    },
    {
      id: 'prop_chambers_stack',
      name: 'Chambers Crate Stack',
      spaceId: 'space_player_chambers',
      waypointId: 'wp_player_chambers_hearth',
      tier: 'static',
      initialState: {},
    },
    {
      id: 'prop_chambers_barrel',
      name: 'Chambers Barrel',
      spaceId: 'space_player_chambers',
      waypointId: 'wp_player_chambers_archway',
      tier: 'static',
      initialState: {},
    },
    {
      id: 'prop_record_hall_boulder',
      name: 'Record Hall Boulder',
      spaceId: 'space_record_hall',
      waypointId: 'wp_record_hall_desk',
      tier: 'static',
      initialState: {},
    },
    {
      id: 'prop_record_hall_crate',
      name: 'Record Hall Crate',
      spaceId: 'space_record_hall',
      waypointId: 'wp_record_hall_entry',
      tier: 'static',
      initialState: {},
    },
    staticProp(
      'prop_yard_chambers_jamb_left',
      'Yard Chambers Door Jamb',
      'space_glass_yard',
      'wp_glass_yard_threshold',
    ),
    staticProp(
      'prop_yard_chambers_jamb_right',
      'Yard Chambers Door Jamb',
      'space_glass_yard',
      'wp_glass_yard_threshold',
    ),
    staticProp(
      'prop_yard_postern_jamb_left',
      'Yard Postern Jamb',
      'space_glass_yard',
      'wp_glass_yard_postern',
    ),
    staticProp(
      'prop_yard_postern_jamb_right',
      'Yard Postern Jamb',
      'space_glass_yard',
      'wp_glass_yard_postern',
    ),
    staticProp(
      'prop_chambers_yard_jamb_left',
      'Chambers Yard Door Jamb',
      'space_player_chambers',
      'wp_player_chambers_threshold',
    ),
    staticProp(
      'prop_chambers_yard_jamb_right',
      'Chambers Yard Door Jamb',
      'space_player_chambers',
      'wp_player_chambers_threshold',
    ),
    staticProp(
      'prop_chambers_hall_jamb_left',
      'Chambers Hall Door Jamb',
      'space_player_chambers',
      'wp_player_chambers_archway',
    ),
    staticProp(
      'prop_chambers_hall_jamb_right',
      'Chambers Hall Door Jamb',
      'space_player_chambers',
      'wp_player_chambers_archway',
    ),
    staticProp(
      'prop_hall_chambers_jamb_left',
      'Hall Chambers Door Jamb',
      'space_record_hall',
      'wp_record_hall_entry',
    ),
    staticProp(
      'prop_hall_chambers_jamb_right',
      'Hall Chambers Door Jamb',
      'space_record_hall',
      'wp_record_hall_entry',
    ),
    staticProp(
      'prop_hall_yard_jamb_left',
      'Hall Yard Door Jamb',
      'space_record_hall',
      'wp_record_hall_postern',
    ),
    staticProp(
      'prop_hall_yard_jamb_right',
      'Hall Yard Door Jamb',
      'space_record_hall',
      'wp_record_hall_postern',
    ),
  ],
  characters: [
    {
      id: 'char_yard_walker',
      name: 'Yard Walker',
      lineageId: 'lineage_yard_walker',
      tier: 'role_routine',
      startingSpaceId: 'space_glass_yard',
      startingWaypointId: 'wp_glass_yard_gate',
      walkSpeedMetersPerSec: 1.4,
      yawSpeedRadiansPerSec: 6,
      listenerThreshold: 0.22,
      drives: { duty: 0.6 },
      emergencyVice: 'duty',
      inertiaPillars: [],
    },
    {
      id: 'char_player_operative',
      name: 'Player Operative',
      lineageId: 'lineage_player_operative',
      tier: 'utility_schemer',
      startingSpaceId: 'space_player_chambers',
      startingWaypointId: 'wp_player_chambers_hearth',
      walkSpeedMetersPerSec: 1.4,
      yawSpeedRadiansPerSec: 12,
      listenerThreshold: 0.18,
      drives: { curiosity: 0.7 },
      emergencyVice: 'curiosity',
      inertiaPillars: [],
      // The player walks this body directly with the keyboard steer.
      locomotionMode: 'direct',
    },
    {
      id: 'char_record_clerk',
      name: 'Record Clerk',
      lineageId: 'lineage_record_clerk',
      tier: 'role_routine',
      startingSpaceId: 'space_record_hall',
      startingWaypointId: 'wp_record_hall_desk',
      walkSpeedMetersPerSec: 1.4,
      yawSpeedRadiansPerSec: 6,
      listenerThreshold: 0.22,
      drives: { duty: 0.7 },
      emergencyVice: 'duty',
      inertiaPillars: [],
    },
  ],
});
