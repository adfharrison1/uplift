import { describe, expect, it } from 'vitest';
import { hashWorldState } from '../../../src/domain/persistence/hashWorldState.js';
import {
  DIRECT_BODY_RADIUS_METERS,
  DIRECT_MAX_INTEGRATION_SECONDS,
  normalizeAngleRadians,
  type DirectBlocker,
  type DirectFloorBounds,
  type DirectGeometry,
  type DirectRectangleBlocker,
} from '../../../src/domain/simulation/DirectLocomotion.js';
import { stepKinematics } from '../../../src/domain/simulation/KinematicsEngine.js';
import type {
  EntitySimulationState,
  PropSimulationState,
  WorldState,
} from '../../../src/domain/simulation/WorldState.js';
import { makeWorldEntity, makeWorldState } from '../../support/makeWorldState.js';

const OPEN_FLOOR = {
  minX: -20,
  maxX: 20,
  minZ: -20,
  maxZ: 20,
} as const;

function directEntity(
  entityId: string,
  overrides: Partial<EntitySimulationState> = {},
): EntitySimulationState {
  return makeWorldEntity(entityId, {
    locomotionMode: 'direct',
    directSteer: [1, 0],
    ...overrides,
  });
}

function geometry(
  blockers: ReadonlyArray<DirectBlocker> = [],
  floor: DirectFloorBounds = OPEN_FLOOR,
  spaceId = 'space_alpha',
): DirectGeometry {
  return new Map([[spaceId, { floor, blockers }]]);
}

function directState(
  overrides: Partial<EntitySimulationState> = {},
  otherEntities: Readonly<Record<string, EntitySimulationState>> = {},
  props: Readonly<Record<string, PropSimulationState>> = {},
): WorldState {
  return makeWorldState({
    entities: {
      direct_body: directEntity('direct_body', overrides),
      ...otherEntities,
    },
    props,
  });
}

function stepDirect(
  state: WorldState,
  dtSeconds: number,
  directGeometry: DirectGeometry = geometry(),
  spaceKinds?: ReadonlyMap<string, 'outdoor_area' | 'indoor_room' | 'off_stage_region'>,
) {
  return stepKinematics(state, dtSeconds, spaceKinds, { directGeometry });
}

function positionOf(state: WorldState): readonly [number, number, number] {
  return state.entities['direct_body']?.position ?? [0, 0, 0];
}

function rectangleClearance(
  point: readonly [number, number],
  blocker: DirectRectangleBlocker,
): number {
  const dx = point[0] - blocker.position[0];
  const dz = point[1] - blocker.position[1];
  const cosYaw = Math.cos(blocker.yawRadians);
  const sinYaw = Math.sin(blocker.yawRadians);
  const localX = cosYaw * dx - sinYaw * dz - blocker.offset[0];
  const localZ = sinYaw * dx + cosYaw * dz - blocker.offset[1];
  const qx = Math.abs(localX) - blocker.halfExtents[0];
  const qz = Math.abs(localZ) - blocker.halfExtents[1];
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) +
    Math.min(Math.max(qx, qz), 0) -
    DIRECT_BODY_RADIUS_METERS
  );
}

describe('direct walking and facing', () => {
  it('normalizes a large finite heading without an unbounded reduction loop', () => {
    const step = stepDirect(directState({ yawRadians: 1e20, walkSpeedMetersPerSec: 0 }), 1 / 60);
    const yaw = step.state.entities['direct_body']?.yawRadians;
    expect(yaw).toBeDefined();
    expect(yaw).toBeCloseTo(normalizeAngleRadians(1e20) + 0.1, 10);

    const leftTurn = stepDirect(
      directState({
        yawRadians: 1e20,
        directSteer: [-1, 0],
        walkSpeedMetersPerSec: 0,
      }),
      1 / 60,
    );
    expect(leftTurn.state.entities['direct_body']?.yawRadians).toBeCloseTo(
      normalizeAngleRadians(1e20) - 0.1,
      10,
    );
  });

  it('rejects a direct integration step above its bounded time budget', () => {
    expect(() => stepDirect(directState(), DIRECT_MAX_INTEGRATION_SECONDS + 1e-6)).toThrow(
      RangeError,
    );
    expect(() =>
      stepDirect(
        directState({ directSteer: undefined, portalHopCooldownSeconds: 0.2 }),
        DIRECT_MAX_INTEGRATION_SECONDS + 1e-6,
      ),
    ).toThrow(RangeError);
  });

  it('walks for 60 fixed steps at authored speed and reports the actual distance', () => {
    let state = directState();
    let reportedDistance = 0;
    for (let frame = 0; frame < 60; frame += 1) {
      const step = stepDirect(state, 1 / 60);
      state = step.state;
      reportedDistance += step.directSteps?.[0]?.distanceMeters ?? 0;
    }
    expect(positionOf(state)[0]).toBeCloseTo(1.4, 10);
    expect(positionOf(state)[1]).toBe(0);
    expect(positionOf(state)[2]).toBe(0);
    expect(reportedDistance).toBeCloseTo(1.4, 10);
  });

  it('keeps a unit diagonal at full speed and scales a half-length steer', () => {
    const diagonal = Math.SQRT1_2;
    const diagonalStep = stepDirect(directState({ directSteer: [diagonal, -diagonal] }), 1);
    expect(
      Math.hypot(positionOf(diagonalStep.state)[0], positionOf(diagonalStep.state)[2]),
    ).toBeCloseTo(1.4, 10);

    const halfStep = stepDirect(directState({ directSteer: [0.5, 0] }), 1);
    expect(positionOf(halfStep.state)[0]).toBeCloseTo(0.7, 10);
  });

  it('sub-steps a large frame instead of tunnelling through a half-metre footprint', () => {
    const blocker: DirectRectangleBlocker = {
      kind: 'rectangle',
      propId: 'prop_wall',
      position: [0.5, 0],
      offset: [0, 0],
      halfExtents: [0.25, 2],
      yawRadians: 0,
    };
    const step = stepDirect(
      directState({ position: [-0.5, 0, 0], walkSpeedMetersPerSec: 10 }),
      0.25,
      geometry([blocker]),
    );
    expect(positionOf(step.state)[0]).toBeLessThanOrEqual(0.03 + 1e-9);
    expect(positionOf(step.state)[0]).toBeGreaterThan(-0.5);

    const adversarial = stepDirect(
      directState({ position: [-0.5, 0, 0], walkSpeedMetersPerSec: 100 }),
      0.25,
      geometry([blocker]),
    );
    expect(positionOf(adversarial.state)[0]).toBeLessThanOrEqual(0.03 + 1e-9);
    expect(positionOf(adversarial.state)[0]).toBeGreaterThanOrEqual(0.03 - 1e-7);
  });

  it('turns toward travel and resolves exact reversals by increasing yaw', () => {
    const facing = stepDirect(directState({ walkSpeedMetersPerSec: 0 }), 1 / 60);
    expect(facing.state.entities['direct_body']?.yawRadians).toBeCloseTo(0.1, 10);

    const reversal = stepDirect(
      directState({ directSteer: [0, -1], walkSpeedMetersPerSec: 0, yawRadians: 0 }),
      1 / 60,
    );
    expect(reversal.state.entities['direct_body']?.yawRadians).toBeCloseTo(0.1, 10);
  });

  it('stops on release, turns with zero walk speed, and freezes while paused', () => {
    const released = stepDirect(directState({ directSteer: undefined }), 1);
    expect(positionOf(released.state)).toEqual([0, 0, 0]);
    expect(released.state.entities['direct_body']?.yawRadians).toBe(0);
    expect(released.directSteps).toBeUndefined();

    const turnOnly = stepDirect(
      directState({ directSteer: [1, 0], walkSpeedMetersPerSec: 0 }),
      1 / 60,
    );
    expect(positionOf(turnOnly.state)).toEqual([0, 0, 0]);
    expect(turnOnly.state.entities['direct_body']?.yawRadians).toBeCloseTo(0.1, 10);

    const paused = directState({ directSteer: [1, 0] });
    const pausedState = { ...paused, paused: true };
    const frozen = stepDirect(pausedState, 1);
    expect(frozen.state).toBe(pausedState);
    expect(frozen.directSteps).toBeUndefined();
  });

  it('integrates and reports a small positive steer over a small positive time slice', () => {
    const step = stepDirect(directState({ directSteer: [0.000001, 0] }), 0.000001);
    expect(positionOf(step.state)[0]).toBeGreaterThan(0);
    expect(positionOf(step.state)[0]).toBeCloseTo(1.4e-12, 20);
    expect(step.directSteps?.[0]?.distanceMeters).toBeCloseTo(1.4e-12, 20);
  });
});

describe('direct blocking and sliding', () => {
  it('stops within one sub-step of the inset floor edge and slides along it', () => {
    const floor = { minX: -4.78, maxX: 4.78, minZ: -4.78, maxZ: 4.78 } as const;
    const edge = stepDirect(directState({ position: [4.7, 2, 0] }), 1, geometry([], floor));
    expect(positionOf(edge.state)[0]).toBeLessThanOrEqual(4.78 + 1e-9);
    expect(positionOf(edge.state)[0]).toBeGreaterThanOrEqual(4.78 - 1.4 / 60 - 1e-9);
    expect(positionOf(edge.state)[1]).toBe(2);

    const slide = stepDirect(
      directState({ position: [4.78, 0, 0], directSteer: [Math.SQRT1_2, Math.SQRT1_2] }),
      1,
      geometry([], floor),
    );
    expect(positionOf(slide.state)[0]).toBe(4.78);
    expect(positionOf(slide.state)[2]).toBeCloseTo(1.4 * Math.SQRT1_2, 10);
  });

  it('projects a blocked diagonal along a footprint turned 45 degrees', () => {
    const yawRadians = Math.PI / 4;
    const blocker: DirectRectangleBlocker = {
      kind: 'rectangle',
      propId: 'prop_angle',
      position: [0, 0],
      offset: [0, 0],
      halfExtents: [2, 0.1],
      yawRadians,
    };
    const normal = [Math.SQRT1_2, Math.SQRT1_2] as const;
    const start = [normal[0] * 0.32, normal[1] * 0.32] as const;
    const step = stepDirect(
      directState({
        position: [start[0], 0, start[1]],
        directSteer: [-0.31622776601683794, -0.9486832980505138],
        walkSpeedMetersPerSec: 1,
      }),
      0.5,
      geometry([blocker]),
    );
    const end = positionOf(step.state);
    const displacement = [end[0] - start[0], end[2] - start[1]] as const;
    const faceTangent = [Math.SQRT1_2, -Math.SQRT1_2] as const;
    expect(Math.hypot(displacement[0], displacement[1])).toBeGreaterThan(0.1);
    expect(displacement[0] * faceTangent[0] + displacement[1] * faceTangent[1]).toBeGreaterThan(0);
    expect(rectangleClearance([end[0], end[2]], blocker)).toBeGreaterThanOrEqual(-1e-9);
  });

  it('keeps another embodied body at disc distance but ignores other-space and off-stage bodies', () => {
    const standing = makeWorldEntity('standing', { position: [1, 0, 0] });
    const blocked = stepDirect(directState({}, { standing }), 1);
    expect(positionOf(blocked.state)[0]).toBeLessThanOrEqual(1 - 0.44 + 1e-9);
    expect(positionOf(blocked.state)[0]).toBeGreaterThan(1 - 0.44 - 1.4 / 60 - 1e-9);

    const otherSpace = makeWorldEntity('standing', {
      spaceId: 'space_beta',
      position: [0.2, 0, 0],
    });
    const unblocked = stepDirect(directState({}, { standing: otherSpace }), 0.5);
    expect(positionOf(unblocked.state)[0]).toBeCloseTo(0.7, 10);

    const offStageBody = directState(
      { spaceId: 'space_off' },
      { standing: makeWorldEntity('standing', { spaceId: 'space_off', position: [0.2, 0, 0] }) },
    );
    const offStage = stepDirect(
      offStageBody,
      0.5,
      geometry([], OPEN_FLOOR, 'space_off'),
      new Map([['space_off', 'off_stage_region']]),
    );
    expect(positionOf(offStage.state)[0]).toBeCloseTo(0.7, 10);
  });

  it('keeps multiple direct bodies separated deterministically in head-on and crossing motion', () => {
    const alpha = directEntity('direct_alpha', {
      position: [-0.2425, 0, 0],
      directSteer: [1, 0],
    });
    const beta = directEntity('direct_beta', {
      position: [0.2425, 0, 0],
      directSteer: [-1, 0],
    });
    const forward = makeWorldState({ entities: { direct_alpha: alpha, direct_beta: beta } });
    const reversed = makeWorldState({ entities: { direct_beta: beta, direct_alpha: alpha } });
    const forwardStep = stepDirect(forward, 1 / 60);
    const reversedStep = stepDirect(reversed, 1 / 60);
    const forwardAlpha = forwardStep.state.entities['direct_alpha'];
    const forwardBeta = forwardStep.state.entities['direct_beta'];
    expect(forwardAlpha).toBeDefined();
    expect(forwardBeta).toBeDefined();
    if (forwardAlpha === undefined || forwardBeta === undefined) return;
    expect(
      Math.hypot(
        forwardAlpha.position[0] - forwardBeta.position[0],
        forwardAlpha.position[2] - forwardBeta.position[2],
      ),
    ).toBeGreaterThanOrEqual(DIRECT_BODY_RADIUS_METERS * 2 - 1e-9);
    expect(reversedStep.state.entities['direct_alpha']?.position).toEqual(forwardAlpha.position);
    expect(reversedStep.state.entities['direct_beta']?.position).toEqual(forwardBeta.position);
    expect(forwardAlpha.position).toEqual(alpha.position);
    expect(forwardBeta.position).toEqual(beta.position);
    expect(forwardAlpha.yawRadians).toBeCloseTo(0.1, 10);
    expect(forwardBeta.yawRadians).toBeCloseTo(-0.1, 10);
    expect(reversedStep.state.entities['direct_alpha']?.yawRadians).toBeCloseTo(0.1, 10);
    expect(reversedStep.state.entities['direct_beta']?.yawRadians).toBeCloseTo(-0.1, 10);
    expect(forwardStep.directSteps).toBeUndefined();
    expect(reversedStep.directSteps).toBeUndefined();

    let crossing = makeWorldState({
      entities: {
        direct_alpha: directEntity('direct_alpha', {
          position: [-0.25, 0, -0.25],
          directSteer: [Math.SQRT1_2, Math.SQRT1_2],
        }),
        direct_beta: directEntity('direct_beta', {
          position: [0.25, 0, -0.25],
          directSteer: [-Math.SQRT1_2, Math.SQRT1_2],
        }),
      },
    });
    for (let frame = 0; frame < 20; frame += 1) {
      crossing = stepDirect(crossing, 1 / 60).state;
      const crossingAlpha = crossing.entities['direct_alpha'];
      const crossingBeta = crossing.entities['direct_beta'];
      expect(crossingAlpha).toBeDefined();
      expect(crossingBeta).toBeDefined();
      if (crossingAlpha === undefined || crossingBeta === undefined) return;
      expect(
        Math.hypot(
          crossingAlpha.position[0] - crossingBeta.position[0],
          crossingAlpha.position[2] - crossingBeta.position[2],
        ),
      ).toBeGreaterThanOrEqual(DIRECT_BODY_RADIUS_METERS * 2 - 1e-9);
    }

    const fastPerpendicular = makeWorldState({
      entities: {
        direct_alpha: directEntity('direct_alpha', {
          position: [-1, 0, 0],
          directSteer: [1, 0],
          walkSpeedMetersPerSec: 120,
        }),
        direct_beta: directEntity('direct_beta', {
          position: [0, 0, -1],
          directSteer: [0, 1],
          walkSpeedMetersPerSec: 120,
        }),
      },
    });
    const fastStep = stepDirect(fastPerpendicular, 1 / 60);
    expect(fastStep.state.entities['direct_alpha']?.position).toEqual([-1, 0, 0]);
    expect(fastStep.state.entities['direct_beta']?.position).toEqual([0, 0, -1]);
    expect(fastStep.directSteps).toBeUndefined();
  });

  it('blocks against rectangle and circle footprints with body clearance', () => {
    const rectangle: DirectRectangleBlocker = {
      kind: 'rectangle',
      propId: 'prop_box',
      position: [1, 0],
      offset: [0, 0],
      halfExtents: [0.5, 0.5],
      yawRadians: 0,
    };
    const boxStep = stepDirect(directState(), 1, geometry([rectangle]));
    expect(positionOf(boxStep.state)[0]).toBeLessThanOrEqual(0.28 + 1e-9);
    expect(positionOf(boxStep.state)[0]).toBeGreaterThanOrEqual(0.28 - 1.4 / 60 - 1e-9);

    const circle: DirectBlocker = {
      kind: 'circle',
      propId: 'prop_circle',
      position: [1, 0],
      offset: [0, 0],
      radius: 0.3,
      yawRadians: 0,
    };
    const circleStep = stepDirect(directState(), 1, geometry([circle]));
    expect(positionOf(circleStep.state)[0]).toBeLessThanOrEqual(0.48 + 1e-9);
    expect(positionOf(circleStep.state)[0]).toBeGreaterThanOrEqual(0.48 - 1.4 / 60 - 1e-9);
  });

  it('uses the three.js positive-y rotation sense for offsets', () => {
    const rotated: DirectRectangleBlocker = {
      kind: 'rectangle',
      propId: 'prop_rotated',
      position: [0, 0],
      offset: [1, 0],
      halfExtents: [0.1, 0.1],
      yawRadians: Math.PI / 2,
    };
    const rotationStep = stepDirect(
      directState({ position: [0, 0, -2], directSteer: [0, 1], walkSpeedMetersPerSec: 2 }),
      1,
      geometry([rotated]),
    );
    expect(positionOf(rotationStep.state)[2]).toBeLessThanOrEqual(-1.32 + 1e-9);
    expect(positionOf(rotationStep.state)[2]).toBeGreaterThanOrEqual(-1.32 - 2 / 60 - 1e-9);
    expect(positionOf(rotationStep.state)[2]).toBeGreaterThan(-2);
  });

  it('selects and rotates an asymmetric hinged leaf for every portal state', () => {
    const hinged: DirectRectangleBlocker = {
      kind: 'rectangle',
      propId: 'prop_door',
      position: [0, 0],
      offset: [0.4, 0],
      halfExtents: [0.6, 0.1],
      yawRadians: 0,
      hingeYawByState: {
        closed: 0,
        barred: 0,
        ajar: Math.PI / 4,
        open: Math.PI / 2,
      },
    };
    const stopByState = (portalState: 'open' | 'ajar' | 'closed' | 'barred'): number => {
      const door: PropSimulationState = {
        propId: 'prop_door',
        spaceId: 'space_alpha',
        waypointId: 'wp_door',
        state: {},
        portalState,
      };
      const step = stepDirect(
        directState(
          { position: [0, 0, -2], directSteer: [0, 1], walkSpeedMetersPerSec: 2 },
          {},
          { prop_door: door },
        ),
        1,
        geometry([hinged]),
      );
      return positionOf(step.state)[2];
    };
    const closed = stopByState('closed');
    const barred = stopByState('barred');
    const ajar = stopByState('ajar');
    const open = stopByState('open');
    expect(closed).toBeCloseTo(barred, 10);
    expect(open).toBeLessThan(closed);
    expect(ajar).toBeGreaterThan(closed);
    expect(open).toBeLessThan(-1);
    expect(open).toBeGreaterThan(-2);
    expect(closed).toBeGreaterThan(-2);
  });

  it('slides obliquely around circle and body-disc blockers', () => {
    const radius = 0.3 + DIRECT_BODY_RADIUS_METERS;
    const start = [radius * Math.SQRT1_2, radius * Math.SQRT1_2] as const;
    const steer = [-0.2, -0.98] as const;
    const steerLength = Math.hypot(steer[0], steer[1]);
    const normalizedSteer = [steer[0] / steerLength, steer[1] / steerLength] as const;
    const circle: DirectBlocker = {
      kind: 'circle',
      propId: 'prop_circle',
      position: [0, 0],
      offset: [0, 0],
      radius: 0.3,
      yawRadians: 0,
    };
    const circleStep = stepDirect(
      directState({ position: [start[0], 0, start[1]], directSteer: normalizedSteer }),
      1 / 60,
      geometry([circle]),
    );
    const circleEnd = positionOf(circleStep.state);
    expect(Math.hypot(circleEnd[0] - start[0], circleEnd[2] - start[1])).toBeGreaterThan(0);
    expect(Math.hypot(circleEnd[0], circleEnd[2])).toBeGreaterThanOrEqual(radius - 1e-9);

    const discRadius = DIRECT_BODY_RADIUS_METERS * 2;
    const discStart = [discRadius * Math.SQRT1_2, discRadius * Math.SQRT1_2] as const;
    const standing = makeWorldEntity('standing', { position: [0, 0, 0] });
    const discStep = stepDirect(
      directState(
        { position: [discStart[0], 0, discStart[1]], directSteer: normalizedSteer },
        { standing },
      ),
      1 / 60,
    );
    const discEnd = positionOf(discStep.state);
    expect(Math.hypot(discEnd[0] - discStart[0], discEnd[2] - discStart[1])).toBeGreaterThan(0);
    expect(Math.hypot(discEnd[0], discEnd[2])).toBeGreaterThanOrEqual(discRadius - 1e-9);
  });
});

describe('direct escape rule and compatibility', () => {
  it('never deepens existing disc, rectangle or floor penetration and accepts an escape', () => {
    const rectangle: DirectRectangleBlocker = {
      kind: 'rectangle',
      propId: 'prop_box',
      position: [0, 0],
      offset: [0, 0],
      halfExtents: [0.5, 0.5],
      yawRadians: 0,
    };
    const standing = makeWorldEntity('standing', { position: [0, 0, 0] });
    let discReduced = false;
    let rectangleReduced = false;
    let floorReduced = false;

    for (let index = 0; index < 32; index += 1) {
      const angle = (index / 32) * Math.PI * 2;
      const steer = [Math.cos(angle), Math.sin(angle)] as const;

      const discBefore = -0.44;
      const discStep = stepDirect(directState({ directSteer: steer }, { standing }), 1 / 60);
      const discEnd = positionOf(discStep.state);
      const discAfter = Math.hypot(discEnd[0], discEnd[2]) - 0.44;
      expect(discAfter).toBeGreaterThanOrEqual(discBefore - 1e-9);
      discReduced ||= discAfter > discBefore + 1e-9;

      const rectangleBefore = rectangleClearance([0, 0], rectangle);
      const rectangleStep = stepDirect(
        directState({ directSteer: steer }),
        1 / 60,
        geometry([rectangle]),
      );
      const rectangleEnd = positionOf(rectangleStep.state);
      const rectangleAfter = rectangleClearance([rectangleEnd[0], rectangleEnd[2]], rectangle);
      expect(rectangleAfter).toBeGreaterThanOrEqual(rectangleBefore - 1e-9);
      rectangleReduced ||= rectangleAfter > rectangleBefore + 1e-9;

      const floorBefore = -0.1;
      const floorStep = stepDirect(
        directState({ position: [1.1, 0, 0], directSteer: steer }),
        1 / 60,
        geometry([], { minX: -1, maxX: 1, minZ: -1, maxZ: 1 }),
      );
      const floorEnd = positionOf(floorStep.state);
      const floorAfter = Math.min(
        floorEnd[0] + 1,
        1 - floorEnd[0],
        floorEnd[2] + 1,
        1 - floorEnd[2],
      );
      expect(floorAfter).toBeGreaterThanOrEqual(floorBefore - 1e-9);
      floorReduced ||= floorAfter > floorBefore + 1e-9;
    }

    expect(discReduced).toBe(true);
    expect(rectangleReduced).toBe(true);
    expect(floorReduced).toBe(true);
  });

  it('does not enter a footprint under alternating steers and lets a closing leaf overlap escape', () => {
    const blocker: DirectRectangleBlocker = {
      kind: 'rectangle',
      propId: 'prop_leaf',
      position: [1, 0],
      offset: [0, 0],
      halfExtents: [0.2, 0.5],
      yawRadians: 0,
    };
    let state = directState({ position: [0.57, 0, 0], directSteer: [1, 0] });
    for (let frame = 0; frame < 120; frame += 1) {
      const direction = frame % 2 === 0 ? ([1, 0.2] as const) : ([1, -0.2] as const);
      const length = Math.hypot(direction[0], direction[1]);
      const entity = state.entities['direct_body'];
      expect(entity).toBeDefined();
      if (entity === undefined) return;
      state = {
        ...state,
        entities: {
          ...state.entities,
          direct_body: { ...entity, directSteer: [direction[0] / length, direction[1] / length] },
        },
      };
      state = stepDirect(state, 1 / 60, geometry([blocker])).state;
      const position = positionOf(state);
      expect(rectangleClearance([position[0], position[2]], blocker)).toBeGreaterThanOrEqual(-1e-9);
    }

    const overlapped = stepDirect(
      directState({ position: [1, 0, 0], directSteer: [1, 0] }),
      0.5,
      geometry([blocker]),
    );
    expect(positionOf(overlapped.state)[0]).toBeGreaterThan(1);
    expect(rectangleClearance([positionOf(overlapped.state)[0], 0], blocker)).toBeGreaterThan(
      rectangleClearance([1, 0], blocker),
    );
  });

  it('does not translate without floor geometry and leaves waypoint-only results unchanged', () => {
    const noFloor = stepDirect(directState(), 1, new Map());
    expect(positionOf(noFloor.state)).toEqual([0, 0, 0]);

    const waypointState = makeWorldState({
      entities: {
        walker: makeWorldEntity('walker', {
          cognitivePhase: 'moving',
          activePath: [{ waypointId: 'wp_end', spaceId: 'space_alpha', position: [2, 0, 0] }],
        }),
      },
    });
    const baseline = stepKinematics(waypointState, 0.5);
    const withGeometry = stepKinematics(waypointState, 0.5, undefined, {
      directGeometry: geometry(),
    });
    expect(withGeometry.arrivals).toEqual(baseline.arrivals);
    expect(withGeometry.cognitiveTransitions).toEqual(baseline.cognitiveTransitions);
    expect(withGeometry.locomotionTransitions).toEqual(baseline.locomotionTransitions);
    expect(withGeometry.directSteps).toBeUndefined();
    expect(hashWorldState(withGeometry.state)).toBe(hashWorldState(baseline.state));
  });
});
