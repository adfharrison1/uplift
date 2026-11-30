/**
 * Three.js 60 FPS Stage-Paint Chiaroscuro Scene Graph Builder & Frame Synchronizer
 * (`src/interfaces/three/ChiaroscuroStageRenderer.ts`).
 *
 * Constructs `THREE.Scene` and `THREE.Group` hierarchies from `EpochVisualTheme`,
 * `StageSceneBlueprint`, and `CharacterVisualBlueprint`, synchronizes `RenderFrame`
 * camera/entity/prop/fog/highlight state in O(N) time per frame, resolves raycast hits
 * to `semanticId`s, and releases GPU resources (`disposeSceneGraph`). Each graph borrows its
 * geometries and materials through one lease on a counted `StageResourceCache`.
 */
import * as THREE from 'three';
import {
  type CharacterVisualBlueprint,
  computeWallSegmentPlacement,
  type EpochVisualTheme,
  type RenderFrame,
  type ResolvedShapePart,
  resolvePropShape,
  type ShapeLibrary,
  type StageSceneBlueprint,
  type WallSegmentBlueprint,
} from '../../application/index.js';
import {
  buildCharacterKitbashGroup,
  buildStagePropGroup,
  buildWallMotifGroup,
  computeChiaroscuroColor,
  disposeSharedChiaroscuroGradientMap,
  getSharedChiaroscuroGradientMap,
  leaseBoxGeometry,
  leaseToonMaterial,
  resolveSurfaceMaterialHex,
} from './StageKitbashBuilders.js';
import {
  createStageResourceCache,
  type HighlightKind,
  isStageCacheResource,
  type StageResourceCache,
  type StageResourceLease,
} from './StageResourceCache.js';

export interface BuiltStageScene {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly stageRoot: THREE.Group;
  readonly semanticIndex: ReadonlyMap<string, THREE.Object3D>;
  readonly entityGroups: ReadonlyMap<string, THREE.Group>;
  readonly propGroups: ReadonlyMap<string, THREE.Group>;
  readonly godRayCones: ReadonlyArray<THREE.Mesh>;
}

export interface DisposeSceneGraphOptions {
  readonly disposeSharedRamp?: boolean | undefined;
}

/**
 * Per-graph lease and the highlight and desaturation last applied to it. Material colour lives
 * on the shared cache entry, which records the desaturation each material shows. A graph
 * re-checks its materials when its own value or the cache's colour version changes, and
 * recolours only the materials showing another value.
 */
interface GraphResources {
  readonly cache: StageResourceCache;
  readonly lease: StageResourceLease;
  readonly privateCache: boolean;
  readonly baseMaterials: WeakMap<THREE.Mesh, THREE.Material>;
  highlighted: THREE.Mesh[];
  selectedId: string | null;
  hoveredId: string | null;
  desaturation: number | null;
  colourVersion: number;
  released: boolean;
  readonly theme: EpochVisualTheme;
  readonly stageRoot: THREE.Group;
  readonly semanticIndex: Map<string, THREE.Object3D>;
  readonly entityGroups: Map<string, THREE.Group>;
  readonly visuals: ReadonlyMap<string, CharacterVisualBlueprint>;
  /** Every body built so far, attached or detached, keyed by entity id. */
  readonly bodies: Map<string, Body>;
  /** Entities whose body build threw; never retried, so a bad visual fails once, not per frame. */
  readonly failedBodies: Set<string>;
  frameStamp: number;
}

interface Body {
  readonly group: THREE.Group;
  /** Semantic index entries this body added, removed on detach and restored on attach. */
  readonly indexEntries: ReadonlyArray<readonly [string, THREE.Object3D]>;
  stamp: number;
  attached: boolean;
}

type PopulatedStageScene = BuiltStageScene & {
  readonly semanticIndex: Map<string, THREE.Object3D>;
  readonly entityGroups: Map<string, THREE.Group>;
};

/**
 * Links a built graph's scene root and stage root to the graph's lease. Frames look up the stage
 * root, so a copied `BuiltStageScene` still reaches its graph.
 */
const graphResources = new WeakMap<object, GraphResources>();

/**
 * Builds a complete Three.js chiaroscuro stage scene graph from `theme`, `stage`, `shapes`, and
 * `characterVisuals`. Every prop is resolved against `shapes` before anything is built; a missing
 * shape throws naming the stage, prop and `kitbashId`. Every generated mesh and group carries
 * `userData.semanticId` and is indexed in `semanticIndex`.
 */
export function buildStageSceneGraph(options: {
  readonly theme: EpochVisualTheme;
  readonly stage: StageSceneBlueprint;
  readonly shapes: ShapeLibrary;
  readonly characterVisuals?: ReadonlyArray<CharacterVisualBlueprint> | undefined;
  /** Shared cache; without one the graph owns a private cache that its disposal sweeps. */
  readonly resources?: StageResourceCache | undefined;
}): BuiltStageScene {
  const { stage } = options;
  const propParts: ReadonlyArray<ResolvedShapePart>[] = [];
  for (const prop of stage.props) {
    const resolved = resolvePropShape(prop, options.shapes);
    if (!resolved.ok) {
      throw new Error(
        `Stage '${stage.stageId}' prop '${prop.propId}' names unknown kitbashId '${resolved.kitbashId}'`,
      );
    }
    propParts.push(resolved.parts);
  }

  const visuals = new Map(
    (options.characterVisuals ?? []).map((visual) => [visual.characterId, visual] as const),
  );
  const cache = options.resources ?? createStageResourceCache();
  const lease = cache.lease();
  let built: PopulatedStageScene;
  try {
    built = populateStageGraph(options, propParts, lease);
  } catch (error) {
    lease.rollback();
    throw error;
  }
  const resources: GraphResources = {
    cache,
    lease,
    privateCache: options.resources === undefined,
    baseMaterials: new WeakMap(),
    highlighted: [],
    selectedId: null,
    hoveredId: null,
    desaturation: null,
    colourVersion: -1,
    released: false,
    theme: options.theme,
    stageRoot: built.stageRoot,
    semanticIndex: built.semanticIndex,
    entityGroups: built.entityGroups,
    visuals,
    bodies: new Map(),
    failedBodies: new Set(),
    frameStamp: 0,
  };
  graphResources.set(built.scene, resources);
  graphResources.set(built.stageRoot, resources);
  return built;
}

function populateStageGraph(
  options: {
    readonly theme: EpochVisualTheme;
    readonly stage: StageSceneBlueprint;
  },
  propParts: ReadonlyArray<ReadonlyArray<ResolvedShapePart>>,
  lease: StageResourceLease,
): PopulatedStageScene {
  const { theme, stage } = options;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.shadowTintHex);
  scene.fog = new THREE.FogExp2(theme.fogColorHex, theme.fogDensity);

  const firstVol = stage.cameraVolumes[0];
  const camera = new THREE.PerspectiveCamera(firstVol?.fovDegrees ?? 42, 16 / 9, 0.1, 250);

  const stageRoot = new THREE.Group();
  stageRoot.name = stage.stageId;
  scene.add(stageRoot);

  // Ambient + directional chiaroscuro key light
  const ambientLight = new THREE.AmbientLight(theme.shadowTintHex, theme.ambientIntensity);
  stageRoot.add(ambientLight);

  const keyLight = new THREE.DirectionalLight('#ffffff', theme.keyLightIntensity);
  keyLight.position.set(
    -theme.keyLightDirection[0] * 20,
    -theme.keyLightDirection[1] * 20,
    -theme.keyLightDirection[2] * 20,
  );
  stageRoot.add(keyLight);

  const semanticIndex = new Map<string, THREE.Object3D>();
  const entityGroups = new Map<string, THREE.Group>();
  const propGroups = new Map<string, THREE.Group>();
  const godRayCones: THREE.Mesh[] = [];

  // 1. Floor mesh
  const floorGeom = leaseBoxGeometry(
    lease,
    stage.footprint.widthMeters,
    0.2,
    stage.footprint.depthMeters,
  );
  const floorMat = leaseToonMaterial(lease, {
    baseHex: theme.stoneColorHex,
    theme,
    extraGrime: 0.2,
  });
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.name = stage.floorSemanticId;
  floorMesh.position.set(0, -0.1, 0);
  floorMesh.userData['semanticId'] = stage.floorSemanticId;
  stageRoot.add(floorMesh);
  semanticIndex.set(stage.floorSemanticId, floorMesh);

  // 2. Compass wall & alcove segments + parametric motifs
  const segmentsByCompass = new Map<string, WallSegmentBlueprint[]>();
  for (const seg of stage.wallSegments) {
    const list = segmentsByCompass.get(seg.compass) ?? [];
    list.push(seg);
    segmentsByCompass.set(seg.compass, list);
  }

  for (const seg of stage.wallSegments) {
    const compassSiblings = segmentsByCompass.get(seg.compass) ?? [seg];
    const indexOnCompass = Math.max(0, compassSiblings.indexOf(seg));
    const placement = computeWallSegmentPlacement(
      stage,
      seg,
      indexOnCompass,
      compassSiblings.length,
    );

    const segGroup = new THREE.Group();
    segGroup.name = seg.semanticId;
    segGroup.userData['semanticId'] = seg.semanticId;
    segGroup.position.set(placement.position[0], placement.position[1], placement.position[2]);
    segGroup.rotation.y = placement.rotationYRadians;

    const wallGeom = leaseBoxGeometry(
      lease,
      seg.widthMeters,
      seg.heightMeters,
      seg.thicknessMeters,
    );
    const wallMat = leaseToonMaterial(lease, {
      baseHex: resolveSurfaceMaterialHex(seg.surfaceMaterial, theme),
      theme,
    });
    const wallMesh = new THREE.Mesh(wallGeom, wallMat);
    wallMesh.position.set(0, seg.heightMeters * 0.5, 0);
    wallMesh.userData['semanticId'] = seg.semanticId;
    segGroup.add(wallMesh);

    for (const motif of seg.motifs) {
      const motifGroup = buildWallMotifGroup(seg.semanticId, motif, theme, lease);
      segGroup.add(motifGroup);
      const motifSemId = motifGroup.userData['semanticId'] as string | undefined;
      if (motifSemId !== undefined) {
        semanticIndex.set(motifSemId, motifGroup);
      }
    }

    stageRoot.add(segGroup);
    semanticIndex.set(seg.semanticId, segGroup);
  }

  // 3. Stage props & portals
  for (const [index, prop] of stage.props.entries()) {
    const propGroup = buildStagePropGroup(prop, propParts[index] ?? [], theme, lease);
    stageRoot.add(propGroup);
    propGroups.set(prop.propId, propGroup);
    semanticIndex.set(prop.semanticId, propGroup);
  }

  // 4. Torch/forge point lights & optional alpha-cone god-rays
  for (const lightSpec of stage.lights) {
    const lightGroup = new THREE.Group();
    lightGroup.name = lightSpec.semanticId;
    lightGroup.position.set(lightSpec.position[0], lightSpec.position[1], lightSpec.position[2]);
    lightGroup.userData['semanticId'] = lightSpec.semanticId;

    const pointLight = new THREE.PointLight(
      lightSpec.colorHex,
      lightSpec.intensity,
      lightSpec.falloffDistance,
    );
    pointLight.userData['semanticId'] = lightSpec.semanticId;
    lightGroup.add(pointLight);

    if (lightSpec.hasGodRayCone) {
      const coneGeom = lease.geometry(
        'godray_cone|1.4|3.6|12',
        () => new THREE.ConeGeometry(1.4, 3.6, 12, 1, true),
      );
      const coneMat = lease.material(
        `godray|${lightSpec.colorHex}`,
        () =>
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(lightSpec.colorHex),
            transparent: true,
            opacity: 0.14,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          }),
      );
      const coneMesh = new THREE.Mesh(coneGeom, coneMat);
      coneMesh.name = `${lightSpec.semanticId}.godray`;
      coneMesh.position.set(0, -1.8, 0);
      coneMesh.userData['semanticId'] = lightSpec.semanticId;
      lightGroup.add(coneMesh);
      godRayCones.push(coneMesh);
    }

    stageRoot.add(lightGroup);
    semanticIndex.set(lightSpec.semanticId, lightGroup);
  }

  // 5. Character bodies are built when their poses first appear (applyRenderFrameToScene).

  return {
    scene,
    camera,
    stageRoot,
    semanticIndex,
    entityGroups,
    propGroups,
    godRayCones,
  };
}

/**
 * Walks up the `THREE.Object3D` parent hierarchy to resolve the nearest `userData.semanticId`.
 */
export function resolveSemanticIdFromObject(
  object: THREE.Object3D | null | undefined,
): string | null {
  let current: THREE.Object3D | null | undefined = object;
  while (current !== null && current !== undefined) {
    const semId = current.userData['semanticId'];
    if (typeof semId === 'string' && semId.length > 0) {
      return semId;
    }
    current = current.parent;
  }
  return null;
}

/**
 * Finds the first `THREE.Object3D` in `root` with matching `userData.semanticId`, or `null` if absent.
 */
export function findObjectBySemanticId(
  root: THREE.Object3D,
  semanticId: string,
): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (found === null && obj.userData['semanticId'] === semanticId) {
      found = obj;
    }
  });
  return found;
}

/**
 * Synchronizes a `BuiltStageScene` with the latest `RenderFrame` in O(N) time:
 * resets camera up vector before `lookAt` + `rotateZ` so camera roll never accumulates across frames,
 * updates `FogExp2` density, god-ray visibility, entity poses, portal door hinge angles,
 * desaturation, and selection emissive highlight.
 */
export function applyRenderFrameToScene(
  built: BuiltStageScene,
  frame: RenderFrame,
  theme: EpochVisualTheme,
): void {
  const { camera, scene } = built;
  camera.up.set(0, 1, 0);
  camera.position.set(frame.camera.position[0], frame.camera.position[1], frame.camera.position[2]);
  camera.lookAt(frame.camera.lookAt[0], frame.camera.lookAt[1], frame.camera.lookAt[2]);
  if (frame.camera.rollDegrees !== 0) {
    camera.rotateZ((frame.camera.rollDegrees * Math.PI) / 180);
  }
  if (
    camera.fov !== frame.camera.fovDegrees ||
    camera.aspect !== frame.camera.aspect ||
    camera.near !== frame.camera.near ||
    camera.far !== frame.camera.far
  ) {
    camera.fov = frame.camera.fovDegrees;
    camera.aspect = frame.camera.aspect;
    camera.near = frame.camera.near;
    camera.far = frame.camera.far;
    camera.updateProjectionMatrix();
  }

  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.density = frame.effectiveFogDensity;
    scene.fog.color.set(frame.fogColorHex);
  }

  for (const cone of built.godRayCones) {
    cone.visible = !frame.suppressGodRays;
  }

  const resources = graphResources.get(built.stageRoot);
  if (resources === undefined || resources.released) {
    return;
  }
  const attachedBody = syncBodies(resources, frame);

  for (const propPose of frame.propPoses) {
    const group = built.propGroups.get(propPose.propId);
    if (group !== undefined) {
      group.position.set(propPose.position[0], propPose.position[1], propPose.position[2]);
      group.rotation.y = propPose.yawRadians + propPose.hingeYawOffsetRadians;
    }
  }

  const selectedId = frame.domMirror.selectedSemanticId;
  const hoveredId = frame.domMirror.hoveredSemanticId;
  if (
    resources.selectedId !== selectedId ||
    resources.hoveredId !== hoveredId ||
    (attachedBody && (selectedId !== null || hoveredId !== null))
  ) {
    resources.selectedId = selectedId;
    resources.hoveredId = hoveredId;
    applyHighlight(built, resources);
  }
  // After highlight, so a variant created this frame is coloured in the same pass.
  const desaturation = frame.effectiveDesaturation;
  const { cache } = resources;
  if (
    resources.desaturation !== desaturation ||
    resources.colourVersion !== cache.colourVersion()
  ) {
    for (const material of resources.lease.materials()) {
      if (cache.colouredAt(material) !== desaturation) {
        recolorToonMaterial(material, theme, desaturation);
        cache.markColoured(material, desaturation);
      }
    }
    resources.desaturation = desaturation;
    resources.colourVersion = cache.colourVersion();
  }
}

/**
 * Builds a body for the first pose whose entity has a visual, attaches bodies whose pose is
 * present and detaches the rest, keeping detached groups for reuse. Detaching removes the body's
 * semantic index entries and disposes nothing. Returns whether any body attached this frame.
 */
function syncBodies(resources: GraphResources, frame: RenderFrame): boolean {
  resources.frameStamp += 1;
  const stamp = resources.frameStamp;
  let attachedAny = false;
  for (const pose of frame.entityPoses) {
    // Frames from the builder hold only the drawn space; skip any other pose defensively.
    if (pose.spaceId !== frame.activeSpaceId) {
      continue;
    }
    let body = resources.bodies.get(pose.entityId);
    if (body === undefined) {
      // Bodies need a visual whose characterId is the entity id; a lineage-only visual draws none.
      const visual = resources.visuals.get(pose.entityId);
      if (visual === undefined || resources.failedBodies.has(pose.entityId)) {
        continue;
      }
      let group: THREE.Group;
      try {
        group = buildCharacterKitbashGroup(visual, resources.theme, resources.lease);
      } catch (error) {
        // References acquired before the throw stay on the graph's lease until disposal.
        resources.failedBodies.add(pose.entityId);
        throw error;
      }
      const indexEntries: [string, THREE.Object3D][] = [];
      group.traverse((child) => {
        const semId = child.userData['semanticId'] as string | undefined;
        if (semId !== undefined && !indexEntries.some(([id]) => id === semId)) {
          indexEntries.push([semId, child]);
        }
      });
      body = { group, indexEntries, stamp, attached: false };
      resources.bodies.set(pose.entityId, body);
    }
    body.stamp = stamp;
    if (!body.attached) {
      body.attached = true;
      attachedAny = true;
      resources.stageRoot.add(body.group);
      resources.entityGroups.set(pose.entityId, body.group);
      for (const [semId, object] of body.indexEntries) {
        if (!resources.semanticIndex.has(semId)) {
          resources.semanticIndex.set(semId, object);
        }
      }
    }
    body.group.position.set(pose.position[0], pose.position[1], pose.position[2]);
    body.group.rotation.y = pose.yawRadians;
  }
  for (const [entityId, body] of resources.bodies) {
    if (body.attached && body.stamp !== stamp) {
      body.attached = false;
      resources.stageRoot.remove(body.group);
      resources.entityGroups.delete(entityId);
      for (const [semId, object] of body.indexEntries) {
        if (resources.semanticIndex.get(semId) === object) {
          resources.semanticIndex.delete(semId);
          reseedIndexEntry(resources, semId);
        }
      }
    }
  }
  return attachedAny;
}

/** Points a freed semantic id at another attached body that carries it, if any. */
function reseedIndexEntry(resources: GraphResources, semId: string): void {
  for (const other of resources.bodies.values()) {
    if (!other.attached) {
      continue;
    }
    const entry = other.indexEntries.find(([id]) => id === semId);
    if (entry !== undefined) {
      resources.semanticIndex.set(semId, entry[1]);
      return;
    }
  }
}

function recolorToonMaterial(
  material: THREE.Material,
  theme: EpochVisualTheme,
  desaturation: number,
): void {
  const baseHex = material.userData['baseHex'] as string | undefined;
  if (!(material instanceof THREE.MeshToonMaterial) || baseHex === undefined) {
    return;
  }
  const extraGrime = (material.userData['extraGrime'] as number | undefined) ?? 0;
  material.color.copy(computeChiaroscuroColor(baseHex, theme, desaturation, extraGrime));
}

/**
 * Toon-material meshes under `semanticIndex.get(id)` whose nearest semantic id is `id`, so a
 * selected wall never lights its motifs and god-ray cones are never targets.
 */
function highlightTargets(
  built: BuiltStageScene,
  resources: GraphResources,
  id: string | null,
): THREE.Mesh[] {
  const targets: THREE.Mesh[] = [];
  const root = id === null ? undefined : built.semanticIndex.get(id);
  root?.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || resolveSemanticIdFromObject(object) !== id) {
      return;
    }
    const base = resources.baseMaterials.get(object) ?? object.material;
    if (base instanceof THREE.MeshToonMaterial) {
      targets.push(object);
    }
  });
  return targets;
}

function applyHighlight(built: BuiltStageScene, resources: GraphResources): void {
  for (const mesh of resources.highlighted) {
    const base = resources.baseMaterials.get(mesh);
    if (base !== undefined) {
      mesh.material = base;
    }
  }
  const selected = highlightTargets(built, resources, resources.selectedId);
  const hovered = highlightTargets(built, resources, resources.hoveredId).filter(
    (mesh) => !selected.includes(mesh),
  );
  const highlight = (mesh: THREE.Mesh, kind: HighlightKind): void => {
    let base = resources.baseMaterials.get(mesh);
    if (base === undefined && mesh.material instanceof THREE.Material) {
      base = mesh.material;
      resources.baseMaterials.set(mesh, base);
    }
    if (base !== undefined) {
      mesh.material = resources.lease.highlightVariant(base, kind);
    }
  };
  for (const mesh of selected) {
    highlight(mesh, 'selected');
  }
  for (const mesh of hovered) {
    highlight(mesh, 'hover');
  }
  resources.highlighted = [...selected, ...hovered];
}

/**
 * Releases a graph's resources. For a root built by `buildStageSceneGraph` (its scene or stage
 * root) this releases the graph's lease, and sweeps a private cache, so a resource another live
 * graph holds is never disposed; repeating the call has no further effect. Any other root is
 * traversed and its geometries and materials disposed, skipping any resource a stage cache owns,
 * so a sub-root of a built graph (such as a prop group) or a parent of one never destroys cache
 * resources; only the cache's sweep does. The shared 3-band gradient `DataTexture`
 * survives unless `options.disposeSharedRamp === true`. A released graph ignores later frames.
 */
export function disposeSceneGraph(
  root: THREE.Object3D,
  options?: DisposeSceneGraphOptions,
): { readonly disposedGeometries: number; readonly disposedMaterials: number } {
  const resources = graphResources.get(root);
  if (resources !== undefined) {
    resources.released = true;
    resources.lease.releaseAll();
    const swept = resources.privateCache
      ? resources.cache.sweep()
      : { disposedGeometries: 0, disposedMaterials: 0 };
    if (options?.disposeSharedRamp === true) {
      disposeSharedChiaroscuroGradientMap();
    }
    return swept;
  }
  const sharedRamp = getSharedChiaroscuroGradientMap();
  const seenGeometries = new Set<THREE.BufferGeometry>();
  const seenMaterials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry instanceof THREE.BufferGeometry) {
        if (!isStageCacheResource(obj.geometry)) {
          seenGeometries.add(obj.geometry);
        }
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m instanceof THREE.Material && !isStageCacheResource(m)) {
            seenMaterials.add(m);
          }
        }
      } else if (obj.material instanceof THREE.Material && !isStageCacheResource(obj.material)) {
        seenMaterials.add(obj.material);
      }
    }
  });

  for (const geom of seenGeometries) {
    geom.dispose();
  }

  for (const mat of seenMaterials) {
    if (
      mat instanceof THREE.MeshToonMaterial &&
      mat.gradientMap !== null &&
      mat.gradientMap !== sharedRamp
    ) {
      mat.gradientMap.dispose();
    }
    mat.dispose();
  }

  if (options?.disposeSharedRamp === true) {
    disposeSharedChiaroscuroGradientMap();
  }

  return {
    disposedGeometries: seenGeometries.size,
    disposedMaterials: seenMaterials.size,
  };
}
