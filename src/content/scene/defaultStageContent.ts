/**
 * Starter 3-Layer Encoded Visual Blueprints for Era 1: Highglass Hold
 * (`src/content/scene/defaultStageContent.ts`).
 *
 * Presentation-only scene, lighting, camera volume, and character posture/wardrobe blueprints.
 * Imports types and Zod validators via `src/interfaces/three/StageKitbashBuilders.js`.
 */
import {
  type CharacterVisualBlueprint,
  CharacterVisualBlueprintSchema,
  type EpochVisualTheme,
  EpochVisualThemeSchema,
  formatFloorSemanticId,
  formatLightSemanticId,
  formatPropSemanticId,
  formatWallSegmentSemanticId,
  type StageSceneBlueprint,
  StageSceneBlueprintSchema,
} from '../../interfaces/three/StageKitbashBuilders.js';

/** Yaw and pitch that place the camera on its offset; only the offset's length sets the distance. */
export function cameraAnglesFor(offset: readonly [number, number, number]): {
  readonly offset: readonly [number, number, number];
  readonly yawDegrees: number;
  readonly pitchDegrees: number;
} {
  return {
    offset,
    yawDegrees: (Math.atan2(offset[0], offset[2]) * 180) / Math.PI,
    pitchDegrees: (-Math.atan2(offset[1], Math.hypot(offset[0], offset[2])) * 180) / Math.PI,
  };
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

export const DEFAULT_HIGHGLASS_VISUAL_THEME: EpochVisualTheme = deepFreeze(
  EpochVisualThemeSchema.parse({
    id: 'theme_highglass_era1',
    epochId: 'epoch_1_highglass',
    name: 'Highglass Hold — Stage-Paint Chiaroscuro',
    stoneColorHex: '#4a525d',
    mudColorHex: '#3b3228',
    ironColorHex: '#2c3137',
    woodColorHex: '#523d2b',
    shadowTintHex: '#1a1f28',
    torchWarmHex: '#c4a574',
    ambientIntensity: 0.35,
    keyLightDirection: [-0.5, -1.0, -0.4],
    keyLightIntensity: 1.15,
    desaturationFactor: 0.3,
    grimeIntensity: 0.35,
    fogDensity: 0.025,
    fogColorHex: '#1a1f28',
  }),
);

export const DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT: StageSceneBlueprint = deepFreeze(
  StageSceneBlueprintSchema.parse({
    stageId: 'stage_charnel_stairs',
    spaceId: 'charnel_stairs',
    themeId: DEFAULT_HIGHGLASS_VISUAL_THEME.id,
    footprint: {
      widthMeters: 16,
      depthMeters: 14,
      heightMeters: 5.5,
    },
    floorSemanticId: formatFloorSemanticId('charnel_stairs'),
    wallSegments: [
      {
        segmentId: 'seg_01',
        compass: 'north',
        zone: 'wall',
        semanticId: formatWallSegmentSemanticId('charnel_stairs', 'north', 'seg_01'),
        widthMeters: 8,
        heightMeters: 5.5,
        thicknessMeters: 0.45,
        surfaceMaterial: 'stone',
        motifs: [
          {
            id: 'buttress_rib',
            count: 2,
            recessDepth: 0.25,
            scale: 1.0,
            offsetX: 0,
            offsetY: 1.6,
            spacingMeters: 3.5,
            columns: 2,
          },
        ],
      },
      {
        segmentId: 'seg_02',
        compass: 'north',
        zone: 'wall',
        semanticId: formatWallSegmentSemanticId('charnel_stairs', 'north', 'seg_02'),
        widthMeters: 8,
        heightMeters: 5.5,
        thicknessMeters: 0.45,
        surfaceMaterial: 'stone',
        motifs: [
          {
            id: 'ossuary_skull_niche',
            count: 24,
            recessDepth: 0.25,
            scale: 1.0,
            offsetX: 0,
            offsetY: 1.5,
            spacingMeters: 0.38,
            columns: 6,
          },
          {
            id: 'torch_sconce',
            count: 2,
            recessDepth: 0.15,
            scale: 1.0,
            offsetX: 0,
            offsetY: 2.4,
            spacingMeters: 4.0,
            columns: 2,
          },
        ],
      },
      {
        segmentId: 'arch_01',
        compass: 'east',
        zone: 'alcove',
        semanticId: formatWallSegmentSemanticId('charnel_stairs', 'east', 'arch_01', 'alcove'),
        widthMeters: 5,
        heightMeters: 5.0,
        thicknessMeters: 0.5,
        recessMeters: 0.85,
        surfaceMaterial: 'stone',
        motifs: [
          {
            id: 'fulgurite_lens_sconce',
            count: 1,
            recessDepth: 0.2,
            scale: 1.1,
            offsetX: 0,
            offsetY: 2.2,
            spacingMeters: 0.5,
            columns: 1,
          },
        ],
      },
      {
        segmentId: 'seg_01',
        compass: 'west',
        zone: 'wall',
        semanticId: formatWallSegmentSemanticId('charnel_stairs', 'west', 'seg_01'),
        widthMeters: 14,
        heightMeters: 5.5,
        thicknessMeters: 0.45,
        surfaceMaterial: 'stone',
        motifs: [
          {
            id: 'lancet_window',
            count: 3,
            recessDepth: 0.3,
            scale: 1.0,
            offsetX: 0,
            offsetY: 2.6,
            spacingMeters: 3.6,
            columns: 3,
          },
        ],
      },
    ],
    props: [
      {
        propId: 'charnel_oak_door',
        semanticId: formatPropSemanticId('charnel_stairs', 'charnel_oak_door'),
        kitbashId: 'oak_portal_door',
        position: [0, 0, -6.8],
        yawRadians: 0,
        scale: [1, 1, 1],
        surfaceMaterial: 'wood',
        isPortal: true,
      },
    ],
    lights: [
      {
        id: 'torch_north_01',
        semanticId: formatLightSemanticId('charnel_stairs', 'torch_north_01'),
        position: [0, 3.2, -5.8],
        colorHex: '#c4a574',
        intensity: 2.4,
        falloffDistance: 14,
        hasGodRayCone: true,
      },
    ],
    cameraVolumes: [
      {
        id: 'vol_charnel_main',
        spaceId: 'charnel_stairs',
        priority: 0,
        boundsMin: [-8, 0, -7],
        boundsMax: [8, 6, 7],
        ...cameraAnglesFor([0, 8.5, 10.5]),
        fovDegrees: 42,
        springStiffness: 12,
      },
      {
        id: 'vol_charnel_alcove',
        spaceId: 'charnel_stairs',
        priority: 10,
        boundsMin: [4, 0, -3],
        boundsMax: [8, 5, 3],
        ...cameraAnglesFor([-2, 4.8, 5.8]),
        fovDegrees: 35,
        springStiffness: 14,
      },
    ],
  }),
);

export const DEFAULT_HIGHGLASS_CHARACTER_VISUALS: ReadonlyArray<CharacterVisualBlueprint> =
  deepFreeze([
    CharacterVisualBlueprintSchema.parse({
      characterId: 'ellin_quell',
      lineageId: 'lineage_deme_operative',
      heightScale: 1.0,
      shoulderWidth: 0.54,
      spinePitchRadians: 0.05,
      gaitStyle: 'measured',
      headgear: 'none',
      cloak: 'waxed_mantle',
      heldPropLeft: 'none',
      heldPropRight: 'ledger_book',
      primaryColorHex: '#2f3640',
      accentColorHex: '#8c7853',
      mudLevel: 0.2,
      sootLevel: 0.15,
      droneDisguise: 'bronze_reliquary_lamp',
    }),
    CharacterVisualBlueprintSchema.parse({
      characterId: 'sorrel',
      lineageId: 'lineage_sorrel',
      heightScale: 0.96,
      shoulderWidth: 0.48,
      spinePitchRadians: 0.22,
      gaitStyle: 'stooped',
      headgear: 'synod_cowl',
      cloak: 'waxed_mantle',
      heldPropLeft: 'taper_holder',
      heldPropRight: 'ledger_book',
      primaryColorHex: '#3a404a',
      accentColorHex: '#7a684b',
      mudLevel: 0.3,
      sootLevel: 0.2,
    }),
    CharacterVisualBlueprintSchema.parse({
      characterId: 'vane',
      lineageId: 'lineage_vane',
      heightScale: 1.04,
      shoulderWidth: 0.56,
      spinePitchRadians: 0.0,
      gaitStyle: 'upright',
      headgear: 'court_circlet',
      cloak: 'court_robe',
      heldPropLeft: 'none',
      heldPropRight: 'ledger_book',
      primaryColorHex: '#352f3d',
      accentColorHex: '#9e8456',
      mudLevel: 0.08,
      sootLevel: 0.05,
    }),
    CharacterVisualBlueprintSchema.parse({
      characterId: 'orin',
      lineageId: 'lineage_orin',
      heightScale: 1.08,
      shoulderWidth: 0.66,
      spinePitchRadians: 0.02,
      gaitStyle: 'upright',
      headgear: 'kettle_helm',
      cloak: 'waxed_mantle',
      heldPropLeft: 'gate_halberd',
      heldPropRight: 'none',
      primaryColorHex: '#383d42',
      accentColorHex: '#635647',
      mudLevel: 0.45,
      sootLevel: 0.2,
    }),
    CharacterVisualBlueprintSchema.parse({
      characterId: 'mara',
      lineageId: 'lineage_mara',
      heightScale: 1.01,
      shoulderWidth: 0.62,
      spinePitchRadians: 0.1,
      gaitStyle: 'brisk',
      headgear: 'guild_cap',
      cloak: 'leather_apron',
      heldPropLeft: 'forge_tongs',
      heldPropRight: 'none',
      primaryColorHex: '#3d3028',
      accentColorHex: '#596068',
      mudLevel: 0.25,
      sootLevel: 0.55,
    }),
    CharacterVisualBlueprintSchema.parse({
      characterId: 'pell',
      lineageId: 'lineage_pell',
      heightScale: 1.03,
      shoulderWidth: 0.54,
      spinePitchRadians: -0.05,
      gaitStyle: 'brisk',
      headgear: 'synod_cowl',
      cloak: 'court_robe',
      heldPropLeft: 'taper_holder',
      heldPropRight: 'none',
      primaryColorHex: '#4b3b42',
      accentColorHex: '#c4a574',
      mudLevel: 0.12,
      sootLevel: 0.08,
    }),
  ]);
