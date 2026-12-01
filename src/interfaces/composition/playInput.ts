/**
 * Campaign play input (`src/interfaces/composition/playInput.ts`).
 *
 * Waypoint commands run while paused and while unpaused. Floor and portal
 * raycasts run only while unpaused. Keyboard controls read one input frame per
 * animation frame: pause, lab mode, the zoom toggle, the `Space` count, free-cam
 * (which writes only the camera offset) and the latched steer, which is shown
 * only while the stage draws and the simulation runs.
 */
import {
  controlBasis,
  type ControlYaw,
  createSteerLatch,
  type LatchedSteer,
  type PlayAction,
  type PlaySession,
  toWorld,
} from '../../application/index.js';
import type { PortalState } from '../../domain/index.js';
import type { InputFrame } from './inputState.js';

const PORTAL_STATES = ['open', 'ajar', 'closed', 'barred'] as const;
export const FREE_CAM_SPEED_METERS_PER_SECOND = 3;
/** A stalled frame moves the free-cam at most this long. */
export const FREE_CAM_MAX_DT_SECONDS = 0.25;

const NO_STEER: LatchedSteer = Object.freeze({ steer: null, turn: null, latchedYawDegrees: null });

/** A floor hit in stage space. The play session's space origin converts it to world meters. */
export interface FloorPoint {
  readonly x: number;
  readonly z: number;
}

export interface PortalHit {
  readonly propId: string;
  readonly semanticId: string;
}

export interface PickHit {
  readonly semanticId: string;
}

export interface PlayBinding {
  readonly id: string;
  when(): boolean;
  /** Returns true when this binding consumed the pointer. */
  handle(): boolean;
}

export interface PlayInputController {
  readonly bindings: readonly PlayBinding[];
  waypointIds(): readonly string[];
  activateWaypoint(waypointId: string): string;
  requestPortal(propId: string, portalState: PortalState): string;
  pointerDown(): void;
  /** Applies one folded input frame; returns the steer shown this frame. */
  applyInputFrame(frame: InputFrame, context: InputFrameContext): LatchedSteer;
  /** The dev input readout text for the last applied frame. */
  inputReadout(): string;
  setFocus(entityId: string): void;
  statusText(): string;
  attach(panel: HTMLElement): void;
  sync(): void;
}

export interface InputFrameContext {
  /** The previous render frame's stage and control yaw, or `null` before the first frame. */
  readonly control: ControlYaw | null;
  readonly currentStageId: string | null;
  readonly canDraw: boolean;
  readonly dtSeconds: number;
}

export interface InputReadoutState extends LatchedSteer {
  readonly zoomedOut: boolean;
  readonly useCount: number;
}

export interface PlayInputOptions {
  readonly session: PlaySession;
  readonly isPaused: () => boolean;
  readonly isLabMode: () => boolean;
  readonly waypointIds: () => readonly string[];
  readonly entityIds: () => readonly string[];
  readonly readPortalState: (propId: string) => PortalState | undefined;
  readonly raycastFloor: () => FloorPoint | null;
  readonly raycastPortal: () => PortalHit | null;
  readonly raycastPick: () => PickHit | null;
  readonly onPick: (semanticId: string) => void;
  readonly onFocusStage?: (releasedStageId: string | null) => void;
  /** Called after a lab-mode toggle with the new state. */
  readonly onLabModeChange?: (enabled: boolean) => void;
}

export function createPlayInput(options: PlayInputOptions): PlayInputController {
  let statusText = 'ready';
  let statusElement: HTMLElement | null = null;
  let commandList: HTMLElement | null = null;
  let focusList: HTMLElement | null = null;
  let listedWaypoints: readonly string[] | null = null;
  let listedEntities: readonly string[] | null = null;
  const latch = createSteerLatch();
  let shownSteer: LatchedSteer = NO_STEER;
  let useCount = 0;
  const bindings: PlayBinding[] = [
    {
      id: 'waypoint',
      when: () => true,
      handle: () => false,
    },
    {
      id: 'portal',
      when: () => !options.isPaused(),
      handle: () => {
        const portal = options.raycastPortal();
        if (portal === null) {
          return false;
        }
        controller.requestPortal(
          portal.propId,
          nextPortalState(options.readPortalState(portal.propId)),
        );
        return true;
      },
    },
    {
      id: 'floor',
      when: () => !options.isPaused(),
      handle: () => {
        const floor = options.raycastFloor();
        if (floor === null || !options.session.focusSharesDrawnSpace()) {
          return false;
        }
        const world = toWorld([floor.x, 0, floor.z], options.session.getSpaceOrigin());
        const status = options.session.clickFloor(world[0], world[2]);
        if (status !== 'miss') {
          setStatus(status);
        }
        return true;
      },
    },
  ];

  const setStatus = (text: string): void => {
    statusText = text;
    if (statusElement !== null) {
      statusElement.textContent = text;
    }
  };

  const modeStatus = (): string =>
    options.isLabMode() ? 'lab' : options.isPaused() ? 'paused' : 'ready';

  const controller: PlayInputController = {
    bindings,
    waypointIds: options.waypointIds,
    activateWaypoint(waypointId: string): string {
      const waypoint = bindings.find((binding) => binding.id === 'waypoint');
      if (waypoint !== undefined && !waypoint.when()) {
        return statusText;
      }
      const status = options.session.requestMove(waypointId);
      setStatus(status);
      return status;
    },
    requestPortal(propId: string, portalState: PortalState): string {
      const status = options.session.requestPortalState(propId, portalState);
      setStatus(status);
      return status;
    },
    pointerDown(): void {
      if (options.isLabMode() && options.isPaused()) {
        const pick = options.raycastPick();
        if (pick !== null) {
          options.onPick(pick.semanticId);
        }
        return;
      }
      for (const binding of bindings) {
        if (binding.when() && binding.handle()) {
          return;
        }
      }
    },
    applyInputFrame(frame: InputFrame, context: InputFrameContext): LatchedSteer {
      if (frame.pressed.has('pause')) {
        options.session.setPaused(!options.isPaused());
        // Lab mode refuses an unpause, so report the state the session kept.
        setStatus(modeStatus());
      }
      if (frame.pressed.has('lab')) {
        const lab = !options.isLabMode();
        options.session.setLabMode(lab);
        // Leaving lab mode keeps the freeze bit, so the status then reads `paused`.
        setStatus(modeStatus());
        options.onLabModeChange?.(lab);
      }
      if (frame.pressed.has('zoom')) {
        options.session.toggleZoomOut();
      }
      if (frame.pressed.has('use')) {
        useCount += 1;
      }
      if (options.isLabMode()) {
        const yaw = context.control?.yawDegrees ?? 0;
        const step = freeCamStep(
          frame.held,
          Number.isFinite(yaw) ? yaw : 0,
          context.dtSeconds,
          options.session.getFreeCamOffset(),
        );
        if (step !== null) {
          options.session.setFreeCamOffset(step);
        }
      }
      // The latch follows the keys every frame, so a release during a warm-up re-latches.
      const latched = latch.step(frame.held, context.control, context.currentStageId);
      shownSteer =
        context.canDraw && !options.isPaused() && !options.isLabMode()
          ? latched
          : Object.freeze({ ...NO_STEER, latchedYawDegrees: latched.latchedYawDegrees });
      return shownSteer;
    },
    inputReadout: () =>
      formatInputReadout({
        ...shownSteer,
        zoomedOut: options.session.isZoomedOut(),
        useCount,
      }),
    setFocus(entityId: string): void {
      const releasedStageId = options.session.setFocusEntity(entityId);
      options.onFocusStage?.(releasedStageId);
      controller.sync();
    },
    statusText: () => statusText,
    attach(panel: HTMLElement): void {
      panel.style.position = 'absolute';
      panel.style.top = '12px';
      panel.style.left = '12px';
      panel.style.color = '#f2efe9';
      panel.style.font = '14px sans-serif';
      statusElement = panel.ownerDocument.createElement('p');
      statusElement.dataset['playStatus'] = 'status';
      statusElement.textContent = statusText;
      commandList = panel.ownerDocument.createElement('div');
      focusList = panel.ownerDocument.createElement('div');
      panel.append(statusElement, commandList, focusList);
      listedWaypoints = null;
      listedEntities = null;
      controller.sync();
    },
    sync(): void {
      const sessionStatus = options.session.getStatus();
      if (sessionStatus === 'missing_stage') {
        setStatus('missing_stage');
      } else if (statusText === 'missing_stage') {
        setStatus(sessionStatus);
      }
      if (commandList === null || focusList === null) {
        return;
      }
      const waypoints = options.waypointIds();
      const entities = options.entityIds();
      if (waypoints === listedWaypoints && entities === listedEntities) {
        return;
      }
      listedWaypoints = waypoints;
      listedEntities = entities;
      replaceButtons(commandList, waypoints, (waypointId) => {
        controller.activateWaypoint(waypointId);
      });
      replaceButtons(focusList, entities, (entityId) => {
        controller.setFocus(entityId);
      });
    },
  };

  return controller;
}

function nextPortalState(current: PortalState | undefined): PortalState {
  const index = current === undefined ? -1 : PORTAL_STATES.indexOf(current);
  const next = PORTAL_STATES[(index + 1) % PORTAL_STATES.length];
  return next ?? 'open';
}

/** Moves the free-cam along the control basis at a fixed speed for a capped frame time. */
function freeCamStep(
  held: ReadonlySet<PlayAction>,
  yawDegrees: number,
  dtSeconds: number,
  offset: readonly [number, number, number],
): readonly [number, number, number] | null {
  const along = (held.has('free_cam_forward') ? 1 : 0) - (held.has('free_cam_back') ? 1 : 0);
  const across = (held.has('free_cam_right') ? 1 : 0) - (held.has('free_cam_left') ? 1 : 0);
  const dt = Number.isFinite(dtSeconds)
    ? Math.min(Math.max(dtSeconds, 0), FREE_CAM_MAX_DT_SECONDS)
    : 0;
  if ((along === 0 && across === 0) || dt === 0) {
    return null;
  }
  const { forward, right } = controlBasis(yawDegrees);
  // A diagonal moves at the same speed as one arrow.
  const meters = (FREE_CAM_SPEED_METERS_PER_SECOND * dt) / Math.hypot(along, across);
  return [
    offset[0] + meters * (along * forward[0] + across * right[0]),
    offset[1],
    offset[2] + meters * (along * forward[1] + across * right[1]),
  ];
}

function fixed(value: number, digits: number): string {
  const text = value.toFixed(digits);
  // `-0.00` and `-0` read as noise in a readout.
  return Number(text) === 0 ? (0).toFixed(digits) : text;
}

/** One line: steer, latched yaw, turn, zoom and the `Space` count. */
export function formatInputReadout(state: InputReadoutState): string {
  const steer =
    state.steer === null
      ? 'steer none'
      : `steer ${fixed(state.steer[0], 2)}, ${fixed(state.steer[1], 2)}`;
  const yaw =
    state.latchedYawDegrees === null ? 'yaw none' : `yaw ${fixed(state.latchedYawDegrees, 0)}`;
  return [
    steer,
    yaw,
    `turn ${state.turn ?? 'none'}`,
    `zoom ${state.zoomedOut ? 'out' : 'normal'}`,
    `use ${state.useCount}`,
  ].join(' · ');
}

/** A dev readout paragraph that is not a live region; the setter writes only changed text. */
export function createInputReadoutLine(panel: HTMLElement): (text: string) => void {
  const line = panel.ownerDocument.createElement('p');
  line.dataset['devReadout'] = 'input';
  panel.append(line);
  let written: string | null = null;
  return (text): void => {
    if (text !== written) {
      written = text;
      line.textContent = text;
    }
  };
}

function replaceButtons(
  parent: HTMLElement,
  labels: readonly string[],
  onPress: (label: string) => void,
): void {
  parent.replaceChildren();
  for (const label of labels) {
    const button = parent.ownerDocument.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      onPress(label);
    });
    parent.append(button);
  }
}
