/**
 * Stage-Paint Chiaroscuro Toon Material Ramp, Parametric Architectural Motif Builders,
 * and Character Posture/Wardrobe Kitbashers (`src/interfaces/three/StageKitbashBuilders.ts`).
 *
 * Implements Layer 3 of the Encoded Visual Authoring Framework using Three.js,
 * stamping every generated `THREE.Object3D` and `THREE.Mesh` with its deterministic
 * `userData.semanticId`.
 */
import * as THREE from 'three';
import {
  type CharacterVisualBlueprint,
  type EpochVisualTheme,
  formatCharacterPartSemanticId,
  formatCharacterRootSemanticId,
  formatWallMotifSemanticId,
  type ResolvedShapePart,
  SHAPE_ICOSAHEDRON_DETAIL,
  SHAPE_RADIAL_SEGMENTS,
  type StagePropVisualBlueprint,
  type WallMotifInstance,
} from '../../application/index.js';
import type { StageResourceLease } from './StageResourceCache.js';

export type {
  CameraVolumeBlueprint,
  CharacterVisualBlueprint,
  EpochVisualTheme,
  ShapeEntry,
  ShapeLibrary,
  ShapePart,
  StageLightBlueprint,
  StagePropVisualBlueprint,
  StageSceneBlueprint,
  WallMotifInstance,
  WallSegmentBlueprint,
} from '../../application/index.js';
export {
  CharacterVisualBlueprintSchema,
  EpochVisualThemeSchema,
  formatCharacterPartSemanticId,
  formatCharacterRootSemanticId,
  formatFloorSemanticId,
  formatLightSemanticId,
  formatPropSemanticId,
  formatWallMotifSemanticId,
  formatWallSegmentSemanticId,
  ShapeEntrySchema,
  ShapeLibrarySchema,
  ShapePartSchema,
  StageSceneBlueprintSchema,
} from '../../application/index.js';

let sharedChiaroscuroGradientTexture: THREE.DataTexture | null = null;

/**
 * Returns the shared singleton 3-band stepped chiaroscuro gradient `THREE.DataTexture`
 * (`THREE.NearestFilter`) used by all `THREE.MeshToonMaterial` instances across stages.
 */
export function getSharedChiaroscuroGradientMap(): THREE.DataTexture {
  if (sharedChiaroscuroGradientTexture !== null) {
    return sharedChiaroscuroGradientTexture;
  }
  const data = new Uint8Array([45, 45, 52, 255, 135, 135, 140, 255, 235, 232, 224, 255]);
  const texture = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  sharedChiaroscuroGradientTexture = texture;
  return texture;
}

export function disposeSharedChiaroscuroGradientMap(): void {
  if (sharedChiaroscuroGradientTexture !== null) {
    sharedChiaroscuroGradientTexture.dispose();
    sharedChiaroscuroGradientTexture = null;
  }
}

/**
 * Applies stage-paint chiaroscuro desaturation and grime darkening toward `theme.shadowTintHex`.
 */
export function computeChiaroscuroColor(
  baseHex: string,
  theme: EpochVisualTheme,
  desaturationOverride?: number,
  extraGrime = 0,
): THREE.Color {
  const color = new THREE.Color(baseHex);
  const shadow = new THREE.Color(theme.shadowTintHex);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);

  const desat = Math.min(1, Math.max(0, desaturationOverride ?? theme.desaturationFactor));
  color.setHSL(hsl.h, hsl.s * (1 - desat), hsl.l);

  const grimeFactor = Math.min(0.85, Math.max(0, theme.grimeIntensity * 0.35 + extraGrime * 0.4));
  color.lerp(shadow, grimeFactor);
  return color;
}

export function createChiaroscuroToonMaterial(options: {
  readonly baseHex: string;
  readonly theme: EpochVisualTheme;
  readonly desaturationOverride?: number | undefined;
  readonly extraGrime?: number | undefined;
  readonly emissiveHex?: string | undefined;
  readonly emissiveIntensity?: number | undefined;
}): THREE.MeshToonMaterial {
  const color = computeChiaroscuroColor(
    options.baseHex,
    options.theme,
    options.desaturationOverride,
    options.extraGrime ?? 0,
  );
  const material = new THREE.MeshToonMaterial({
    color,
    gradientMap: getSharedChiaroscuroGradientMap(),
  });
  material.userData['baseHex'] = options.baseHex;
  material.userData['extraGrime'] = options.extraGrime ?? 0;

  if (options.emissiveHex !== undefined) {
    material.emissive = new THREE.Color(options.emissiveHex);
    material.emissiveIntensity = options.emissiveIntensity ?? 0.35;
    material.userData['baseEmissiveHex'] = options.emissiveHex;
    material.userData['baseEmissiveIntensity'] = options.emissiveIntensity ?? 0.35;
  } else {
    material.userData['baseEmissiveHex'] = '#000000';
    material.userData['baseEmissiveIntensity'] = 0;
  }
  return material;
}

export type ChiaroscuroToonMaterialOptions = Parameters<typeof createChiaroscuroToonMaterial>[0];

/**
 * Acquires the toon material for `options` through `lease`, keyed by theme id and appearance.
 * Theme ids are unique per registered theme, so the id stands for the theme's colours.
 */
export function leaseToonMaterial(
  lease: StageResourceLease,
  options: ChiaroscuroToonMaterialOptions,
): THREE.MeshToonMaterial {
  const key = [
    'toon',
    options.theme.id,
    options.baseHex,
    String(options.extraGrime ?? 0),
    options.desaturationOverride === undefined ? '' : String(options.desaturationOverride),
    options.emissiveHex ?? '',
    options.emissiveHex === undefined ? '' : String(options.emissiveIntensity ?? 0.35),
  ].join('|');
  return lease.material(key, () => createChiaroscuroToonMaterial(options));
}

function geometryKey(primitive: string, dimensions: ReadonlyArray<number>): string {
  return [primitive, ...dimensions.map(String)].join('|');
}

export function leaseBoxGeometry(
  lease: StageResourceLease,
  width: number,
  height: number,
  depth: number,
): THREE.BufferGeometry {
  return lease.geometry(
    geometryKey('box', [width, height, depth]),
    () => new THREE.BoxGeometry(width, height, depth),
  );
}

function leaseCylinderGeometry(
  lease: StageResourceLease,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
): THREE.BufferGeometry {
  return lease.geometry(
    geometryKey('cylinder', [radiusTop, radiusBottom, height, radialSegments]),
    () => new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
  );
}

function leaseConeGeometry(
  lease: StageResourceLease,
  radius: number,
  height: number,
  radialSegments: number,
): THREE.BufferGeometry {
  return lease.geometry(
    geometryKey('cone', [radius, height, radialSegments]),
    () => new THREE.ConeGeometry(radius, height, radialSegments),
  );
}

function leaseIcosahedronGeometry(
  lease: StageResourceLease,
  radius: number,
  detail: number,
): THREE.BufferGeometry {
  return lease.geometry(
    geometryKey('icosahedron', [radius, detail]),
    () => new THREE.IcosahedronGeometry(radius, detail),
  );
}

function leaseOctahedronGeometry(
  lease: StageResourceLease,
  radius: number,
  detail: number,
): THREE.BufferGeometry {
  return lease.geometry(
    geometryKey('octahedron', [radius, detail]),
    () => new THREE.OctahedronGeometry(radius, detail),
  );
}

export function resolveSurfaceMaterialHex(
  surfaceMaterial: 'stone' | 'mud' | 'wood' | 'metal' | 'earth',
  theme: EpochVisualTheme,
): string {
  switch (surfaceMaterial) {
    case 'stone':
      return theme.stoneColorHex;
    case 'mud':
    case 'earth':
      return theme.mudColorHex;
    case 'wood':
      return theme.woodColorHex;
    case 'metal':
      return theme.ironColorHex;
  }
}

function buildSingleMotifUnitGeometry(
  lease: StageResourceLease,
  motifId: string,
  recessDepth: number,
  scale: number,
): THREE.BufferGeometry {
  const s = Math.max(0.1, scale);
  const depth = Math.max(0.05, recessDepth);

  switch (motifId) {
    case 'ossuary_skull_niche':
      return leaseIcosahedronGeometry(lease, 0.14 * s, 0);
    case 'lancet_window':
      return leaseBoxGeometry(lease, 0.55 * s, 1.6 * s, depth);
    case 'buttress_rib':
      return leaseBoxGeometry(lease, 0.32 * s, 3.2 * s, depth * 1.5);
    case 'fulgurite_lens_sconce':
      return leaseOctahedronGeometry(lease, 0.22 * s, 0);
    case 'guild_anvil_rack':
      return leaseCylinderGeometry(lease, 0.18 * s, 0.26 * s, 0.45 * s, 6);
    case 'torch_sconce':
      return leaseConeGeometry(lease, 0.12 * s, 0.42 * s, 6);
    default:
      return leaseBoxGeometry(lease, 0.35 * s, 0.35 * s, depth);
  }
}

function buildHeadgearGeometry(
  lease: StageResourceLease,
  headgearId: string,
): THREE.BufferGeometry {
  switch (headgearId) {
    case 'synod_cowl':
      return leaseConeGeometry(lease, 0.22, 0.32, 6);
    case 'kettle_helm':
      return leaseCylinderGeometry(lease, 0.18, 0.25, 0.18, 8);
    case 'guild_cap':
      return leaseBoxGeometry(lease, 0.26, 0.14, 0.26);
    case 'court_circlet':
      return leaseCylinderGeometry(lease, 0.2, 0.2, 0.06, 10);
    default:
      return leaseConeGeometry(lease, 0.2, 0.24, 6);
  }
}

function buildCloakGeometry(lease: StageResourceLease, cloakId: string): THREE.BufferGeometry {
  switch (cloakId) {
    case 'waxed_mantle':
      return leaseBoxGeometry(lease, 0.56, 0.84, 0.14);
    case 'leather_apron':
      return leaseBoxGeometry(lease, 0.46, 0.68, 0.08);
    case 'court_robe':
      return leaseCylinderGeometry(lease, 0.24, 0.34, 0.88, 8);
    default:
      return leaseBoxGeometry(lease, 0.52, 0.78, 0.12);
  }
}

function buildHeldPropGeometry(
  lease: StageResourceLease,
  propSlotItemId: string,
): THREE.BufferGeometry {
  switch (propSlotItemId) {
    case 'taper_holder':
      return leaseCylinderGeometry(lease, 0.03, 0.04, 0.48, 6);
    case 'gate_halberd':
      return leaseCylinderGeometry(lease, 0.03, 0.03, 1.45, 6);
    case 'forge_tongs':
      return leaseBoxGeometry(lease, 0.08, 0.42, 0.06);
    case 'ledger_book':
      return leaseBoxGeometry(lease, 0.18, 0.24, 0.08);
    default:
      return leaseBoxGeometry(lease, 0.14, 0.2, 0.08);
  }
}

function buildDroneDisguiseGeometry(
  lease: StageResourceLease,
  disguiseId: string,
): THREE.BufferGeometry {
  switch (disguiseId) {
    case 'bronze_reliquary_lamp':
      return leaseCylinderGeometry(lease, 0.1, 0.14, 0.28, 6);
    case 'surveying_theodolite':
      return leaseBoxGeometry(lease, 0.22, 0.18, 0.26);
    default:
      return leaseOctahedronGeometry(lease, 0.14, 0);
  }
}

/**
 * Builds a parametric wall motif `THREE.Group` for a `WallMotifInstance`, laying out
 * `motif.count` meshes across `motif.columns` with `motif.spacingMeters` and stamping
 * `userData.semanticId = <segmentSemanticId>.motif.<motifId>`.
 */
export function buildWallMotifGroup(
  segmentSemanticId: string,
  motif: WallMotifInstance,
  theme: EpochVisualTheme,
  lease: StageResourceLease,
): THREE.Group {
  const motifSemanticId = formatWallMotifSemanticId(segmentSemanticId, motif.id);
  const group = new THREE.Group();
  group.name = motifSemanticId;
  group.userData['semanticId'] = motifSemanticId;
  group.userData['motifId'] = motif.id;

  const isWarmLit = motif.id === 'torch_sconce' || motif.id === 'fulgurite_lens_sconce';
  const baseHex = isWarmLit ? theme.torchWarmHex : theme.ironColorHex;
  const sharedMaterial = leaseToonMaterial(lease, {
    baseHex,
    theme,
    ...(isWarmLit ? { emissiveHex: theme.torchWarmHex, emissiveIntensity: 0.45 } : {}),
  });

  const cols = Math.max(1, Math.min(motif.columns, motif.count));
  const rows = Math.ceil(motif.count / cols);
  const spacing = motif.spacingMeters;
  const sharedUnitGeom = buildSingleMotifUnitGeometry(
    lease,
    motif.id,
    motif.recessDepth,
    motif.scale,
  );

  for (let i = 0; i < motif.count; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const localX = motif.offsetX + (col - (cols - 1) * 0.5) * spacing;
    const localY = motif.offsetY + (row - (rows - 1) * 0.5) * spacing;

    const mesh = new THREE.Mesh(sharedUnitGeom, sharedMaterial);
    mesh.position.set(localX, localY, motif.recessDepth * 0.5);
    mesh.userData['semanticId'] = motifSemanticId;
    mesh.userData['motifInstanceIndex'] = i;
    group.add(mesh);
  }

  return group;
}

/**
 * Acquires the Three.js primitive for one shape part with the contract tessellation, keyed by
 * the primitive and its exact dimensions.
 */
export function buildShapePartGeometry(
  part: ResolvedShapePart,
  lease: StageResourceLease,
): THREE.BufferGeometry {
  switch (part.primitive) {
    case 'box':
      return leaseBoxGeometry(lease, part.width, part.height, part.depth);
    case 'cylinder':
      return leaseCylinderGeometry(
        lease,
        part.radiusTop,
        part.radiusBottom,
        part.height,
        SHAPE_RADIAL_SEGMENTS,
      );
    case 'cone':
      return leaseConeGeometry(lease, part.radius, part.height, SHAPE_RADIAL_SEGMENTS);
    case 'icosahedron':
      return leaseIcosahedronGeometry(lease, part.radius, SHAPE_ICOSAHEDRON_DETAIL);
  }
}

/**
 * Builds a stage prop `THREE.Group` stamped with `prop.semanticId` from its resolved shape parts:
 * one mesh per part, in authored order, at the part's offset and coloured by its effective
 * surface. The group origin is the hinge point, so a portal's hinge yaw turns every part.
 */
export function buildStagePropGroup(
  prop: StagePropVisualBlueprint,
  parts: ReadonlyArray<ResolvedShapePart>,
  theme: EpochVisualTheme,
  lease: StageResourceLease,
): THREE.Group {
  const group = new THREE.Group();
  group.name = prop.semanticId;
  group.userData['semanticId'] = prop.semanticId;
  group.userData['propId'] = prop.propId;
  group.userData['kitbashId'] = prop.kitbashId;
  group.userData['isPortal'] = prop.isPortal;
  group.position.set(prop.position[0], prop.position[1], prop.position[2]);
  group.rotation.y = prop.yawRadians;
  group.scale.set(prop.scale[0], prop.scale[1], prop.scale[2]);

  for (const part of parts) {
    const material = leaseToonMaterial(lease, {
      baseHex: resolveSurfaceMaterialHex(part.surface, theme),
      theme,
    });
    const mesh = new THREE.Mesh(buildShapePartGeometry(part, lease), material);
    mesh.position.set(part.offset[0], part.offset[1], part.offset[2]);
    mesh.userData['semanticId'] = prop.semanticId;
    group.add(mesh);
  }

  return group;
}

/**
 * Builds a low-poly silhouette-first character kitbash `THREE.Group` from a `CharacterVisualBlueprint`,
 * applying `heightScale`, `shoulderWidth`, `spinePitchRadians`, distinct garment/prop geometries, grime darkening,
 * and optional companion `droneDisguise` mesh. Every part carries `npc.<characterId>.part.<slot>`.
 */
export function buildCharacterKitbashGroup(
  visual: CharacterVisualBlueprint,
  theme: EpochVisualTheme,
  lease: StageResourceLease,
): THREE.Group {
  const rootSemanticId = formatCharacterRootSemanticId(visual.characterId);
  const root = new THREE.Group();
  root.name = rootSemanticId;
  root.userData['semanticId'] = rootSemanticId;
  root.userData['characterId'] = visual.characterId;
  root.userData['lineageId'] = visual.lineageId;

  const widthFactor = visual.shoulderWidth / 0.55;
  root.scale.set(widthFactor, visual.heightScale, widthFactor);

  const combinedGrime = Math.min(1, (visual.mudLevel + visual.sootLevel) * 0.5);

  const spineGroup = new THREE.Group();
  spineGroup.name = `${rootSemanticId}.spine`;
  spineGroup.position.set(0, 0.75, 0);
  spineGroup.rotation.x = visual.spinePitchRadians;
  root.add(spineGroup);

  // 1. Torso
  const torsoId = formatCharacterPartSemanticId(visual.characterId, 'torso');
  const torsoMesh = new THREE.Mesh(
    leaseBoxGeometry(lease, 0.48, 0.72, 0.28),
    leaseToonMaterial(lease, {
      baseHex: visual.primaryColorHex,
      theme,
      extraGrime: combinedGrime,
    }),
  );
  torsoMesh.name = torsoId;
  torsoMesh.position.set(0, 0.36, 0);
  torsoMesh.userData['semanticId'] = torsoId;
  spineGroup.add(torsoMesh);

  // 2. Head
  const headId = formatCharacterPartSemanticId(visual.characterId, 'head');
  const headMesh = new THREE.Mesh(
    leaseIcosahedronGeometry(lease, 0.18, 0),
    leaseToonMaterial(lease, {
      baseHex: visual.accentColorHex,
      theme,
      extraGrime: visual.sootLevel * 0.3,
    }),
  );
  headMesh.name = headId;
  headMesh.position.set(0, 0.9, 0);
  headMesh.userData['semanticId'] = headId;
  spineGroup.add(headMesh);

  // 3. Headgear (if not 'none')
  if (visual.headgear !== 'none') {
    const headgearId = formatCharacterPartSemanticId(visual.characterId, 'headgear');
    const headgearMesh = new THREE.Mesh(
      buildHeadgearGeometry(lease, visual.headgear),
      leaseToonMaterial(lease, {
        baseHex: visual.accentColorHex,
        theme,
        extraGrime: combinedGrime,
      }),
    );
    headgearMesh.name = headgearId;
    headgearMesh.position.set(0, 1.08, 0);
    headgearMesh.userData['semanticId'] = headgearId;
    headgearMesh.userData['slotItemId'] = visual.headgear;
    spineGroup.add(headgearMesh);
  }

  // 4. Cloak (if not 'none')
  if (visual.cloak !== 'none') {
    const cloakId = formatCharacterPartSemanticId(visual.characterId, 'cloak');
    const cloakMesh = new THREE.Mesh(
      buildCloakGeometry(lease, visual.cloak),
      leaseToonMaterial(lease, {
        baseHex: visual.primaryColorHex,
        theme,
        extraGrime: visual.mudLevel,
      }),
    );
    cloakMesh.name = cloakId;
    cloakMesh.position.set(0, 0.32, visual.cloak === 'leather_apron' ? 0.16 : -0.18);
    cloakMesh.userData['semanticId'] = cloakId;
    cloakMesh.userData['slotItemId'] = visual.cloak;
    spineGroup.add(cloakMesh);
  }

  // 5. Held Prop Left
  if (visual.heldPropLeft !== 'none') {
    const leftId = formatCharacterPartSemanticId(visual.characterId, 'held_prop_left');
    const leftMesh = new THREE.Mesh(
      buildHeldPropGeometry(lease, visual.heldPropLeft),
      leaseToonMaterial(lease, {
        baseHex: theme.ironColorHex,
        theme,
      }),
    );
    leftMesh.name = leftId;
    leftMesh.position.set(-0.34, 0.35, 0.18);
    leftMesh.userData['semanticId'] = leftId;
    leftMesh.userData['slotItemId'] = visual.heldPropLeft;
    spineGroup.add(leftMesh);
  }

  // 6. Held Prop Right
  if (visual.heldPropRight !== 'none') {
    const rightId = formatCharacterPartSemanticId(visual.characterId, 'held_prop_right');
    const rightMesh = new THREE.Mesh(
      buildHeldPropGeometry(lease, visual.heldPropRight),
      leaseToonMaterial(lease, {
        baseHex: theme.woodColorHex,
        theme,
      }),
    );
    rightMesh.name = rightId;
    rightMesh.position.set(0.34, 0.35, 0.18);
    rightMesh.userData['semanticId'] = rightId;
    rightMesh.userData['slotItemId'] = visual.heldPropRight;
    spineGroup.add(rightMesh);
  }

  // 7. Companion Drone Disguise (e.g. 'bronze_reliquary_lamp')
  if (visual.droneDisguise !== undefined && visual.droneDisguise !== 'none') {
    const droneId = formatCharacterPartSemanticId(visual.characterId, 'drone_disguise');
    const droneMesh = new THREE.Mesh(
      buildDroneDisguiseGeometry(lease, visual.droneDisguise),
      leaseToonMaterial(lease, {
        baseHex: theme.torchWarmHex,
        theme,
        emissiveHex: theme.torchWarmHex,
        emissiveIntensity: 0.3,
      }),
    );
    droneMesh.name = droneId;
    droneMesh.position.set(-0.42, 0.72, 0.25);
    droneMesh.userData['semanticId'] = droneId;
    droneMesh.userData['droneDisguise'] = visual.droneDisguise;
    spineGroup.add(droneMesh);
  }

  return root;
}
