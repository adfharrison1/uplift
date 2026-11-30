import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type CharacterVisualBlueprint,
  CharacterVisualBlueprintSchema,
  type EpochVisualTheme,
  EpochVisualThemeSchema,
  type RenderFrame,
  RenderFrameBuilder,
  ShapeLibrarySchema,
  type StageSceneBlueprint,
  StageSceneBlueprintSchema,
} from '../../../src/application/index.js';
import { createInitialWorldState } from '../../../src/domain/index.js';
import {
  applyRenderFrameToScene,
  type BuiltStageScene,
  buildStageSceneGraph,
  disposeSceneGraph,
} from '../../../src/interfaces/three/ChiaroscuroStageRenderer.js';
import {
  computeChiaroscuroColor,
  getSharedChiaroscuroGradientMap,
} from '../../../src/interfaces/three/StageKitbashBuilders.js';
import { createStageResourceCache } from '../../../src/interfaces/three/StageResourceCache.js';

const theme = EpochVisualThemeSchema.parse({
  id: 'theme_cache',
  epochId: 'epoch_1',
  name: 'Cache Test',
  stoneColorHex: '#4a525d',
  mudColorHex: '#3b3228',
  ironColorHex: '#2c3137',
  woodColorHex: '#523d2b',
});

const shapes = ShapeLibrarySchema.parse({
  test_box: {
    surface: 'wood',
    parts: [{ primitive: 'box', width: 1, height: 1, depth: 1, offset: [0, 0.5, 0] }],
  },
  test_post: {
    surface: 'mud',
    parts: [
      {
        primitive: 'cylinder',
        radiusTop: 0.2,
        radiusBottom: 0.2,
        height: 1.4,
        offset: [0, 0.7, 0],
      },
    ],
  },
});

interface StageSpec {
  readonly spaceId: string;
  readonly widthMeters?: number;
  readonly kitbashIds: ReadonlyArray<string>;
  readonly godRay?: boolean;
}

function stageFor(spec: StageSpec): StageSceneBlueprint {
  return StageSceneBlueprintSchema.parse({
    stageId: `stage_${spec.spaceId}`,
    spaceId: spec.spaceId,
    themeId: theme.id,
    footprint: { widthMeters: spec.widthMeters ?? 12, depthMeters: 10, heightMeters: 4.5 },
    floorSemanticId: `${spec.spaceId}.floor`,
    wallSegments: [
      {
        segmentId: 'seg_01',
        compass: 'north',
        semanticId: `${spec.spaceId}.wall.north.seg_01`,
        motifs: [{ id: 'lancet_window', count: 3 }],
      },
    ],
    props: spec.kitbashIds.map((kitbashId, index) => ({
      propId: `prop_${String(index)}`,
      semanticId: `${spec.spaceId}.prop.prop_${String(index)}`,
      kitbashId,
      position: [index * 2, 0, 0],
    })),
    lights: [
      {
        id: 'torch_01',
        semanticId: `${spec.spaceId}.light.torch_01`,
        position: [0, 3, -4],
        hasGodRayCone: spec.godRay ?? false,
      },
    ],
    cameraVolumes: [
      {
        id: 'vol_main',
        spaceId: spec.spaceId,
        boundsMin: [-6, 0, -5],
        boundsMax: [6, 4.5, 5],
        offset: [0, 6, 8],
      },
    ],
  });
}

function frameFor(
  stage: StageSceneBlueprint,
  overrides: {
    readonly selected?: string | null;
    readonly hovered?: string | null;
    readonly desaturation?: number;
  } = {},
): RenderFrame {
  const frame = new RenderFrameBuilder().buildFrame({
    worldState: createInitialWorldState({ epochId: 'epoch_1', entities: {}, props: {} }),
    theme,
    stage,
    characterVisuals: [],
  });
  return {
    ...frame,
    effectiveDesaturation: overrides.desaturation ?? frame.effectiveDesaturation,
    domMirror: {
      ...frame.domMirror,
      selectedSemanticId: overrides.selected ?? null,
      hoveredSemanticId: overrides.hovered ?? null,
    },
  };
}

function propMesh(built: BuiltStageScene, propId: string): THREE.Mesh {
  const mesh = built.propGroups.get(propId)?.children[0];
  if (!(mesh instanceof THREE.Mesh)) {
    throw new Error(`No mesh for ${propId}`);
  }
  return mesh;
}

function toon(mesh: THREE.Object3D | undefined): THREE.MeshToonMaterial {
  if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshToonMaterial)) {
    throw new Error('Expected a toon mesh');
  }
  return mesh.material;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('stage resource cache', () => {
  it('shares one geometry and material between equal shapes', () => {
    const built = buildStageSceneGraph({
      theme,
      stage: stageFor({ spaceId: 'space_a', kitbashIds: ['test_box', 'test_box'] }),
      shapes,
    });
    const first = propMesh(built, 'prop_0');
    const second = propMesh(built, 'prop_1');
    expect(second.geometry).toBe(first.geometry);
    expect(second.material).toBe(first.material);
  });

  it('releases repeated use fully, and a second dispose has no further effect', () => {
    const cache = createStageResourceCache();
    const built = buildStageSceneGraph({
      theme,
      stage: stageFor({ spaceId: 'space_a', kitbashIds: ['test_box', 'test_box'] }),
      shapes,
      resources: cache,
    });
    const geometryDispose = vi.spyOn(propMesh(built, 'prop_0').geometry, 'dispose');
    disposeSceneGraph(built.scene);
    disposeSceneGraph(built.scene);
    cache.sweep();
    expect(geometryDispose).toHaveBeenCalledOnce();
    expect(cache.size()).toEqual({ geometries: 0, materials: 0 });
  });

  it('keeps shared resources through a swap, disposes stage-only ones once, and returns to the resident size', () => {
    const cache = createStageResourceCache();
    const stageA = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box', 'test_post'] });
    const stageB = stageFor({ spaceId: 'space_b', widthMeters: 14, kitbashIds: ['test_box'] });
    const builtA = buildStageSceneGraph({ theme, stage: stageA, shapes, resources: cache });
    const postGeometryDispose = vi.spyOn(propMesh(builtA, 'prop_1').geometry, 'dispose');
    const postMaterialDispose = vi.spyOn(toon(propMesh(builtA, 'prop_1')), 'dispose');

    const builtB = buildStageSceneGraph({ theme, stage: stageB, shapes, resources: cache });
    const boxB = propMesh(builtB, 'prop_0');
    expect(boxB.geometry).toBe(propMesh(builtA, 'prop_0').geometry);
    const boxGeometryDispose = vi.spyOn(boxB.geometry, 'dispose');
    const boxMaterialDispose = vi.spyOn(toon(boxB), 'dispose');

    disposeSceneGraph(builtA.scene);
    cache.sweep();
    cache.sweep();

    expect(boxGeometryDispose).not.toHaveBeenCalled();
    expect(boxMaterialDispose).not.toHaveBeenCalled();
    expect(postGeometryDispose).toHaveBeenCalledOnce();
    expect(postMaterialDispose).toHaveBeenCalledOnce();

    const onlyB = createStageResourceCache();
    buildStageSceneGraph({ theme, stage: stageB, shapes, resources: onlyB });
    expect(cache.size()).toEqual(onlyB.size());
  });

  it('gives a different theme its own materials', () => {
    const cache = createStageResourceCache();
    const otherTheme: EpochVisualTheme = EpochVisualThemeSchema.parse({
      ...theme,
      id: 'theme_other',
      woodColorHex: '#8a6a4a',
    });
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const first = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    const second = buildStageSceneGraph({ theme: otherTheme, stage, shapes, resources: cache });
    const firstMaterial = toon(propMesh(first, 'prop_0'));
    const secondMaterial = toon(propMesh(second, 'prop_0'));
    expect(secondMaterial).not.toBe(firstMaterial);
    expect(firstMaterial.userData['baseHex']).toBe('#523d2b');
    expect(secondMaterial.userData['baseHex']).toBe('#8a6a4a');
  });

  it('rolls back a build that throws after acquiring resources', () => {
    const cache = createStageResourceCache();
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const resident = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    const before = cache.size();

    const visual: CharacterVisualBlueprint = CharacterVisualBlueprintSchema.parse({
      characterId: 'sorrel',
      lineageId: 'lineage_sorrel',
      primaryColorHex: '#3a404a',
      accentColorHex: '#7a684b',
    });
    const throwingVisuals = [visual];
    Object.defineProperty(throwingVisuals, Symbol.iterator, {
      value: () => {
        throw new Error('visuals unavailable');
      },
    });
    const wider = stageFor({ spaceId: 'space_b', widthMeters: 20, kitbashIds: ['test_post'] });
    expect(() =>
      buildStageSceneGraph({
        theme,
        stage: wider,
        shapes,
        characterVisuals: throwingVisuals,
        resources: cache,
      }),
    ).toThrow('visuals unavailable');
    expect(cache.size()).toEqual(before);

    disposeSceneGraph(resident.scene);
    cache.sweep();
    expect(cache.size()).toEqual({ geometries: 0, materials: 0 });
  });

  it('disposes god-ray resources once with a private cache', () => {
    const built = buildStageSceneGraph({
      theme,
      stage: stageFor({ spaceId: 'space_a', kitbashIds: [], godRay: true }),
      shapes,
    });
    const cone = built.godRayCones[0];
    if (cone === undefined || !(cone.material instanceof THREE.Material)) {
      throw new Error('Expected a god-ray cone');
    }
    const geometryDispose = vi.spyOn(cone.geometry, 'dispose');
    const materialDispose = vi.spyOn(cone.material, 'dispose');
    disposeSceneGraph(built.scene);
    disposeSceneGraph(built.stageRoot);
    expect(geometryDispose).toHaveBeenCalledOnce();
    expect(materialDispose).toHaveBeenCalledOnce();
  });

  it('never destroys shared resources through the legacy scene-root dispose', () => {
    const cache = createStageResourceCache();
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const first = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    const second = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    const box = propMesh(second, 'prop_0');
    const geometryDispose = vi.spyOn(box.geometry, 'dispose');
    const materialDispose = vi.spyOn(toon(box), 'dispose');

    const result = disposeSceneGraph(first.scene);
    cache.sweep();

    expect(result).toEqual({ disposedGeometries: 0, disposedMaterials: 0 });
    expect(geometryDispose).not.toHaveBeenCalled();
    expect(materialDispose).not.toHaveBeenCalled();
  });

  it('keeps the shared ramp through dispose and sweep', () => {
    const cache = createStageResourceCache();
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const ramp = getSharedChiaroscuroGradientMap();
    const rampDispose = vi.spyOn(ramp, 'dispose');
    const built = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    disposeSceneGraph(built.scene);
    cache.sweep();
    expect(rampDispose).not.toHaveBeenCalled();
    const rebuilt = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    expect(toon(propMesh(rebuilt, 'prop_0')).gradientMap).toBe(ramp);
  });
});

describe('per-object highlight and change-driven desaturation', () => {
  it('highlights only the selected prop and restores its base material', () => {
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box', 'test_box'] });
    const built = buildStageSceneGraph({ theme, stage, shapes });
    const first = propMesh(built, 'prop_0');
    const second = propMesh(built, 'prop_1');
    const base = toon(first);

    applyRenderFrameToScene(built, frameFor(stage, { selected: 'space_a.prop.prop_0' }), theme);
    expect(toon(first).emissiveIntensity).toBeCloseTo(0.35);
    expect(second.material).toBe(base);
    expect(base.emissive.getHex()).toBe(0);

    applyRenderFrameToScene(built, frameFor(stage, { hovered: 'space_a.prop.prop_1' }), theme);
    expect(first.material).toBe(base);
    expect(toon(second).emissiveIntensity).toBeCloseTo(0.2);

    applyRenderFrameToScene(built, frameFor(stage), theme);
    expect(first.material).toBe(base);
    expect(second.material).toBe(base);
  });

  it('lights a selected wall without its motifs, and never touches a god-ray cone', () => {
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: [], godRay: true });
    const built = buildStageSceneGraph({ theme, stage, shapes });
    const wallGroup = built.semanticIndex.get('space_a.wall.north.seg_01');
    const motifGroup = built.semanticIndex.get('space_a.wall.north.seg_01.motif.lancet_window');
    const cone = built.godRayCones[0];
    const coneMaterial = cone?.material as THREE.MeshBasicMaterial;
    const coneColor = coneMaterial.color.getHex();

    applyRenderFrameToScene(
      built,
      frameFor(stage, { selected: 'space_a.wall.north.seg_01' }),
      theme,
    );
    expect(toon(wallGroup?.children[0]).emissiveIntensity).toBeCloseTo(0.35);
    for (const motifMesh of motifGroup?.children ?? []) {
      expect(toon(motifMesh).emissive.getHex()).toBe(0);
    }

    applyRenderFrameToScene(built, frameFor(stage, { selected: 'space_a.light.torch_01' }), theme);
    expect(cone?.material).toBe(coneMaterial);
    expect(coneMaterial.color.getHex()).toBe(coneColor);
  });

  it('tolerates a stale selected id', () => {
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const built = buildStageSceneGraph({ theme, stage, shapes });
    expect(() =>
      applyRenderFrameToScene(built, frameFor(stage, { selected: 'space_gone.prop.door' }), theme),
    ).not.toThrow();
    built.stageRoot.traverse((object) => {
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshToonMaterial) {
        expect(object.material.emissive.getHex()).not.toBe(0x4fd2ff);
      }
    });
  });

  it('disposes every highlight variant when a graph is disposed while selected', () => {
    const cache = createStageResourceCache();
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const built = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    applyRenderFrameToScene(
      built,
      frameFor(stage, { selected: 'space_a.prop.prop_0', hovered: 'space_a.floor' }),
      theme,
    );
    const selectedVariant = toon(propMesh(built, 'prop_0'));
    const hoverVariant = toon(built.semanticIndex.get('space_a.floor'));
    const selectedDispose = vi.spyOn(selectedVariant, 'dispose');
    const hoverDispose = vi.spyOn(hoverVariant, 'dispose');

    disposeSceneGraph(built.scene);
    cache.sweep();

    expect(selectedDispose).toHaveBeenCalledOnce();
    expect(hoverDispose).toHaveBeenCalledOnce();
    expect(cache.size()).toEqual({ geometries: 0, materials: 0 });
  });

  it('ignores frames after disposal and refuses acquires on a released lease', () => {
    const cache = createStageResourceCache();
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const built = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    disposeSceneGraph(built.scene);
    expect(() =>
      applyRenderFrameToScene(built, frameFor(stage, { selected: 'space_a.prop.prop_0' }), theme),
    ).not.toThrow();
    cache.sweep();
    expect(cache.size()).toEqual({ geometries: 0, materials: 0 });

    const lease = cache.lease();
    const base = lease.material('probe', () => new THREE.MeshToonMaterial());
    lease.releaseAll();
    expect(lease.highlightVariant(base, 'selected')).toBe(base);
    expect([...lease.materials()]).toEqual([]);
    expect(() => lease.geometry('probe', () => new THREE.BoxGeometry())).toThrow(
      'Stage resource lease is released',
    );
  });

  it('keeps shared material colour right for two graphs on one cache, and settles when they agree', () => {
    const cache = createStageResourceCache();
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const first = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    const second = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    const shared = toon(propMesh(first, 'prop_0'));
    expect(toon(propMesh(second, 'prop_0'))).toBe(shared);
    const colourAt = (desaturation: number): number =>
      computeChiaroscuroColor('#523d2b', theme, desaturation).getHex();

    applyRenderFrameToScene(first, frameFor(stage, { desaturation: 0.2 }), theme);
    applyRenderFrameToScene(second, frameFor(stage, { desaturation: 0.2 }), theme);
    const setHsl = vi.spyOn(THREE.Color.prototype, 'setHSL');
    applyRenderFrameToScene(first, frameFor(stage, { desaturation: 0.2 }), theme);
    applyRenderFrameToScene(second, frameFor(stage, { desaturation: 0.2 }), theme);
    expect(setHsl).not.toHaveBeenCalled();
    expect(shared.color.getHex()).toBe(colourAt(0.2));

    applyRenderFrameToScene(first, frameFor(stage, { desaturation: 0.9 }), theme);
    expect(shared.color.getHex()).toBe(colourAt(0.9));
    applyRenderFrameToScene(second, frameFor(stage, { desaturation: 0.2 }), theme);
    expect(shared.color.getHex()).toBe(colourAt(0.2));
  });

  it('never destroys cache resources through a sub-root, and reaches the graph through a copy', () => {
    const cache = createStageResourceCache();
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box'] });
    const built = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    const box = propMesh(built, 'prop_0');
    const geometryDispose = vi.spyOn(box.geometry, 'dispose');
    const materialDispose = vi.spyOn(toon(box), 'dispose');

    const propGroup = built.propGroups.get('prop_0');
    if (propGroup === undefined) {
      throw new Error('Expected prop group');
    }
    expect(disposeSceneGraph(propGroup)).toEqual({ disposedGeometries: 0, disposedMaterials: 0 });
    expect(geometryDispose).not.toHaveBeenCalled();
    expect(materialDispose).not.toHaveBeenCalled();

    const parent = new THREE.Group();
    const plain = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    parent.add(plain, built.stageRoot);
    expect(disposeSceneGraph(parent)).toEqual({ disposedGeometries: 1, disposedMaterials: 1 });
    expect(geometryDispose).not.toHaveBeenCalled();

    const copy: BuiltStageScene = { ...built };
    applyRenderFrameToScene(copy, frameFor(stage, { selected: 'space_a.prop.prop_0' }), theme);
    expect(toon(box).emissive.getHex()).toBe(0x4fd2ff);
  });

  it('recolours and walks the tree only when desaturation, selection or hover change', () => {
    const cache = createStageResourceCache();
    const stage = stageFor({ spaceId: 'space_a', kitbashIds: ['test_box', 'test_post'] });
    const built = buildStageSceneGraph({ theme, stage, shapes, resources: cache });
    const selected = { selected: 'space_a.prop.prop_0', desaturation: 0.4 };
    applyRenderFrameToScene(built, frameFor(stage, selected), theme);
    const size = cache.size();

    const setHsl = vi.spyOn(THREE.Color.prototype, 'setHSL');
    const traverse = vi.spyOn(THREE.Object3D.prototype, 'traverse');
    const clone = vi.spyOn(THREE.Material.prototype, 'clone');
    applyRenderFrameToScene(built, frameFor(stage, selected), theme);
    expect(setHsl).not.toHaveBeenCalled();
    expect(traverse).not.toHaveBeenCalled();
    expect(clone).not.toHaveBeenCalled();
    expect(cache.size()).toEqual(size);

    let toonMaterials = 0;
    for (const material of cache.materials()) {
      if (material instanceof THREE.MeshToonMaterial) {
        toonMaterials += 1;
      }
    }
    applyRenderFrameToScene(built, frameFor(stage, { ...selected, desaturation: 0.8 }), theme);
    expect(setHsl).toHaveBeenCalledTimes(toonMaterials);
    expect(traverse).not.toHaveBeenCalled();
  });
});
