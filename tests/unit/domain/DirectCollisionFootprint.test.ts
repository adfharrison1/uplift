import { describe, expect, it } from 'vitest';
import {
  DIRECT_BODY_RADIUS_METERS,
  DIRECT_MAX_SUBSTEP_SECONDS,
  placeCollisionFootprint,
  type DirectBlocker,
  type DirectCircleBlocker,
  type DirectGeometry,
  type DirectGroundPoint,
  type DirectRectangleBlocker,
  type PlacedCollisionFootprint,
} from '../../../src/domain/index.js';
import { stepKinematics } from '../../../src/domain/simulation/KinematicsEngine.js';
import type { PropSimulationState, WorldState } from '../../../src/domain/simulation/WorldState.js';
import { makeWorldEntity, makeWorldState } from '../../support/makeWorldState.js';

// A slow walk keeps the contact window (one sub-step) far below the 0.03 m footprint slop.
const WALK_SPEED = 0.1;
const SUB_STEP_METERS = WALK_SPEED * DIRECT_MAX_SUBSTEP_SECONDS;
const PORTAL_STATES = ['open', 'ajar', 'closed', 'barred'] as const;

const HINGED_LEAF: DirectRectangleBlocker = {
  kind: 'rectangle',
  propId: 'prop_door',
  position: [1, -2],
  offset: [0.4, 0],
  halfExtents: [0.53, 0.08],
  yawRadians: 0.3,
  hingeYawByState: { closed: 0, barred: 0, ajar: Math.PI / 4, open: Math.PI / 2 },
};

function doorProps(
  portalState: (typeof PORTAL_STATES)[number],
): Readonly<Record<string, PropSimulationState>> {
  return {
    prop_door: {
      propId: 'prop_door',
      spaceId: 'space_alpha',
      waypointId: 'wp_door',
      state: {},
      portalState,
    },
  };
}

/** Independent signed distance from a placed footprint, without body radius. */
function signedDistance(point: DirectGroundPoint, placed: PlacedCollisionFootprint): number {
  const dx = point[0] - placed.center[0];
  const dz = point[1] - placed.center[1];
  if (placed.kind === 'circle') return Math.hypot(dx, dz) - placed.radius;
  const cosYaw = Math.cos(placed.yawRadians);
  const sinYaw = Math.sin(placed.yawRadians);
  const qx = Math.abs(cosYaw * dx - sinYaw * dz) - placed.halfExtents[0];
  const qz = Math.abs(sinYaw * dx + cosYaw * dz) - placed.halfExtents[1];
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}

/** Walks a direct body along `direction` from `start` until it stops, and returns its XZ. */
function walkUntilStopped(
  start: DirectGroundPoint,
  direction: DirectGroundPoint,
  blocker: DirectBlocker,
  props: Readonly<Record<string, PropSimulationState>>,
): DirectGroundPoint {
  const geometry: DirectGeometry = new Map([
    ['space_alpha', { floor: { minX: -20, maxX: 20, minZ: -20, maxZ: 20 }, blockers: [blocker] }],
  ]);
  let state: WorldState = makeWorldState({
    entities: {
      direct_body: makeWorldEntity('direct_body', {
        locomotionMode: 'direct',
        directSteer: direction,
        position: [start[0], 0, start[1]],
        walkSpeedMetersPerSec: WALK_SPEED,
      }),
    },
    props,
  });
  for (let second = 0; second < 20; second += 1) {
    state = stepKinematics(state, 1, undefined, { directGeometry: geometry }).state;
  }
  const position = state.entities['direct_body']?.position ?? [Number.NaN, 0, Number.NaN];
  return [position[0], position[2]];
}

describe('placeCollisionFootprint', () => {
  it('places a rectangle with offset and yaw, keeping the stored extents', () => {
    const blocker: DirectRectangleBlocker = {
      kind: 'rectangle',
      propId: 'prop_crate',
      position: [1, 2],
      offset: [0.5, 0],
      halfExtents: [0.48, 0.28],
      yawRadians: Math.PI / 2,
    };
    const placed = placeCollisionFootprint(blocker, {});
    expect(placed.kind).toBe('rectangle');
    expect(placed.center[0]).toBeCloseTo(1, 12);
    expect(placed.center[1]).toBeCloseTo(1.5, 12);
    expect(placed.yawRadians).toBe(Math.PI / 2);
    // Slop is part of the stored extents, so the placed shape counts it exactly once.
    expect(placed.kind === 'rectangle' && placed.halfExtents).toBe(blocker.halfExtents);
  });

  it('places a circle with offset and yaw without inflating it by the body radius', () => {
    const blocker: DirectCircleBlocker = {
      kind: 'circle',
      propId: 'prop_barrel',
      position: [-3, 4],
      offset: [0, 1],
      radius: 0.33,
      yawRadians: Math.PI,
    };
    const placed = placeCollisionFootprint(blocker, {});
    expect(placed).toMatchObject({ kind: 'circle', radius: 0.33 });
    expect(placed.kind === 'circle' && placed.radius).not.toBe(0.33 + DIRECT_BODY_RADIUS_METERS);
    expect(placed.center[0]).toBeCloseTo(-3, 12);
    expect(placed.center[1]).toBeCloseTo(3, 12);
  });

  it('rotates a door leaf by the hinge angle of each portal state', () => {
    for (const portalState of PORTAL_STATES) {
      const hinge = HINGED_LEAF.hingeYawByState?.[portalState] ?? Number.NaN;
      const yaw = HINGED_LEAF.yawRadians + hinge;
      const placed = placeCollisionFootprint(HINGED_LEAF, doorProps(portalState));
      expect(placed.yawRadians).toBeCloseTo(yaw, 12);
      expect(placed.center[0]).toBeCloseTo(1 + 0.4 * Math.cos(yaw), 12);
      expect(placed.center[1]).toBeCloseTo(-2 - 0.4 * Math.sin(yaw), 12);
    }
    expect(placeCollisionFootprint(HINGED_LEAF, {}).yawRadians).toBe(HINGED_LEAF.yawRadians);
  });

  it('matches where a direct body stops for every hinge state and for a circle', () => {
    const cases: ReadonlyArray<
      readonly [DirectBlocker, Readonly<Record<string, PropSimulationState>>]
    > = [
      ...PORTAL_STATES.map((state) => [HINGED_LEAF, doorProps(state)] as const),
      [
        {
          kind: 'circle',
          propId: 'prop_barrel',
          position: [2, 1],
          offset: [0.3, 0],
          radius: 0.33,
          yawRadians: 0.7,
        },
        {},
      ],
    ];
    for (const [blocker, props] of cases) {
      const placed = placeCollisionFootprint(blocker, props);
      // Approach along the placed shape's local +X face normal, through its centre.
      const normal: DirectGroundPoint = [Math.cos(placed.yawRadians), -Math.sin(placed.yawRadians)];
      const start: DirectGroundPoint = [
        placed.center[0] + normal[0] * 1.5,
        placed.center[1] + normal[1] * 1.5,
      ];
      const stop = walkUntilStopped(start, [-normal[0], -normal[1]], blocker, props);
      const clearance = signedDistance(stop, placed);
      expect(clearance).toBeGreaterThanOrEqual(DIRECT_BODY_RADIUS_METERS - 1e-9);
      expect(clearance).toBeLessThanOrEqual(DIRECT_BODY_RADIUS_METERS + SUB_STEP_METERS + 1e-9);
    }
  });
});
