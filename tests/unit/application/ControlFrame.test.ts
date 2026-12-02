import { describe, expect, it } from 'vitest';
import {
  controlBasis,
  createSteerLatch,
  type GroundVector,
  type PlayAction,
  steerFromHeld,
} from '../../../src/application/index.js';

function held(...actions: PlayAction[]): ReadonlySet<PlayAction> {
  return new Set(actions);
}

function expectVector(actual: GroundVector | null, expected: GroundVector): void {
  expect(actual).not.toBeNull();
  expect(actual?.[0]).toBeCloseTo(expected[0], 9);
  expect(actual?.[1]).toBeCloseTo(expected[1], 9);
}

const BASIS_0 = controlBasis(0);
const HALF = Math.SQRT1_2;

describe('control basis', () => {
  it('points forward into the picture and right to screen right at yaw 0', () => {
    expectVector(BASIS_0.forward, [0, -1]);
    expectVector(BASIS_0.right, [1, 0]);
  });

  it('turns the basis a quarter turn at yaw 90', () => {
    const basis = controlBasis(90);
    expectVector(basis.forward, [-1, 0]);
    expectVector(basis.right, [0, -1]);
  });
});

describe('steer from held actions', () => {
  it('keeps a diagonal at unit length halfway between its keys', () => {
    const { steer } = steerFromHeld(held('forward', 'right'), BASIS_0);
    expectVector(steer, [HALF, -HALF]);
    expect(Math.hypot(...(steer ?? [0, 0]))).toBeCloseTo(1, 12);
  });

  it('steers in eight compass directions on the screen at yaw 0', () => {
    const cases: ReadonlyArray<readonly [readonly PlayAction[], GroundVector]> = [
      [['forward'], [0, -1]],
      [['back'], [0, 1]],
      [['left'], [-1, 0]],
      [['right'], [1, 0]],
      [
        ['forward', 'left'],
        [-HALF, -HALF],
      ],
      [
        ['forward', 'right'],
        [HALF, -HALF],
      ],
      [
        ['back', 'left'],
        [-HALF, HALF],
      ],
      [
        ['back', 'right'],
        [HALF, HALF],
      ],
    ];
    for (const [actions, expected] of cases) {
      const result = steerFromHeld(held(...actions), BASIS_0);
      expectVector(result.steer, expected);
      expect(result).not.toHaveProperty('turn');
    }
  });

  it('cancels opposite keys with no steer', () => {
    expect(steerFromHeld(held('forward', 'back'), BASIS_0)).toEqual({ steer: null });
    expect(steerFromHeld(held('left', 'right'), BASIS_0)).toEqual({ steer: null });
  });

  it('steers sideways along the yaw-90 basis', () => {
    const basis90 = controlBasis(90);
    expectVector(steerFromHeld(held('right'), basis90).steer, basis90.right);
    expectVector(steerFromHeld(held('left'), basis90).steer, [0, 1]);
  });

  it('sums three keys', () => {
    expectVector(steerFromHeld(held('forward', 'left', 'right'), BASIS_0).steer, [0, -1]);
    expectVector(steerFromHeld(held('forward', 'back', 'right'), BASIS_0).steer, [1, 0]);
  });

  it('ignores non-move actions', () => {
    expect(steerFromHeld(held('use', 'zoom', 'pause', 'free_cam_forward'), BASIS_0)).toEqual({
      steer: null,
    });
    expectVector(steerFromHeld(held('back', 'use', 'lab'), BASIS_0).steer, [0, 1]);
  });

  it('steers along the yaw-90 basis and a back diagonal', () => {
    const basis90 = controlBasis(90);
    expectVector(steerFromHeld(held('forward'), basis90).steer, [-1, 0]);
    expectVector(steerFromHeld(held('back'), basis90).steer, [1, 0]);
    expectVector(steerFromHeld(held('back', 'right'), BASIS_0).steer, [HALF, HALF]);
  });

  it('leaves the other axis when a pair cancels', () => {
    expectVector(steerFromHeld(held('forward', 'back', 'left'), BASIS_0).steer, [-1, 0]);
  });

  it('returns frozen results', () => {
    const result = steerFromHeld(held('forward'), BASIS_0);
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.steer)).toBe(true);
  });

  it('gives no steer for a non-finite basis', () => {
    expect(steerFromHeld(held('forward'), controlBasis(Number.NaN)).steer).toBeNull();
  });
});

describe('steer latch', () => {
  it('holds the latched yaw through a yaw change', () => {
    const latch = createSteerLatch();
    expectVector(
      latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_a').steer,
      [0, -1],
    );
    const next = latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 45 }, 'stage_a');
    expectVector(next.steer, [0, -1]);
    expect(next.latchedYawDegrees).toBe(0);
  });

  it('holds through a stage change while keys stay held', () => {
    const latch = createSteerLatch();
    latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_a');
    expectVector(latch.step(held('forward'), null, 'stage_b').steer, [0, -1]);
    const after = latch.step(held('forward'), { stageId: 'stage_b', yawDegrees: 90 }, 'stage_b');
    expectVector(after.steer, [0, -1]);
    expect(after.latchedYawDegrees).toBe(0);
  });

  it('keeps the latch when a second key is added', () => {
    const latch = createSteerLatch();
    latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_a');
    const both = latch.step(
      held('forward', 'right'),
      { stageId: 'stage_a', yawDegrees: 45 },
      'stage_a',
    );
    expectVector(both.steer, [HALF, -HALF]);
  });

  it('clears when every move key is up and takes the new yaw on the next press', () => {
    const latch = createSteerLatch();
    latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_a');
    expect(latch.step(held('use'), { stageId: 'stage_a', yawDegrees: 45 }, 'stage_a')).toEqual({
      steer: null,
      latchedYawDegrees: null,
    });
    const again = latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 45 }, 'stage_a');
    expect(again.latchedYawDegrees).toBe(45);
    expectVector(again.steer, controlBasis(45).forward);
  });

  it('does not latch a yaw for a different stage, then latches the current one', () => {
    const latch = createSteerLatch();
    expect(latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_b')).toEqual({
      steer: null,
      latchedYawDegrees: null,
    });
    const next = latch.step(held('forward'), { stageId: 'stage_b', yawDegrees: 90 }, 'stage_b');
    expect(next.latchedYawDegrees).toBe(90);
    expectVector(next.steer, [-1, 0]);
  });

  it('gives no steer and no latch for a null or non-finite yaw', () => {
    const latch = createSteerLatch();
    const none = { steer: null, latchedYawDegrees: null };
    expect(latch.step(held('forward'), null, 'stage_a')).toEqual(none);
    expect(latch.step(held('forward'), null, null)).toEqual(none);
    expect(
      latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: Number.NaN }, 'stage_a'),
    ).toEqual(none);
    expect(
      latch.step(
        held('forward'),
        { stageId: 'stage_a', yawDegrees: Number.POSITIVE_INFINITY },
        'stage_a',
      ),
    ).toEqual(none);
    expect(
      latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 30 }, 'stage_a')
        .latchedYawDegrees,
    ).toBe(30);
  });

  it('keeps the latch through a stale-stage or non-finite control', () => {
    const latch = createSteerLatch();
    latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_a');
    expect(
      latch.step(held('forward'), { stageId: 'stage_a', yawDegrees: 45 }, 'stage_b')
        .latchedYawDegrees,
    ).toBe(0);
    const result = latch.step(
      held('forward'),
      { stageId: 'stage_b', yawDegrees: Number.NaN },
      'stage_b',
    );
    expect(result.latchedYawDegrees).toBe(0);
    expectVector(result.steer, [0, -1]);
    expect(Object.isFrozen(result)).toBe(true);
  });

  it('gives no steer for left or right alone with no yaw latched', () => {
    const latch = createSteerLatch();
    const none = { steer: null, latchedYawDegrees: null };
    expect(latch.step(held('right'), null, 'stage_a')).toEqual(none);
    expect(latch.step(held('left'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_b')).toEqual(
      none,
    );
  });

  it('steers sideways for left alone once latched', () => {
    const latch = createSteerLatch();
    const result = latch.step(held('left'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_a');
    expectVector(result.steer, [-1, 0]);
    expect(result.latchedYawDegrees).toBe(0);
  });

  it('holds a sideways key across a stage change', () => {
    const latch = createSteerLatch();
    latch.step(held('right'), { stageId: 'stage_a', yawDegrees: 0 }, 'stage_a');
    const after = latch.step(held('right'), { stageId: 'stage_b', yawDegrees: 90 }, 'stage_b');
    expectVector(after.steer, [1, 0]);
    expect(after.latchedYawDegrees).toBe(0);
  });
});
