/**
 * Control frame and steer (`src/application/input/ControlFrame.ts`).
 *
 * The play actions the page reads from the keyboard, and the ground-plane
 * math that turns held move actions into a walking direction. A yaw in
 * degrees gives a basis in stage `(x, z)`: forward points into the picture
 * and right points to the screen's right. The latch keeps the basis of the
 * yaw in force when a move key went down until every move key is up, so a
 * camera blend or room change does not turn the held direction.
 */

export type PlayAction =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'use'
  | 'zoom'
  | 'pause'
  | 'lab'
  | 'free_cam_left'
  | 'free_cam_right'
  | 'free_cam_forward'
  | 'free_cam_back';

export type GroundVector = readonly [number, number];

export interface ControlBasis {
  readonly forward: GroundVector;
  readonly right: GroundVector;
}

export type SteerTurn = 'left' | 'right';

export interface Steer {
  /** Unit `[x, z]` direction, or `null` when the held keys give none. */
  readonly steer: GroundVector | null;
  /** Set only when left or right is held alone, to turn in place; needs no yaw. */
  readonly turn: SteerTurn | null;
}

export interface ControlYaw {
  readonly stageId: string;
  readonly yawDegrees: number;
}

export interface LatchedSteer extends Steer {
  readonly latchedYawDegrees: number | null;
}

export interface SteerLatch {
  step(
    held: ReadonlySet<PlayAction>,
    control: ControlYaw | null,
    currentStageId: string | null,
  ): LatchedSteer;
}

const NO_STEER: LatchedSteer = Object.freeze({ steer: null, turn: null, latchedYawDegrees: null });

export function controlBasis(yawDegrees: number): ControlBasis {
  const theta = (yawDegrees * Math.PI) / 180;
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  return {
    forward: [-sin, -cos],
    right: [cos, -sin],
  };
}

export function isMoveHeld(held: ReadonlySet<PlayAction>): boolean {
  return held.has('forward') || held.has('back') || held.has('left') || held.has('right');
}

function turnFromHeld(held: ReadonlySet<PlayAction>): SteerTurn | null {
  const left = held.has('left');
  if (held.has('forward') || held.has('back') || left === held.has('right')) {
    return null;
  }
  return left ? 'left' : 'right';
}

export function steerFromHeld(held: ReadonlySet<PlayAction>, basis: ControlBasis): Steer {
  const turn = turnFromHeld(held);
  if (turn !== null) {
    return Object.freeze({ steer: null, turn });
  }
  const forward = held.has('forward');
  const back = held.has('back');
  const left = held.has('left');
  const right = held.has('right');
  const along = (forward ? 1 : 0) - (back ? 1 : 0);
  const across = (right ? 1 : 0) - (left ? 1 : 0);
  const x = along * basis.forward[0] + across * basis.right[0];
  const z = along * basis.forward[1] + across * basis.right[1];
  const length = Math.hypot(x, z);
  if (!Number.isFinite(length) || length < 1e-9) {
    return Object.freeze({ steer: null, turn: null });
  }
  return Object.freeze({
    steer: Object.freeze([x / length, z / length] as const),
    turn: null,
  });
}

export function createSteerLatch(): SteerLatch {
  let latchedYawDegrees: number | null = null;
  return {
    step(held, control, currentStageId) {
      if (!isMoveHeld(held)) {
        latchedYawDegrees = null;
        return NO_STEER;
      }
      if (
        latchedYawDegrees === null &&
        control !== null &&
        control.stageId === currentStageId &&
        Number.isFinite(control.yawDegrees)
      ) {
        latchedYawDegrees = control.yawDegrees;
      }
      if (latchedYawDegrees === null) {
        const turn = turnFromHeld(held);
        return turn === null ? NO_STEER : Object.freeze({ steer: null, turn, latchedYawDegrees });
      }
      const { steer, turn } = steerFromHeld(held, controlBasis(latchedYawDegrees));
      return Object.freeze({ steer, turn, latchedYawDegrees });
    },
  };
}
