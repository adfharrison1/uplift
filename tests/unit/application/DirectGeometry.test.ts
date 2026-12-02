import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  buildDirectGeometry,
  FOOTPRINT_SLOP_METERS,
  formatPropSemanticId,
  portalHingeYawRadians,
  SHAPE_ICOSAHEDRON_DETAIL,
  SHAPE_RADIAL_SEGMENTS,
  ShapeLibrarySchema,
  type ShapePart,
  type StagePropVisualBlueprint,
} from '../../../src/application/index.js';
import { stepKinematics, type DirectBlocker } from '../../../src/domain/index.js';
import { makeRegistry } from '../../support/makeRegistry.js';
import { makeStageBlueprint } from '../../support/makeStageBlueprint.js';
import { makeWorldEntity, makeWorldState } from '../../support/makeWorldState.js';

const box: ShapePart = { primitive: 'box', width: 0.9, height: 1, depth: 0.9, offset: [0, 0, 0] };
function build(parts: readonly ShapePart[] = [box], prop: Partial<StagePropVisualBlueprint> = {}) {
  const stage = makeStageBlueprint('space_alpha', {
    footprint: { widthMeters: 12, depthMeters: 10, heightMeters: 6 },
    props: [
      {
        propId: 'prop_crate',
        semanticId: formatPropSemanticId('space_alpha', 'prop_crate'),
        kitbashId: 'crate',
        position: [2, 0, 3],
        ...prop,
      },
    ],
  });
  const shapes = ShapeLibrarySchema.parse({ crate: { surface: 'wood', parts } });
  const spaces = makeRegistry().getAllSpaces();
  return {
    stage,
    shapes,
    spaces,
    result: buildDirectGeometry({ stages: new Map([['space_alpha', stage]]), shapes, spaces }),
  };
}
function onlyBlocker(blockers: readonly DirectBlocker[] | undefined): DirectBlocker {
  const blocker = blockers?.[0];
  if (blocker === undefined) throw new Error('missing blocker');
  return blocker;
}

describe('direct geometry from stage shapes', () => {
  it('rejects a mismatched stage key or an unregistered space before returning geometry', () => {
    const { stage, shapes, spaces } = build();
    expect(() =>
      buildDirectGeometry({ stages: new Map([['space_beta', stage]]), shapes, spaces }),
    ).toThrow(/matching registered space 'space_beta'/);
    expect(() =>
      buildDirectGeometry({ stages: new Map([['space_alpha', stage]]), shapes, spaces: [] }),
    ).toThrow(/matching registered space 'space_alpha'/);
    expect(buildDirectGeometry({ stages: new Map(), shapes, spaces }).spaces.size).toBe(0);
  });
  it('insets a 12 by 10 floor about the waypoint bounding-box centre in world coordinates', () => {
    const { stage, shapes, spaces } = build();
    const shifted = spaces.map((space) =>
      space.id === 'space_alpha'
        ? {
            ...space,
            waypoints: [
              { id: 'wp_low', position: [10, 7, 20] as const },
              { id: 'wp_mid', position: [10, 0, 20] as const },
              { id: 'wp_high', position: [14, -2, 26] as const },
            ],
          }
        : space,
    );
    const result = buildDirectGeometry({
      stages: new Map([['space_alpha', stage]]),
      shapes,
      spaces: shifted,
    });
    const floor = result.spaces.get('space_alpha')?.floor;
    expect(floor?.minX).toBeCloseTo(12 - 5.78);
    expect(floor?.maxX).toBeCloseTo(12 + 5.78);
    expect(floor?.minZ).toBeCloseTo(23 - 4.78);
    expect(floor?.maxZ).toBeCloseTo(23 + 4.78);
    expect(result.spaces.has('space_beta')).toBe(false);
  });

  it('makes a 0.48 m half-extent box, preserving inputs and omitting non-portal hinge data', () => {
    const { result, stage, shapes } = build();
    expect(onlyBlocker(result.spaces.get('space_alpha')?.blockers)).toEqual({
      kind: 'rectangle',
      propId: 'prop_crate',
      position: [2, 3],
      offset: [0, 0],
      yawRadians: 0,
      halfExtents: [0.48, 0.48],
    });
    expect(stage.props[0]?.scale).toEqual([1, 1, 1]);
    expect(shapes['crate']?.parts).toEqual([box]);
    expect(result.portalSides).toEqual([]);
  });

  it('matches scaled, offset and rotated mesh corners, including hinge rotation about the pivot', () => {
    const part: ShapePart = { ...box, width: 1.2, depth: 0.3, offset: [0.7, 8, -0.4] };
    const { result } = build([part], { yawRadians: 0.63, scale: [2, 3, 0.5], isPortal: true });
    const blocker = onlyBlocker(result.spaces.get('space_alpha')?.blockers);
    if (blocker.kind !== 'rectangle') throw new Error('expected rectangle');
    expect(blocker.position).toEqual([2, 3]);
    expect(blocker.yawRadians).toBe(0.63);
    expect(blocker.offset).toEqual([1.4, -0.2]);
    expect(blocker.halfExtents).toEqual([1.23, 0.105]);
    for (const state of ['open', 'ajar', 'closed', 'barred'] as const) {
      const hinge = blocker.hingeYawByState?.[state];
      expect(hinge).toBe(portalHingeYawRadians(state));
      const yaw = blocker.yawRadians + (hinge ?? 0);
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(2, 0, 3),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
        new THREE.Vector3(2, 3, 0.5),
      );
      for (const x of [-0.6, 0.6])
        for (const z of [-0.15, 0.15]) {
          const vertex = new THREE.Vector3(x + 0.7, 8, z - 0.4).applyMatrix4(matrix);
          const local = vertex
            .clone()
            .sub(new THREE.Vector3(2, 0, 3))
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
          expect(Math.abs(local.x - blocker.offset[0])).toBeCloseTo(
            blocker.halfExtents[0] - FOOTPRINT_SLOP_METERS,
          );
          expect(Math.abs(local.z - blocker.offset[1])).toBeCloseTo(
            blocker.halfExtents[1] - FOOTPRINT_SLOP_METERS,
          );
        }
    }
  });

  it.each(['cylinder', 'cone', 'icosahedron'] as const)(
    'contains every %s mesh vertex at contract tessellation and nonuniform scale',
    (primitive) => {
      const part: ShapePart =
        primitive === 'cylinder'
          ? { primitive, radiusTop: 0.3, radiusBottom: 0.7, height: 2, offset: [0.2, 1, -0.4] }
          : primitive === 'cone'
            ? { primitive, radius: 0.7, height: 2, offset: [0.2, 1, -0.4] }
            : { primitive, radius: 0.7, offset: [0.2, 1, -0.4] };
      const { result } = build([part], { scale: [0.5, 3, 2], yawRadians: 0.8 });
      const blocker = onlyBlocker(result.spaces.get('space_alpha')?.blockers);
      if (blocker.kind !== 'circle') throw new Error('expected circle');
      expect(blocker.radius).toBeCloseTo(1.43);
      expect(blocker.offset).toEqual([0.1, -0.8]);
      const mesh =
        primitive === 'cylinder'
          ? new THREE.CylinderGeometry(0.3, 0.7, 2, SHAPE_RADIAL_SEGMENTS)
          : primitive === 'cone'
            ? new THREE.ConeGeometry(0.7, 2, SHAPE_RADIAL_SEGMENTS)
            : new THREE.IcosahedronGeometry(0.7, SHAPE_ICOSAHEDRON_DETAIL);
      try {
        const vertices = mesh.getAttribute('position');
        const centre = new THREE.Vector3(blocker.offset[0], 0, blocker.offset[1])
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.8)
          .add(new THREE.Vector3(2, 0, 3));
        for (let index = 0; index < vertices.count; index++) {
          const point = new THREE.Vector3(
            vertices.getX(index) + 0.2,
            vertices.getY(index) + 1,
            vertices.getZ(index) - 0.4,
          )
            .multiply(new THREE.Vector3(0.5, 3, 2))
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.8)
            .add(new THREE.Vector3(2, 0, 3));
          expect(Math.hypot(point.x - centre.x, point.z - centre.z)).toBeLessThanOrEqual(
            blocker.radius + 1e-7,
          );
        }
      } finally {
        mesh.dispose();
      }
    },
  );

  it('feeds the union of every part into real direct kinematics while leaving the gap clear', () => {
    const { result } = build(
      [
        { ...box, offset: [-1, 0, 0] },
        { ...box, offset: [1, 0, 0] },
      ],
      { position: [0, 0, 0] },
    );
    expect(result.spaces.get('space_alpha')?.blockers).toHaveLength(2);
    for (const x of [-1, 0, 1]) {
      let state = makeWorldState({
        entities: {
          walker: makeWorldEntity('walker', {
            locomotionMode: 'direct',
            directSteer: [0, 1],
            position: [x, 0, -2],
          }),
        },
      });
      for (let i = 0; i < 120; i++)
        state = stepKinematics(state, 1 / 60, undefined, { directGeometry: result.spaces }).state;
      const z = state.entities['walker']?.position[2] ?? -2;
      if (x === 0) expect(z).toBeCloseTo(0.8);
      else {
        expect(z).toBeCloseTo(-0.7);
        expect(z).toBeGreaterThan(-0.71);
      }
    }
  });

  it.each([0, Math.PI / 2, Math.PI, -0.7])(
    'uses local minus-Z for portal direction at yaw %s',
    (yawRadians) => {
      const { result } = build([box], { isPortal: true, yawRadians });
      const side = result.portalSides[0];
      const expected = new THREE.Vector3(0, 0, -1).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yawRadians,
      );
      expect(side).toMatchObject({ propId: 'prop_crate', spaceId: 'space_alpha' });
      expect(side?.crossing[0]).toBeCloseTo(expected.x);
      expect(side?.crossing[1]).toBeCloseTo(expected.z);
    },
  );

  it('reports an unresolved prop by stage/prop/shape and continues building valid props', () => {
    const { stage, shapes, spaces } = build();
    const missing = {
      ...stage,
      props: [
        ...stage.props,
        {
          ...stage.props[0],
          propId: 'missing',
          kitbashId: 'absent',
          semanticId: formatPropSemanticId('space_alpha', 'missing'),
          position: [0, 0, 0] as const,
          yawRadians: 0,
          scale: [1, 1, 1] as const,
          isPortal: false,
        },
      ],
    };
    const result = buildDirectGeometry({
      stages: new Map([['space_alpha', missing]]),
      shapes,
      spaces,
    });
    expect(result.warnings).toEqual([
      { stageId: stage.stageId, propId: 'missing', kitbashId: 'absent' },
    ]);
    expect(result.spaces.get('space_alpha')?.blockers).toHaveLength(1);
  });
});
