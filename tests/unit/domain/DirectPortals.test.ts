import { describe, expect, it } from 'vitest';
import { stepKinematics } from '../../../src/domain/simulation/KinematicsEngine.js';
import type {
  PortalLink,
  DirectGeometry,
} from '../../../src/domain/simulation/DirectLocomotion.js';
import type { EntitySimulationState } from '../../../src/domain/simulation/WorldState.js';
import { makeWorldEntity, makeWorldState } from '../../support/makeWorldState.js';

const links: readonly PortalLink[] = [
  {
    propId: 'door',
    sides: [
      { spaceId: 'space_alpha', waypointId: 'near', position: [0, 0, 0], crossing: [1, 0] },
      { spaceId: 'space_beta', waypointId: 'far', position: [10, 2, 0], crossing: [-1, 0] },
    ],
  },
];
const floor = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
const geometry: DirectGeometry = new Map(
  ['space_alpha', 'space_beta'].map((id) => [id, { floor, blockers: [] }]),
);
function world(
  overrides: Partial<EntitySimulationState> = {},
  portalState: 'open' | 'ajar' | 'closed' | 'barred' = 'open',
  others: Record<string, EntitySimulationState> = {},
) {
  return makeWorldState({
    entities: {
      walker: makeWorldEntity('walker', {
        locomotionMode: 'direct',
        directSteer: [1, 0],
        yawRadians: Math.PI / 2,
        ...overrides,
      }),
      ...others,
    },
    props: {
      door: { propId: 'door', spaceId: 'space_alpha', waypointId: 'near', state: {}, portalState },
    },
  });
}
function step(
  state: ReturnType<typeof world>,
  dt = 1 / 60,
  portalLinks = links,
  directGeometry = geometry,
) {
  return stepKinematics(state, dt, undefined, { directGeometry, portalLinks });
}

describe('direct portal crossings', () => {
  it('removes an earlier refusal when a moving blocker clears a landing later in the same step', () => {
    const other = makeWorldEntity('other', {
      locomotionMode: 'direct',
      directSteer: [1, 0],
      walkSpeedMetersPerSec: 4,
      spaceId: 'space_beta',
      position: [10.25, 2, 0],
    });
    const result = step(world({ walkSpeedMetersPerSec: 0 }, 'open', { other }), 0.25);
    expect(result.portalCrossings).toHaveLength(1);
    expect(result.portalCrossingRefusals).toBeUndefined();
    expect(result.state.entities['walker']?.spaceId).toBe('space_beta');
  });
  it.each(['open', 'ajar'] as const)(
    'crosses %s in both directions, retaining input and authored landing height',
    (portalState) => {
      const before = world({}, portalState);
      const result = step(before);
      expect(result.state.entities['walker']).toMatchObject({
        spaceId: 'space_beta',
        waypointId: 'far',
        position: [10, 2, 0],
        directSteer: [1, 0],
        yawRadians: Math.PI / 2,
        portalHopCooldownSeconds: 0.4,
      });
      expect(result.portalCrossings).toEqual([
        { entityId: 'walker', propId: 'door', fromSpaceId: 'space_alpha', toSpaceId: 'space_beta' },
      ]);
      expect(result.directSteps?.[0]?.distanceMeters).toBeCloseTo(1.4 / 60);
      expect(before.entities['walker']?.spaceId).toBe('space_alpha');
      const reverse = step(
        world(
          {
            spaceId: 'space_beta',
            position: [10, 2, 0],
            directSteer: [-1, 0],
            yawRadians: -Math.PI / 2,
          },
          portalState,
        ),
      );
      expect(reverse.state.entities['walker']?.position).toEqual([0, 0, 0]);
    },
  );
  it.each(['closed', 'barred'] as const)('%s never crosses', (portalState) => {
    expect(step(world({}, portalState)).portalCrossings).toBeUndefined();
  });
  it.each([
    [0, 1],
    [-1, 0],
    [0.49, Math.sqrt(1 - 0.49 ** 2)],
  ] as const)('rejects steer outside the cone %j', (x, z) => {
    expect(step(world({ directSteer: [x, z] })).portalCrossings).toBeUndefined();
  });
  it('includes the 60 degree boundary and normalizes analog steer', () => {
    expect(step(world({ directSteer: [0.25, Math.sqrt(3) / 4] })).portalCrossings).toHaveLength(1);
  });
  it('requires proximity, a direction and a different room', () => {
    expect(step(world({ position: [-2, 0, 0] })).portalCrossings).toBeUndefined();
    const first = links[0];
    if (first === undefined) throw new Error('missing link');
    const { crossing: _crossing, ...near } = first.sides[0];
    void _crossing;
    expect(
      step(world(), 1 / 60, [{ ...first, sides: [near, first.sides[1]] }]).portalCrossings,
    ).toBeUndefined();
    expect(
      step(world(), 1 / 60, [
        { ...first, sides: [first.sides[0], { ...first.sides[1], spaceId: 'space_alpha' }] },
      ]).portalCrossings,
    ).toBeUndefined();
  });
  it('expires lockout only after 0.4 unpaused seconds, including a body with no input', () => {
    let state = step(world()).state;
    const entity = state.entities['walker'];
    if (entity === undefined) throw new Error('missing walker');
    state = {
      ...state,
      entities: { walker: { ...entity, walkSpeedMetersPerSec: 0, directSteer: [-1, 0] } },
    };
    for (let i = 0; i < 23; i++) {
      const result = step(state);
      expect(result.portalCrossings).toBeUndefined();
      state = result.state;
    }
    expect(
      step({ ...state, paused: true }, 0.2).state.entities['walker']?.portalHopCooldownSeconds,
    ).toBe(state.entities['walker']?.portalHopCooldownSeconds);
    expect(step(state).portalCrossings).toHaveLength(1);
    const idle = world({ directSteer: undefined, portalHopCooldownSeconds: 0.4 });
    expect(step(step(idle, 0.2).state, 0.2).state.entities['walker']).not.toHaveProperty(
      'portalHopCooldownSeconds',
    );
  });
  it.each([0.25, 0.5])('lands on the first clear fallback at %s metres', (fallback) => {
    const other = makeWorldEntity('other', {
      spaceId: 'space_beta',
      position: [fallback === 0.25 ? 9.8 : 10, 2, 0],
    });
    const result = step(world({}, 'open', { other }));
    expect(result.state.entities['walker']?.position).toEqual([10 + fallback, 2, 0]);
  });
  it('refuses a fully blocked landing once per integration, without teleport distance', () => {
    const other = makeWorldEntity('other', { spaceId: 'space_beta', position: [10.25, 2, 0] });
    const result = step(world({}, 'open', { other }), 0.1);
    expect(result.state.entities['walker']?.spaceId).toBe('space_alpha');
    expect(result.portalCrossingRefusals).toEqual([{ entityId: 'walker', propId: 'door' }]);
    expect(result.portalCrossings).toBeUndefined();
    expect(result.directSteps?.[0]?.distanceMeters).toBeCloseTo(0.14);
    expect(step(world(), 1 / 60, links, new Map()).portalCrossingRefusals).toHaveLength(1);
  });
  it('cannot land in a prop or outside the destination floor', () => {
    const blocked: DirectGeometry = new Map([
      ['space_alpha', { floor, blockers: [] }],
      [
        'space_beta',
        {
          floor,
          blockers: [
            {
              kind: 'circle',
              propId: 'rock',
              position: [10.25, 0],
              offset: [0, 0],
              radius: 1,
              yawRadians: 0,
            },
          ],
        },
      ],
    ]);
    expect(step(world(), 1 / 60, links, blocked).portalCrossingRefusals).toHaveLength(1);
    const outside: DirectGeometry = new Map([
      ['space_alpha', { floor, blockers: [] }],
      ['space_beta', { floor: { ...floor, maxX: 9 }, blockers: [] }],
    ]);
    expect(step(world(), 1 / 60, links, outside).portalCrossingRefusals).toHaveLength(1);
  });
});
