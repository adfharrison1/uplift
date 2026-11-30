import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CharacterVisualBlueprintSchema,
  EpochVisualThemeSchema,
  type RenderFrame,
  RenderFrameBuilder,
  type StageSceneBlueprint,
  StageSceneBlueprintSchema,
} from '../../../src/application/index.js';
import { createInitialWorldState, type EntitySimulationState } from '../../../src/domain/index.js';
import {
  applyRenderFrameToScene,
  buildStageSceneGraph,
  disposeSceneGraph,
} from '../../../src/interfaces/three/ChiaroscuroStageRenderer.js';
import { computeChiaroscuroColor } from '../../../src/interfaces/three/StageKitbashBuilders.js';
import { createStageResourceCache } from '../../../src/interfaces/three/StageResourceCache.js';
import { makeShapeLibrary } from '../../support/makeShapeLibrary.js';

const theme = EpochVisualThemeSchema.parse({
  id: 'theme_bodies',
  epochId: 'epoch_1',
  name: 'Bodies Test',
  stoneColorHex: '#4a525d',
  mudColorHex: '#3b3228',
  ironColorHex: '#2c3137',
  woodColorHex: '#523d2b',
});

const stage: StageSceneBlueprint = StageSceneBlueprintSchema.parse({
  stageId: 'stage_yard',
  spaceId: 'space_yard',
  themeId: theme.id,
  footprint: { widthMeters: 12, depthMeters: 10, heightMeters: 4.5 },
  floorSemanticId: 'space_yard.floor',
  wallSegments: [
    { segmentId: 'seg_01', compass: 'north', semanticId: 'space_yard.wall.north.seg_01' },
  ],
  props: [],
  cameraVolumes: [
    {
      id: 'vol_yard',
      spaceId: 'space_yard',
      boundsMin: [-6, 0, -5],
      boundsMax: [6, 4.5, 5],
      offset: [0, 6, 8],
    },
  ],
});

const visuals = ['char_walker', 'char_idle'].map((characterId) =>
  CharacterVisualBlueprintSchema.parse({
    characterId,
    lineageId: `lineage_${characterId}`,
    primaryColorHex: '#3a404a',
    accentColorHex: '#7a684b',
  }),
);

function entity(entityId: string, spaceId: string, x: number): EntitySimulationState {
  return {
    entityId,
    lineageId: `lineage_${entityId}`,
    spaceId,
    waypointId: 'wp_1',
    position: [x, 0, 0],
    yawRadians: 0,
    walkSpeedMetersPerSec: 1.4,
    yawSpeedRadiansPerSec: 6,
    cognitivePhase: 'idle',
    phaseRemainingSeconds: 0,
    pendingDwellSeconds: 0,
    pendingCooldownSeconds: 0,
    requiresExternalTrigger: false,
    activePath: [],
    drives: { duty: 0.4 },
    emergencyVice: 'duty',
    inertiaPillars: [],
    pendingStimuli: [],
  };
}

/** A frame for the yard with the walker in `walkerSpace` and the idle character elsewhere. */
function frameWith(
  walkerSpace: string,
  overrides: {
    readonly hovered?: string;
    readonly selected?: string;
    readonly desaturation?: number;
    readonly x?: number;
  } = {},
): RenderFrame {
  const frame = new RenderFrameBuilder().buildFrame({
    worldState: createInitialWorldState({
      epochId: 'epoch_1',
      entities: {
        char_walker: entity('char_walker', walkerSpace, overrides.x ?? 1),
        char_idle: entity('char_idle', 'space_chambers', 0),
      },
      props: {},
    }),
    theme,
    stage,
    characterVisuals: visuals,
  });
  return {
    ...frame,
    effectiveDesaturation: overrides.desaturation ?? frame.effectiveDesaturation,
    domMirror: {
      ...frame.domMirror,
      hoveredSemanticId: overrides.hovered ?? null,
      selectedSemanticId: overrides.selected ?? null,
    },
  };
}

function build() {
  return buildStageSceneGraph({
    theme,
    stage,
    shapes: makeShapeLibrary(),
    characterVisuals: visuals,
    resources: createStageResourceCache(),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('pose-driven bodies', () => {
  it('builds no body up front and only the posed body on the first frame', () => {
    const built = build();
    expect(built.entityGroups.size).toBe(0);
    applyRenderFrameToScene(built, frameWith('space_yard'), theme);
    expect([...built.entityGroups.keys()]).toEqual(['char_walker']);
    expect(built.semanticIndex.has('npc.char_walker.part.torso')).toBe(true);
    expect(built.semanticIndex.has('npc.char_idle.part.torso')).toBe(false);
  });

  it('detaches a departing body without disposing anything, and reuses its group on return', () => {
    const built = build();
    applyRenderFrameToScene(built, frameWith('space_yard'), theme);
    const group = built.entityGroups.get('char_walker');
    const torso = built.semanticIndex.get('npc.char_walker.part.torso');
    if (!(torso instanceof THREE.Mesh) || group === undefined) {
      throw new Error('Expected an attached walker');
    }
    const floor = built.semanticIndex.get('space_yard.floor') as THREE.Mesh;
    const disposals = [
      vi.spyOn(torso.geometry, 'dispose'),
      vi.spyOn(torso.material as THREE.Material, 'dispose'),
      vi.spyOn(floor.geometry, 'dispose'),
      vi.spyOn(floor.material as THREE.Material, 'dispose'),
    ];

    applyRenderFrameToScene(built, frameWith('space_chambers'), theme);
    expect(built.entityGroups.has('char_walker')).toBe(false);
    expect(group.parent).toBeNull();
    expect(built.semanticIndex.has('npc.char_walker.part.torso')).toBe(false);
    expect(built.semanticIndex.get('space_yard.floor')).toBe(floor);
    for (const dispose of disposals) {
      expect(dispose).not.toHaveBeenCalled();
    }

    applyRenderFrameToScene(built, frameWith('space_yard', { x: 3 }), theme);
    expect(built.entityGroups.get('char_walker')).toBe(group);
    expect(group.parent).toBe(built.stageRoot);
    expect(group.position.x).toBeCloseTo(3);
    expect(built.semanticIndex.get('npc.char_walker.part.torso')).toBe(torso);
  });

  it('colours a body first appearing in lab desaturation like the rest of the stage', () => {
    const built = build();
    applyRenderFrameToScene(built, frameWith('space_chambers', { desaturation: 0.85 }), theme);
    applyRenderFrameToScene(built, frameWith('space_yard', { desaturation: 0.85 }), theme);
    const group = built.entityGroups.get('char_walker');
    let checked = 0;
    group?.traverse((object) => {
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshToonMaterial) {
        const material = object.material;
        const expected = computeChiaroscuroColor(
          material.userData['baseHex'] as string,
          theme,
          0.85,
          material.userData['extraGrime'] as number,
        );
        expect(material.color.getHex()).toBe(expected.getHex());
        checked += 1;
      }
    });
    expect(checked).toBeGreaterThan(0);
  });

  it('highlights a body that attaches while hovered', () => {
    const built = build();
    const hovered = 'npc.char_walker.part.torso';
    applyRenderFrameToScene(built, frameWith('space_chambers', { hovered }), theme);
    applyRenderFrameToScene(built, frameWith('space_yard', { hovered }), theme);
    const torso = built.semanticIndex.get(hovered);
    if (!(torso instanceof THREE.Mesh) || !(torso.material instanceof THREE.MeshToonMaterial)) {
      throw new Error('Expected the walker torso');
    }
    expect(torso.material.emissive.getHex()).toBe(0xc4a574);
    expect(torso.material.emissiveIntensity).toBeCloseTo(0.2);
  });

  it('highlights a body that attaches while selected', () => {
    const built = build();
    const selected = 'npc.char_walker.part.head';
    applyRenderFrameToScene(built, frameWith('space_chambers', { selected }), theme);
    applyRenderFrameToScene(built, frameWith('space_yard', { selected }), theme);
    const head = built.semanticIndex.get(selected);
    if (!(head instanceof THREE.Mesh) || !(head.material instanceof THREE.MeshToonMaterial)) {
      throw new Error('Expected the walker head');
    }
    expect(head.material.emissive.getHex()).toBe(0x4fd2ff);
    expect(head.material.emissiveIntensity).toBeCloseTo(0.35);
  });

  it('restores the highlight on a detached body when the selection clears, and re-highlights on return', () => {
    const built = build();
    const selected = 'npc.char_walker.part.head';
    applyRenderFrameToScene(built, frameWith('space_yard', { selected }), theme);
    const head = built.semanticIndex.get(selected);
    if (!(head instanceof THREE.Mesh)) {
      throw new Error('Expected the walker head');
    }
    applyRenderFrameToScene(built, frameWith('space_chambers', { selected }), theme);
    applyRenderFrameToScene(built, frameWith('space_chambers'), theme);
    expect((head.material as THREE.MeshToonMaterial).emissive.getHex()).not.toBe(0x4fd2ff);
    applyRenderFrameToScene(built, frameWith('space_yard', { selected }), theme);
    expect((head.material as THREE.MeshToonMaterial).emissive.getHex()).toBe(0x4fd2ff);
  });

  it('never overwrites or deletes a stage entry that shares a body id', () => {
    const built = build();
    const stageOwned = new THREE.Object3D();
    (built.semanticIndex as Map<string, THREE.Object3D>).set(
      'npc.char_walker.part.torso',
      stageOwned,
    );
    applyRenderFrameToScene(built, frameWith('space_yard'), theme);
    expect(built.semanticIndex.get('npc.char_walker.part.torso')).toBe(stageOwned);
    expect(built.semanticIndex.has('npc.char_walker.part.head')).toBe(true);
    applyRenderFrameToScene(built, frameWith('space_chambers'), theme);
    expect(built.semanticIndex.get('npc.char_walker.part.torso')).toBe(stageOwned);
    expect(built.semanticIndex.has('npc.char_walker.part.head')).toBe(false);
  });

  it('builds no body for a released graph', () => {
    const built = build();
    disposeSceneGraph(built.scene);
    applyRenderFrameToScene(built, frameWith('space_yard'), theme);
    expect(built.entityGroups.size).toBe(0);
    expect(built.semanticIndex.has('npc.char_walker.part.torso')).toBe(false);
  });

  it('fails a throwing body build once and keeps applying later frames to the stage', () => {
    const broken = {
      ...visuals[0],
      get heightScale(): number {
        throw new Error('broken visual');
      },
    } as unknown as (typeof visuals)[number];
    const built = buildStageSceneGraph({
      theme,
      stage,
      shapes: makeShapeLibrary(),
      characterVisuals: [broken],
    });
    expect(() => applyRenderFrameToScene(built, frameWith('space_yard'), theme)).toThrow(
      'broken visual',
    );
    const later = frameWith('space_yard');
    expect(() => applyRenderFrameToScene(built, later, theme)).not.toThrow();
    expect(built.entityGroups.size).toBe(0);
    expect(built.camera.position.toArray()).toEqual([...later.camera.position]);
    expect(built.semanticIndex.has('space_yard.floor')).toBe(true);
  });
});
