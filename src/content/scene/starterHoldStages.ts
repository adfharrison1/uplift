/**
 * Stage blueprints for the Epoch 1 starter hold (`src/content/scene/starterHoldStages.ts`).
 *
 * One stage per pack space. Prop positions are world coordinates, the same
 * frame as the pack waypoints. The floor and camera volume stay centered on
 * the stage. Connected rooms draw each portal on both sides. The yard's north
 * wall is split around its perimeter exit; the door leaf pivots at one edge
 * and swings away from its threshold. Every prop names its shape in
 * `STARTER_HOLD_SHAPES`.
 */
import {
  formatFloorSemanticId,
  formatPropSemanticId,
  formatWallSegmentSemanticId,
  type ShapeLibrary,
  ShapeLibrarySchema,
  type StageSceneBlueprint,
  StageSceneBlueprintSchema,
} from '../../interfaces/three/StageKitbashBuilders.js';
import { cameraAnglesFor, DEFAULT_HIGHGLASS_VISUAL_THEME } from './defaultStageContent.js';

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
  }
  return value;
}

/**
 * Shape library for the starter hold. Each entry is a surface plus prop-local parts;
 * the proving shapes are single boxes with their base on the floor.
 */
export const STARTER_HOLD_SHAPES: ShapeLibrary = deepFreeze(
  ShapeLibrarySchema.parse({
    oak_portal_door: {
      surface: 'wood',
      // The leaf extends from its hinge at the group origin, so the hinge sits at one leaf edge.
      parts: [{ primitive: 'box', width: 1.2, height: 2.2, depth: 0.14, offset: [0.6, 1.1, 0] }],
    },
    crate_prop: {
      surface: 'wood',
      parts: [{ primitive: 'box', width: 0.9, height: 0.9, depth: 0.9, offset: [0, 0.45, 0] }],
    },
    barrel_prop: {
      surface: 'wood',
      parts: [
        {
          primitive: 'cylinder',
          radiusTop: 0.35,
          radiusBottom: 0.35,
          height: 1,
          offset: [0, 0.5, 0],
        },
      ],
    },
    boulder_prop: {
      surface: 'stone',
      parts: [{ primitive: 'icosahedron', radius: 0.5, offset: [0, 0.5, 0] }],
    },
    crate_stack: {
      surface: 'wood',
      parts: [
        { primitive: 'box', width: 0.9, height: 0.9, depth: 0.9, offset: [0, 0.45, 0] },
        { primitive: 'box', width: 0.6, height: 0.6, depth: 0.6, offset: [0.7, 0.3, 0.3] },
      ],
    },
    doorway_jamb: {
      surface: 'stone',
      parts: [
        { primitive: 'box', width: 0.24, height: 2.5, depth: 0.24, offset: [0, 1.25, 0] },
        { primitive: 'box', width: 0.42, height: 0.22, depth: 0.42, offset: [0, 0.11, 0] },
        { primitive: 'box', width: 0.42, height: 0.18, depth: 0.42, offset: [0, 2.56, 0] },
      ],
    },
  }),
);

function stageFor(
  stageId: string,
  spaceId: string,
  surfaceMaterial: 'mud' | 'stone',
  props: ReadonlyArray<{
    readonly propId: string;
    readonly kitbashId: string;
    readonly position: readonly [number, number, number];
    readonly yawRadians?: number;
    readonly isPortal: boolean;
  }>,
  northWallOpening?: { readonly centerX: number; readonly widthMeters: number },
): StageSceneBlueprint {
  const widthMeters = 12;
  const depthMeters = 10;
  const halfWidth = widthMeters / 2;
  const halfDepth = depthMeters / 2;
  const wallSegments =
    northWallOpening === undefined
      ? [{ segmentId: 'seg_01', widthMeters, offsetAlongWallMeters: 0 }]
      : (() => {
          const leftEdge = northWallOpening.centerX - northWallOpening.widthMeters / 2;
          const rightEdge = northWallOpening.centerX + northWallOpening.widthMeters / 2;
          const leftWidth = leftEdge + halfWidth;
          const rightWidth = halfWidth - rightEdge;
          if (!(leftWidth > 0 && rightWidth > 0)) {
            throw new Error(`North wall opening on '${spaceId}' must leave two wall spans`);
          }
          return [
            {
              segmentId: 'seg_01',
              widthMeters: leftWidth,
              offsetAlongWallMeters: (-halfWidth + leftEdge) / 2,
            },
            {
              segmentId: 'seg_02',
              widthMeters: rightWidth,
              offsetAlongWallMeters: (rightEdge + halfWidth) / 2,
            },
          ];
        })();
  return deepFreeze(
    StageSceneBlueprintSchema.parse({
      stageId,
      spaceId,
      themeId: DEFAULT_HIGHGLASS_VISUAL_THEME.id,
      footprint: {
        widthMeters,
        depthMeters,
        heightMeters: 4.5,
      },
      floorSemanticId: formatFloorSemanticId(spaceId),
      wallSegments: wallSegments.map((segment) => ({
        ...segment,
        compass: 'north',
        semanticId: formatWallSegmentSemanticId(spaceId, 'north', segment.segmentId),
        heightMeters: 4.5,
        surfaceMaterial,
      })),
      props: props.map((prop) => ({
        propId: prop.propId,
        semanticId: formatPropSemanticId(spaceId, prop.propId),
        kitbashId: prop.kitbashId,
        position: prop.position,
        ...(prop.yawRadians !== undefined ? { yawRadians: prop.yawRadians } : {}),
        isPortal: prop.isPortal,
      })),
      cameraVolumes: [
        {
          id: 'vol_main',
          spaceId,
          boundsMin: [-halfWidth, 0, -halfDepth],
          boundsMax: [halfWidth, 4.5, halfDepth],
          ...cameraAnglesFor([0, 6, 8]),
        },
      ],
    }),
  );
}

export const STARTER_HOLD_YARD_STAGE: StageSceneBlueprint = stageFor(
  'stage_glass_yard',
  'space_glass_yard',
  'mud',
  [
    {
      propId: 'prop_chambers_door',
      kitbashId: 'oak_portal_door',
      // Crossed into the picture (`W`); the leaf sits 0.6 m beyond the threshold in the wall opening.
      position: [3.4, 0, -6.4],
      yawRadians: 0,
      isPortal: true,
    },
    {
      propId: 'prop_yard_crate',
      kitbashId: 'crate_prop',
      position: [-2, 0, -2],
      isPortal: false,
    },
    {
      propId: 'prop_yard_barrel',
      kitbashId: 'barrel_prop',
      position: [6, 0, 3],
      isPortal: false,
    },
    {
      propId: 'prop_record_hall_postern',
      kitbashId: 'oak_portal_door',
      position: [2.6, 0, 3.6],
      yawRadians: Math.PI,
      isPortal: true,
    },
    {
      propId: 'prop_yard_chambers_jamb_left',
      kitbashId: 'doorway_jamb',
      position: [3.3, 0, -6.4],
      isPortal: false,
    },
    {
      propId: 'prop_yard_chambers_jamb_right',
      kitbashId: 'doorway_jamb',
      position: [4.7, 0, -6.4],
      isPortal: false,
    },
    {
      propId: 'prop_yard_postern_jamb_left',
      kitbashId: 'doorway_jamb',
      position: [1.3, 0, 3.6],
      yawRadians: Math.PI,
      isPortal: false,
    },
    {
      propId: 'prop_yard_postern_jamb_right',
      kitbashId: 'doorway_jamb',
      position: [2.7, 0, 3.6],
      yawRadians: Math.PI,
      isPortal: false,
    },
  ],
  { centerX: 2, widthMeters: 1.6 },
);

export const STARTER_HOLD_CHAMBERS_STAGE: StageSceneBlueprint = stageFor(
  'stage_player_chambers',
  'space_player_chambers',
  'stone',
  [
    {
      propId: 'prop_chambers_door',
      kitbashId: 'oak_portal_door',
      // Crossed toward the camera (`S`); the closed leaf spans X 5.4–6.6, 0.6 m beyond the threshold.
      position: [6.6, 0, 1.6],
      yawRadians: Math.PI,
      isPortal: true,
    },
    {
      propId: 'prop_record_hall_door',
      kitbashId: 'oak_portal_door',
      position: [6.4, 0, -2.6],
      yawRadians: 0,
      isPortal: true,
    },
    {
      propId: 'prop_chambers_stack',
      kitbashId: 'crate_stack',
      position: [11, 0, 2],
      isPortal: false,
    },
    {
      propId: 'prop_chambers_barrel',
      kitbashId: 'barrel_prop',
      position: [3, 0, -3],
      isPortal: false,
    },
    {
      propId: 'prop_chambers_yard_jamb_left',
      kitbashId: 'doorway_jamb',
      position: [5.3, 0, 1.6],
      yawRadians: Math.PI,
      isPortal: false,
    },
    {
      propId: 'prop_chambers_yard_jamb_right',
      kitbashId: 'doorway_jamb',
      position: [6.7, 0, 1.6],
      yawRadians: Math.PI,
      isPortal: false,
    },
    {
      propId: 'prop_chambers_hall_jamb_left',
      kitbashId: 'doorway_jamb',
      position: [6.3, 0, -2.6],
      isPortal: false,
    },
    {
      propId: 'prop_chambers_hall_jamb_right',
      kitbashId: 'doorway_jamb',
      position: [7.7, 0, -2.6],
      isPortal: false,
    },
  ],
);

export const STARTER_HOLD_RECORD_HALL_STAGE: StageSceneBlueprint = stageFor(
  'stage_record_hall',
  'space_record_hall',
  'stone',
  [
    {
      propId: 'prop_record_hall_door',
      kitbashId: 'oak_portal_door',
      position: [20.6, 0, 2.6],
      yawRadians: Math.PI,
      isPortal: true,
    },
    {
      propId: 'prop_record_hall_postern',
      kitbashId: 'oak_portal_door',
      position: [19.4, 0, -2.6],
      yawRadians: 0,
      isPortal: true,
    },
    {
      propId: 'prop_record_hall_boulder',
      kitbashId: 'boulder_prop',
      position: [24, 0, -3],
      isPortal: false,
    },
    {
      propId: 'prop_record_hall_crate',
      kitbashId: 'crate_prop',
      position: [17, 0, 0],
      isPortal: false,
    },
    {
      propId: 'prop_hall_chambers_jamb_left',
      kitbashId: 'doorway_jamb',
      position: [19.3, 0, 2.6],
      yawRadians: Math.PI,
      isPortal: false,
    },
    {
      propId: 'prop_hall_chambers_jamb_right',
      kitbashId: 'doorway_jamb',
      position: [20.7, 0, 2.6],
      yawRadians: Math.PI,
      isPortal: false,
    },
    {
      propId: 'prop_hall_yard_jamb_left',
      kitbashId: 'doorway_jamb',
      position: [19.3, 0, -2.6],
      isPortal: false,
    },
    {
      propId: 'prop_hall_yard_jamb_right',
      kitbashId: 'doorway_jamb',
      position: [20.7, 0, -2.6],
      isPortal: false,
    },
  ],
);

export const STARTER_HOLD_STAGE_DIRECTORY: Readonly<Record<string, StageSceneBlueprint>> =
  deepFreeze({
    [STARTER_HOLD_YARD_STAGE.spaceId]: STARTER_HOLD_YARD_STAGE,
    [STARTER_HOLD_CHAMBERS_STAGE.spaceId]: STARTER_HOLD_CHAMBERS_STAGE,
    [STARTER_HOLD_RECORD_HALL_STAGE.spaceId]: STARTER_HOLD_RECORD_HALL_STAGE,
  });
