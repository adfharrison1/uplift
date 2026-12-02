import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  EpochVisualThemeSchema,
  RenderFrameBuilder,
  SHAPE_ICOSAHEDRON_DETAIL,
  SHAPE_RADIAL_SEGMENTS,
  ShapeLibrarySchema,
  type StageSceneBlueprint,
  StageSceneBlueprintSchema,
} from '../../../src/application/index.js';
import { STARTER_HOLD_SHAPES } from '../../../src/content/index.js';
import { createInitialWorldState } from '../../../src/domain/index.js';
import {
  applyRenderFrameToScene,
  buildStageSceneGraph,
  resolveSemanticIdFromObject,
} from '../../../src/interfaces/three/ChiaroscuroStageRenderer.js';
import { resolveSurfaceMaterialHex } from '../../../src/interfaces/three/StageKitbashBuilders.js';

const theme = EpochVisualThemeSchema.parse({
  id: 'theme_shapes',
  epochId: 'epoch_1',
  name: 'Shape Test',
  stoneColorHex: '#4a525d',
  mudColorHex: '#3b3228',
  ironColorHex: '#2c3137',
  woodColorHex: '#523d2b',
});

const shapes = ShapeLibrarySchema.parse({
  test_box: {
    surface: 'wood',
    parts: [{ primitive: 'box', width: 1.2, height: 2.2, depth: 0.14, offset: [0, 1.1, 0] }],
  },
  test_cylinder: {
    surface: 'stone',
    parts: [
      {
        primitive: 'cylinder',
        radiusTop: 0.3,
        radiusBottom: 0.4,
        height: 1.5,
        offset: [0.1, 0.75, -0.2],
      },
    ],
  },
  test_cone: {
    surface: 'metal',
    parts: [{ primitive: 'cone', radius: 0.5, height: 1, offset: [0, 0.5, 0] }],
  },
  test_icosahedron: {
    surface: 'mud',
    parts: [{ primitive: 'icosahedron', radius: 0.6, offset: [0, 0.6, 0.3] }],
  },
  test_post_and_cap: {
    surface: 'wood',
    parts: [
      { primitive: 'box', width: 0.4, height: 1, depth: 0.4, offset: [0, 0.5, 0] },
      {
        primitive: 'cylinder',
        radiusTop: 0.3,
        radiusBottom: 0.3,
        height: 0.2,
        offset: [0, 1.1, 0],
        surface: 'metal',
      },
    ],
  },
});

const cameraVolumes = [
  {
    id: 'vol_shapes',
    spaceId: 'space_shapes',
    boundsMin: [-6, 0, -5],
    boundsMax: [6, 4.5, 5],
    offset: [0, 6, 8],
  },
];

function stageWith(
  props: ReadonlyArray<{
    readonly propId: string;
    readonly kitbashId: string;
    readonly isPortal?: boolean;
    readonly surfaceMaterial?: string;
  }>,
): StageSceneBlueprint {
  return StageSceneBlueprintSchema.parse({
    stageId: 'stage_shapes',
    spaceId: 'space_shapes',
    themeId: 'theme_shapes',
    footprint: { widthMeters: 12, depthMeters: 10, heightMeters: 4.5 },
    floorSemanticId: 'space_shapes.floor',
    wallSegments: [
      { segmentId: 'seg_01', compass: 'north', semanticId: 'space_shapes.wall.north.seg_01' },
    ],
    props: props.map((prop, index) => ({
      ...prop,
      semanticId: `space_shapes.prop.${prop.propId}`,
      position: [index * 2, 0, 0],
    })),
    cameraVolumes,
  });
}

function meshesOf(group: THREE.Group | undefined): THREE.Mesh[] {
  return (group?.children ?? []).filter(
    (child): child is THREE.Mesh => child instanceof THREE.Mesh,
  );
}

function colorOf(mesh: THREE.Mesh | undefined): string {
  return (mesh?.material as THREE.MeshToonMaterial).userData['baseHex'] as string;
}

describe('stage props drawn from shape descriptors', () => {
  it('draws one single-part prop per primitive with its dimensions, tessellation, offset and surface', () => {
    const stage = stageWith([
      { propId: 'box', kitbashId: 'test_box' },
      { propId: 'cylinder', kitbashId: 'test_cylinder' },
      { propId: 'cone', kitbashId: 'test_cone' },
      { propId: 'icosahedron', kitbashId: 'test_icosahedron' },
    ]);
    const built = buildStageSceneGraph({ theme, stage, shapes });

    const [box] = meshesOf(built.propGroups.get('box'));
    expect(box?.geometry).toBeInstanceOf(THREE.BoxGeometry);
    expect((box?.geometry as THREE.BoxGeometry).parameters).toMatchObject({
      width: 1.2,
      height: 2.2,
      depth: 0.14,
    });
    expect(box?.position.toArray()).toEqual([0, 1.1, 0]);
    expect(colorOf(box)).toBe(resolveSurfaceMaterialHex('wood', theme));

    const [cylinder] = meshesOf(built.propGroups.get('cylinder'));
    expect(cylinder?.geometry).toBeInstanceOf(THREE.CylinderGeometry);
    expect((cylinder?.geometry as THREE.CylinderGeometry).parameters).toMatchObject({
      radiusTop: 0.3,
      radiusBottom: 0.4,
      height: 1.5,
      radialSegments: SHAPE_RADIAL_SEGMENTS,
    });
    expect(cylinder?.position.toArray()).toEqual([0.1, 0.75, -0.2]);
    expect(colorOf(cylinder)).toBe(resolveSurfaceMaterialHex('stone', theme));

    const [cone] = meshesOf(built.propGroups.get('cone'));
    expect(cone?.geometry).toBeInstanceOf(THREE.ConeGeometry);
    expect((cone?.geometry as THREE.ConeGeometry).parameters).toMatchObject({
      radius: 0.5,
      height: 1,
      radialSegments: SHAPE_RADIAL_SEGMENTS,
    });
    expect(cone?.position.toArray()).toEqual([0, 0.5, 0]);
    expect(colorOf(cone)).toBe(resolveSurfaceMaterialHex('metal', theme));

    const [icosahedron] = meshesOf(built.propGroups.get('icosahedron'));
    expect(icosahedron?.geometry).toBeInstanceOf(THREE.IcosahedronGeometry);
    expect((icosahedron?.geometry as THREE.IcosahedronGeometry).parameters).toMatchObject({
      radius: 0.6,
      detail: SHAPE_ICOSAHEDRON_DETAIL,
    });
    expect(icosahedron?.position.toArray()).toEqual([0, 0.6, 0.3]);
    expect(colorOf(icosahedron)).toBe(resolveSurfaceMaterialHex('mud', theme));
  });

  it('draws a multi-part prop as one mesh per part in order, with a part surface overriding the prop surface for that mesh only', () => {
    const stage = stageWith([
      { propId: 'post', kitbashId: 'test_post_and_cap', surfaceMaterial: 'stone' },
    ]);
    const built = buildStageSceneGraph({ theme, stage, shapes });
    const meshes = meshesOf(built.propGroups.get('post'));

    expect(meshes).toHaveLength(2);
    expect(meshes[0]?.geometry).toBeInstanceOf(THREE.BoxGeometry);
    expect(meshes[1]?.geometry).toBeInstanceOf(THREE.CylinderGeometry);
    expect(meshes[0]?.position.toArray()).toEqual([0, 0.5, 0]);
    expect(meshes[1]?.position.toArray()).toEqual([0, 1.1, 0]);
    expect(colorOf(meshes[0])).toBe(resolveSurfaceMaterialHex('stone', theme));
    expect(colorOf(meshes[1])).toBe(resolveSurfaceMaterialHex('metal', theme));
    for (const mesh of meshes) {
      expect(resolveSemanticIdFromObject(mesh)).toBe('space_shapes.prop.post');
    }
  });

  it('gives a box mesh at scale 1 the descriptor bounds', () => {
    const built = buildStageSceneGraph({
      theme,
      stage: stageWith([{ propId: 'box', kitbashId: 'test_box' }]),
      shapes,
    });
    const group = built.propGroups.get('box');
    group?.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(group ?? new THREE.Group());
    const size = bounds.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(1.2);
    expect(size.y).toBeCloseTo(2.2);
    expect(size.z).toBeCloseTo(0.14);
    expect(bounds.min.y).toBeCloseTo(0);
  });

  it('poses a portal box by its hinge yaw while drawing the entry box', () => {
    const stage = stageWith([{ propId: 'door', kitbashId: 'test_box', isPortal: true }]);
    const built = buildStageSceneGraph({ theme, stage, shapes });
    const world = createInitialWorldState({
      epochId: 'epoch_1',
      entities: {},
      props: {
        door: {
          propId: 'door',
          spaceId: 'space_shapes',
          waypointId: 'wp_1',
          state: {},
          portalState: 'open',
        },
      },
    });
    const frame = new RenderFrameBuilder().buildFrame({
      worldState: world,
      theme,
      stage,
      characterVisuals: [],
    });
    applyRenderFrameToScene(built, frame, theme);

    const door = built.propGroups.get('door');
    expect(door?.rotation.y).toBeCloseTo(Math.PI * 0.5);
    const [leaf] = meshesOf(door);
    expect((leaf?.geometry as THREE.BoxGeometry).parameters).toMatchObject({
      width: 1.2,
      height: 2.2,
      depth: 0.14,
    });
  });

  it('throws naming the stage, prop and kitbashId when a shape is missing', () => {
    const stage = stageWith([
      { propId: 'box', kitbashId: 'test_box' },
      { propId: 'ghost', kitbashId: 'missing_shape' },
    ]);
    let built: unknown = 'unset';
    expect(() => {
      built = buildStageSceneGraph({ theme, stage, shapes });
    }).toThrow("Stage 'stage_shapes' prop 'ghost' names unknown kitbashId 'missing_shape'");
    expect(built).toBe('unset');
  });

  it('draws the proving door and crate as the boxes they were before shapes existed', () => {
    const built = buildStageSceneGraph({
      theme,
      stage: stageWith([
        { propId: 'door', kitbashId: 'oak_portal_door', isPortal: true },
        { propId: 'crate', kitbashId: 'crate_prop' },
      ]),
      shapes: STARTER_HOLD_SHAPES,
    });
    const wood = resolveSurfaceMaterialHex('wood', theme);

    const doorMeshes = meshesOf(built.propGroups.get('door'));
    expect(doorMeshes).toHaveLength(1);
    expect((doorMeshes[0]?.geometry as THREE.BoxGeometry).parameters).toMatchObject({
      width: 1.2,
      height: 2.2,
      depth: 0.14,
    });
    // The leaf is offset from the group origin, which is its hinge at one leaf edge.
    expect(doorMeshes[0]?.position.toArray()).toEqual([0.6, 1.1, 0]);
    expect(colorOf(doorMeshes[0])).toBe(wood);

    const crateMeshes = meshesOf(built.propGroups.get('crate'));
    expect(crateMeshes).toHaveLength(1);
    expect((crateMeshes[0]?.geometry as THREE.BoxGeometry).parameters).toMatchObject({
      width: 0.9,
      height: 0.9,
      depth: 0.9,
    });
    expect(crateMeshes[0]?.position.toArray()).toEqual([0, 0.45, 0]);
    expect(colorOf(crateMeshes[0])).toBe(wood);
  });
});
