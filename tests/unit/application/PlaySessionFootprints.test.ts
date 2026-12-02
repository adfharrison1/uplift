import { describe, expect, it } from 'vitest';
import {
  buildDirectGeometry,
  PlaySession,
  RenderFrameBuilder,
  ShapeLibrarySchema,
} from '../../../src/application/index.js';
import { DIRECT_BODY_RADIUS_METERS } from '../../../src/domain/index.js';
import { makeStageBlueprint } from '../../support/makeStageBlueprint.js';
import { THEME, character, coordinatorFor, directDoorSession } from './PlaySessionFixtures.js';

const SHAPES = ShapeLibrarySchema.parse({
  test_pair: {
    surface: 'wood',
    parts: [
      { primitive: 'box', width: 1, height: 1, depth: 0.5, offset: [0, 0.5, 0] },
      { primitive: 'box', width: 0.4, height: 0.2, depth: 0.4, offset: [0.6, 1.2, 0] },
    ],
  },
  test_barrel: {
    surface: 'wood',
    parts: [
      { primitive: 'cylinder', radiusTop: 0.3, radiusBottom: 0.25, height: 1, offset: [0, 0.5, 0] },
    ],
  },
});

function yardSession(): PlaySession {
  const coordinator = coordinatorFor(
    {
      epochId: 'epoch_play',
      packId: 'test_footprints',
      packVersion: 1,
      imports: [],
      spaces: [
        {
          id: 'space_yard',
          name: 'Yard',
          kind: 'outdoor_area',
          earshotRadiusMeters: 12,
          surfaceMaterial: 'mud',
          acousticClass: 'open_court',
          ambientMaskLoudness: 0.2,
          connectedSpaceIds: [],
          waypoints: [
            { id: 'wp_lane', position: [0, 0, 0] },
            { id: 'wp_far', position: [4, 0, 2] },
          ],
        },
      ],
      props: [],
      characters: [character('char_walker', 'space_yard', 'wp_lane')],
    },
    'fast',
  );
  const prop = (propId: string, kitbashId: string, x: number, yaw: number) => ({
    propId,
    semanticId: `space_yard.prop.${propId}`,
    kitbashId,
    position: [x, 0, 1] as const,
    yawRadians: yaw,
  });
  return new PlaySession(coordinator, new RenderFrameBuilder(), {
    stages: new Map([
      [
        'space_yard',
        makeStageBlueprint('space_yard', {
          props: [
            prop('prop_bench', 'test_pair', 1, Math.PI / 2),
            prop('prop_barrel', 'test_barrel', 3, 0),
          ],
        }),
      ],
    ]),
    shapes: SHAPES,
    characterVisuals: [],
    theme: THEME,
    focusEntityId: 'char_walker',
  });
}

describe('PlaySession placed collision footprints', () => {
  it('lists every part with its index in prop and part order, slop counted once', () => {
    const footprints = yardSession().getPlacedCollisionFootprints('space_yard');
    expect(footprints.map((footprint) => [footprint.propId, footprint.partIndex])).toEqual([
      ['prop_bench', 0],
      ['prop_bench', 1],
      ['prop_barrel', 0],
    ]);
    const [bench, , barrel] = footprints;
    expect(bench).toMatchObject({ kind: 'rectangle', yawRadians: Math.PI / 2 });
    expect(bench?.kind === 'rectangle' && bench.halfExtents[0]).toBeCloseTo(0.53, 12);
    expect(bench?.kind === 'rectangle' && bench.halfExtents[1]).toBeCloseTo(0.28, 12);
    expect(barrel).toMatchObject({ kind: 'circle' });
    expect(barrel?.kind === 'circle' && barrel.radius).toBeCloseTo(0.33, 12);
  });

  it('includes door leaves placed at the live portal state', () => {
    const { session } = directDoorSession('closed');
    const closed = session.getPlacedCollisionFootprints('space_yard');
    expect(closed.map((footprint) => [footprint.propId, footprint.partIndex])).toEqual([
      ['prop_door', 0],
    ]);
    session.requestPortalState('prop_door', 'open');
    const open = session.getPlacedCollisionFootprints('space_yard');
    expect(open[0]?.yawRadians).not.toBeCloseTo(closed[0]?.yawRadians ?? Number.NaN, 6);
    expect(session.getNonPortalCollisionFootprints('space_yard')).toEqual([]);
  });

  it('returns copies, so changing a result cannot move live collision geometry', () => {
    const session = yardSession();
    const [first] = session.getPlacedCollisionFootprints('space_yard');
    if (first?.kind !== 'rectangle') throw new Error('expected a rectangle');
    (first.halfExtents as unknown as number[])[0] = 99;
    const floor = session.getWalkableFloor('space_yard');
    if (floor === null) throw new Error('expected a floor');
    (floor as { minX: number }).minX = 99;
    const [again] = session.getPlacedCollisionFootprints('space_yard');
    expect(again?.kind === 'rectangle' && again.halfExtents[0]).toBeCloseTo(0.53, 12);
    expect(session.getWalkableFloor('space_yard')?.minX).not.toBe(99);
  });

  it('gives an empty list and no floor for an unknown space', () => {
    const session = yardSession();
    expect(session.getPlacedCollisionFootprints('space_absent')).toEqual([]);
    expect(session.getWalkableFloor('space_absent')).toBeNull();
  });

  it('reports the walkable floor already inset by the body radius', () => {
    const session = yardSession();
    const expected = buildDirectGeometry({
      stages: new Map([['space_yard', makeStageBlueprint('space_yard')]]),
      shapes: SHAPES,
      spaces: [
        {
          id: 'space_yard',
          waypoints: [
            { id: 'wp_lane', position: [0, 0, 0] },
            { id: 'wp_far', position: [4, 0, 2] },
          ],
        },
      ],
    }).spaces.get('space_yard')?.floor;
    const floor = session.getWalkableFloor('space_yard');
    expect(floor).toEqual(expected);
    expect(floor?.maxX).toBeCloseTo(2 + 10 - DIRECT_BODY_RADIUS_METERS, 12);
  });
});
