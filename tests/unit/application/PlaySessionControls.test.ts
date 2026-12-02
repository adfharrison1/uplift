import { describe, expect, it, vi } from 'vitest';
import {
  CAMERA_ZOOM_OUT_FACTOR,
  MAX_CATCHUP_STEPS_PER_FRAME,
  PlaySession,
  type PlayFrameResult,
  RenderFrameBuilder,
} from '../../../src/application/index.js';
import { makeStageBlueprint } from '../../support/makeStageBlueprint.js';
import { makeShapeLibrary } from '../../support/makeShapeLibrary.js';
import {
  THEME,
  character,
  coordinatorFor,
  directDoorSession,
  doorSession,
} from './PlaySessionFixtures.js';

const ROOM_OFFSET_LENGTH = Math.hypot(0, 8, 10);

function cameraDistance(result: PlayFrameResult): number {
  const camera = result.renderFrame?.camera;
  if (camera === undefined) {
    return Number.NaN;
  }
  return Math.hypot(
    camera.position[0] - camera.lookAt[0],
    camera.position[1] - camera.lookAt[1],
    camera.position[2] - camera.lookAt[2],
  );
}

function settle(session: PlaySession, frames = 600): PlayFrameResult {
  let last = session.frame(1 / 60);
  for (let i = 1; i < frames; i += 1) {
    last = session.frame(1 / 60);
  }
  return last;
}

function expectLookAt(result: PlayFrameResult, expected: readonly number[]): void {
  const lookAt = result.renderFrame?.camera.lookAt;
  expect(lookAt).toBeDefined();
  lookAt?.forEach((value, axis) => {
    expect(value).toBeCloseTo(expected[axis] ?? Number.NaN, 3);
  });
}

describe('PlaySession zoom-out and camera focus override', () => {
  it('toggles the zoom-out and builds frames at the zoomed distance', () => {
    const { session } = doorSession('open');
    session.setReduceMotionAndFlashing(true);
    expect(session.isZoomedOut()).toBe(false);
    expect(cameraDistance(session.frame(1 / 60))).toBeCloseTo(ROOM_OFFSET_LENGTH, 6);
    expect(session.toggleZoomOut()).toBe(true);
    expect(session.isZoomedOut()).toBe(true);
    expect(cameraDistance(session.frame(1 / 60))).toBeCloseTo(
      ROOM_OFFSET_LENGTH * CAMERA_ZOOM_OUT_FACTOR,
      6,
    );
    expect(session.toggleZoomOut()).toBe(false);
    expect(session.isZoomedOut()).toBe(false);
    expect(cameraDistance(session.frame(1 / 60))).toBeCloseTo(ROOM_OFFSET_LENGTH, 6);
  });

  it('keeps the zoom-out through pause and lab mode, and paused frames use it', () => {
    const { coordinator, session } = doorSession('open');
    session.setReduceMotionAndFlashing(true);
    session.toggleZoomOut();
    session.setPaused(true);
    expect(coordinator.getWorldState().paused).toBe(true);
    expect(session.isZoomedOut()).toBe(true);
    expect(cameraDistance(session.frame(1 / 60))).toBeCloseTo(
      ROOM_OFFSET_LENGTH * CAMERA_ZOOM_OUT_FACTOR,
      6,
    );
    session.setLabMode(true);
    expect(session.isZoomedOut()).toBe(true);
    const lab = session.frame(1 / 60);
    expect(lab.renderFrame?.camera.cameraMode).toBe('debug_free_cam');
    expect(cameraDistance(lab)).toBeCloseTo(ROOM_OFFSET_LENGTH * CAMERA_ZOOM_OUT_FACTOR, 6);
    session.setLabMode(false);
    session.setPaused(false);
    expect(session.isZoomedOut()).toBe(true);
  });

  it('frames an override point, then hands the camera back to the focus entity', () => {
    const { coordinator, session } = doorSession('open');
    const walker = coordinator.getWorldState().entities['char_walker'];
    const origin = session.getSpaceOrigin();
    const walkerLocal = [0, 1, 2].map(
      (axis) => (walker?.position[axis] ?? Number.NaN) - (origin[axis] ?? 0),
    );
    expectLookAt(settle(session), walkerLocal);

    const point = [3, 1, -2] as const;
    session.setCameraFocusOverride(point);
    expect(session.getCameraFocusOverride()).toEqual(point);
    expect(session.getCameraFocusOverride()).not.toBe(point);
    expectLookAt(settle(session), point);

    session.setCameraFocusOverride(null);
    expect(session.getCameraFocusOverride()).toBeNull();
    expectLookAt(settle(session), walkerLocal);
  });
});

describe('PlaySession controls and frame behavior', () => {
  it('refreshes status when a portal succeeds after a blocked move', () => {
    const { session } = doorSession('barred');
    expect(session.requestMove('wp_lane')).toBe('blocked');
    expect(session.getStatus()).toBe('blocked');
    expect(session.requestPortalState('prop_door', 'open')).toBe('updated');
    expect(session.getStatus()).toBe('updated');
  });

  it('couples lab mode to freeze and de-anchored camera without player pause alone moving the camera', () => {
    const { coordinator, session } = doorSession('open');
    const origin = coordinator.getWorldState().entities['char_walker']?.position;
    expect(session.getLabMode()).toBe(false);
    expect(session.frame(0).renderFrame?.camera.cameraMode).not.toBe('debug_free_cam');
    session.setLabMode(true);
    expect(coordinator.getWorldState().paused).toBe(true);
    expect(session.frame(0).renderFrame?.camera.cameraMode).toBe('debug_free_cam');
    session.setFreeCamOffset([1, 0, 0]);
    expect(session.getFreeCamOffset()).toEqual([1, 0, 0]);
    expect(coordinator.getWorldState().entities['char_walker']?.position).toEqual(origin);
    session.setLabMode(false);
    expect(session.getLabMode()).toBe(false);
    expect(coordinator.getWorldState().paused).toBe(true);
    expect(session.frame(0).renderFrame?.camera.cameraMode).toBe('tracking_volume');
    session.setPaused(false);
    expect(session.getLabMode()).toBe(false);
    expect(coordinator.getWorldState().paused).toBe(false);
  });

  it('clears missing_stage when focus returns to a registered space', () => {
    const coordinator = coordinatorFor(
      {
        epochId: 'epoch_play',
        packId: 'test_focus_recovery',
        packVersion: 1,
        imports: [],
        spaces: [
          {
            id: 'space_home',
            name: 'Home',
            kind: 'indoor_room',
            earshotRadiusMeters: 8,
            surfaceMaterial: 'stone',
            acousticClass: 'tight_interior',
            ambientMaskLoudness: 0.1,
            connectedSpaceIds: [],
            waypoints: [{ id: 'wp_home', position: [0, 0, 0] }],
          },
          {
            id: 'space_unregistered',
            name: 'Unregistered',
            kind: 'outdoor_area',
            earshotRadiusMeters: 8,
            surfaceMaterial: 'earth',
            acousticClass: 'open_court',
            ambientMaskLoudness: 0.1,
            connectedSpaceIds: [],
            waypoints: [{ id: 'wp_away', position: [30, 0, 0] }],
          },
        ],
        characters: [
          character('char_home', 'space_home', 'wp_home'),
          character('char_away', 'space_unregistered', 'wp_away'),
        ],
      },
      'gameplay',
    );
    const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
      stages: new Map([['space_home', makeStageBlueprint('space_home')]]),
      shapes: makeShapeLibrary(),
      characterVisuals: [],
      theme: THEME,
      focusEntityId: 'char_home',
    });
    session.frame(0);
    expect(session.setFocusEntity('char_away')).toBeNull();
    expect(session.getStatus()).toBe('missing_stage');
    expect(session.setFocusEntity('char_home')).toBeNull();
    expect(session.getStatus()).toBe('ready');
  });

  it('refreshes status when focus returns to a known entity after a blocked move', () => {
    const { session } = doorSession('barred');
    expect(session.requestMove('wp_lane')).toBe('blocked');
    expect(session.setFocusEntity('char_walker')).toBeNull();
    expect(session.getStatus()).toBe('ready');
  });

  it('calls tick once on a paused frame without kinematic substeps or dispatching', () => {
    const { coordinator, session } = doorSession('open');
    session.setPaused(true);
    const tickCalls: number[] = [];
    let dispatches = 0;
    const tick = coordinator.tick.bind(coordinator);
    const dispatch = coordinator.dispatchEffects.bind(coordinator);
    coordinator.tick = (frameDtSeconds: number) => {
      tickCalls.push(frameDtSeconds);
      return tick(frameDtSeconds);
    };
    coordinator.dispatchEffects = (effects) => {
      dispatches += 1;
      return dispatch(effects);
    };
    session.frame(2);
    expect(tickCalls).toEqual([2]);
    expect(session.getLastTick()?.kinematicsSteps).toBe(0);
    expect(dispatches).toBe(0);
    expect(session.requestMove('wp_lane')).toBe('paused');
    expect(dispatches).toBe(0);
    expect(coordinator.getWorldState().entities['char_walker']?.position).toEqual([8, 0, 0]);
  });

  it('forwards tick interpolation payload into buildFrame after tick', () => {
    const { session } = doorSession('open');
    const buildSpy = vi.spyOn(RenderFrameBuilder.prototype, 'buildFrame');
    session.frame(1 / 60);
    expect(buildSpy).toHaveBeenCalledTimes(1);
    const input = buildSpy.mock.calls[0]?.[0];
    expect(input?.tickInterpolation?.alpha).toBeGreaterThanOrEqual(0);
    expect(input?.tickInterpolation?.fromPoses).toBeDefined();
    expect(session.getLastTick()?.cognitivePulse).toBeDefined();
    buildSpy.mockRestore();
  });

  it('feeds a large hitch through one tick with capped catch-up substeps', () => {
    const { coordinator, session } = doorSession('open', 'gameplay');
    const tickCalls: number[] = [];
    const tick = coordinator.tick.bind(coordinator);
    coordinator.tick = (frameDtSeconds: number) => {
      tickCalls.push(frameDtSeconds);
      return tick(frameDtSeconds);
    };
    const before = coordinator.getWorldState().elapsedSimulationSeconds;
    session.frame(2);
    expect(tickCalls).toEqual([2]);
    expect(session.getLastTick()?.kinematicsSteps).toBe(MAX_CATCHUP_STEPS_PER_FRAME);
    const advanced = coordinator.getWorldState().elapsedSimulationSeconds - before;
    expect(advanced).toBeCloseTo(MAX_CATCHUP_STEPS_PER_FRAME / 60, 10);
  });

  it('ignores a distant floor point and moves to the nearest in-range waypoint', () => {
    const coordinator = coordinatorFor(
      {
        epochId: 'epoch_play',
        packId: 'test_floor_controls',
        packVersion: 1,
        imports: [],
        spaces: [
          {
            id: 'space_floor',
            name: 'Floor',
            kind: 'outdoor_area',
            earshotRadiusMeters: 12,
            surfaceMaterial: 'mud',
            acousticClass: 'open_court',
            ambientMaskLoudness: 0.2,
            connectedSpaceIds: [],
            waypoints: [
              { id: 'wp_near', position: [0, 0, 0] },
              { id: 'wp_far', position: [10, 0, 0] },
            ],
          },
          {
            id: 'space_elsewhere',
            name: 'Elsewhere',
            kind: 'indoor_room',
            earshotRadiusMeters: 6,
            surfaceMaterial: 'stone',
            acousticClass: 'tight_interior',
            ambientMaskLoudness: 0.1,
            connectedSpaceIds: [],
            waypoints: [{ id: 'wp_foreign', position: [5, 0, 5] }],
          },
        ],
        characters: [character('char_walker', 'space_floor', 'wp_near')],
      },
      'fast',
    );
    const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
      stages: new Map([['space_floor', makeStageBlueprint('space_floor')]]),
      shapes: makeShapeLibrary(),
      characterVisuals: [],
      theme: THEME,
      focusEntityId: 'char_walker',
    });
    expect(session.clickFloor(5, 5)).toBe('miss');
    expect(coordinator.getWorldState().entities['char_walker']?.activePath).toEqual([]);

    expect(session.clickFloor(1.5, 0)).toBe('already_there');
    expect(session.clickFloor(10, 0)).toBe('path');
    expect(session.clickFloor(Number.NaN, 0)).toBe('miss');
    expect(
      coordinator
        .getWorldState()
        .entities['char_walker']?.activePath.map((target) => target.waypointId),
    ).toEqual(['wp_far']);

    session.setPaused(true);
    const paused = coordinator.getWorldState();
    expect(session.clickFloor(10, 0)).toBe('paused');
    expect(coordinator.getWorldState()).toBe(paused);
  });

  it('forwards reduced motion and leaves the body in place when the camera offset changes', () => {
    const { coordinator, session } = doorSession('open');
    const fromFrame = session.frame(1 / 60, { reduceMotionAndFlashing: true });
    expect(fromFrame.renderFrame?.suppressGodRays).toBe(true);
    const cleared = session.frame(1 / 60, { reduceMotionAndFlashing: false });
    expect(cleared.renderFrame?.suppressGodRays).toBe(false);
    session.setReduceMotionAndFlashing(true);
    const reduced = session.frame(1 / 60, { aspect: 2 });
    expect(reduced.renderFrame?.suppressGodRays).toBe(true);
    expect(reduced.renderFrame?.camera.aspect).toBe(2);

    session.setPaused(true);
    session.setCameraDeAnchored(true);
    session.setFreeCamOffset([4, 1, -2]);
    const before = coordinator.getWorldState().entities['char_walker']?.position;
    const framed = session.frame(1 / 60);
    expect(coordinator.getWorldState().entities['char_walker']?.position).toEqual(before);
    expect(framed.renderFrame?.camera.cameraMode).toBe('debug_free_cam');
    expect(framed.renderFrame?.inspectorCards).toEqual([]);
    expect(session.getFreeCamOffset()).toEqual([4, 1, -2]);
  });

  it('reports unknown_prop and does not change a prop', () => {
    const { coordinator, session } = doorSession('open');
    const before = coordinator.getWorldState();
    expect(session.requestPortalState('prop_missing', 'barred')).toBe('unknown_prop');
    expect(coordinator.getWorldState()).toBe(before);
    expect(session.getStatus()).toBe('unknown_prop');
  });
});

describe('PlaySession drives a direct focus body from the frame steer', () => {
  const DT = 1 / 60;
  const NONE = { steer: null, turn: null } as const;

  function steerDispatches(spy: {
    readonly mock: { readonly calls: ReadonlyArray<readonly unknown[]> };
  }): unknown[] {
    return spy.mock.calls
      .flatMap((call) => {
        const effects: unknown = call[0];
        return Array.isArray(effects) ? (effects as unknown[]) : [];
      })
      .filter(
        (effect) =>
          typeof effect === 'object' &&
          effect !== null &&
          'type' in effect &&
          effect.type === 'set_direct_steer',
      );
  }

  function walker(session: ReturnType<typeof directDoorSession>) {
    return session.coordinator.getWorldState().entities['char_walker'];
  }

  it('walks the focus body while a steer is held', () => {
    const fixture = directDoorSession();
    const speed = walker(fixture)?.walkSpeedMetersPerSec ?? Number.NaN;
    for (let frame = 0; frame < 60; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: [-1, 0], turn: null } });
    }
    const body = walker(fixture);
    expect(body?.position[0]).toBeCloseTo(8 - speed, 3);
    expect(body?.position[2]).toBeCloseTo(0, 9);
    expect(body?.spaceId).toBe('space_room');
  });

  it('dispatches a held steer once', () => {
    const fixture = directDoorSession();
    const spy = vi.spyOn(fixture.coordinator, 'dispatchEffects');
    for (let frame = 0; frame < 30; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: [-1, 0], turn: null } });
    }
    expect(steerDispatches(spy)).toEqual([
      { type: 'set_direct_steer', entityId: 'char_walker', steer: [-1, 0], turn: null },
    ]);
    expect(walker(fixture)?.directSteer).toEqual([-1, 0]);
  });

  it('clears the steer on release, and the body stays still', () => {
    const fixture = directDoorSession();
    for (let frame = 0; frame < 10; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: [-1, 0], turn: null } });
    }
    fixture.session.frame(DT, { steer: NONE });
    const stopped = walker(fixture)?.position;
    expect('directSteer' in (walker(fixture) ?? {})).toBe(false);
    for (let frame = 0; frame < 10; frame += 1) {
      fixture.session.frame(DT, { steer: NONE });
    }
    expect(walker(fixture)?.position).toEqual(stopped);
  });

  it('ignores a turn shorter than the grace and turns after it', () => {
    const fixture = directDoorSession();
    const spy = vi.spyOn(fixture.coordinator, 'dispatchEffects');
    fixture.session.frame(DT, { steer: { steer: [-1, 0], turn: null } });
    for (let frame = 0; frame < 3; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: null, turn: 'left' } });
    }
    fixture.session.frame(DT, { steer: { steer: [-1, 0], turn: null } });
    expect(steerDispatches(spy).some((effect) => (effect as { turn: unknown }).turn !== null)).toBe(
      false,
    );

    fixture.session.frame(DT, { steer: NONE });
    const beforeTurn = walker(fixture)?.yawRadians ?? Number.NaN;
    for (let frame = 0; frame < 5; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: null, turn: 'left' } });
    }
    expect(walker(fixture)?.directTurn).toBeUndefined();
    expect(walker(fixture)?.yawRadians).toBe(beforeTurn);
    fixture.session.frame(DT, { steer: { steer: null, turn: 'left' } });
    expect(walker(fixture)?.directTurn).toBe('left');
    fixture.session.frame(DT, { steer: { steer: null, turn: 'left' } });
    expect(walker(fixture)?.yawRadians).not.toBe(beforeTurn);
  });

  it('restarts the grace when the turn flips or a steer interrupts it', () => {
    const fixture = directDoorSession();
    for (let frame = 0; frame < 4; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: null, turn: 'left' } });
    }
    for (let frame = 0; frame < 4; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: null, turn: 'right' } });
    }
    expect(walker(fixture)?.directTurn).toBeUndefined();
    fixture.session.frame(DT, { steer: { steer: [1, 0], turn: null } });
    for (let frame = 0; frame < 5; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: null, turn: 'right' } });
    }
    expect(walker(fixture)?.directTurn).toBeUndefined();
    fixture.session.frame(DT, { steer: { steer: null, turn: 'right' } });
    expect(walker(fixture)?.directTurn).toBe('right');
  });

  it('does not let one long frame satisfy the turn grace', () => {
    const fixture = directDoorSession();
    fixture.session.frame(0.5, { steer: { steer: null, turn: 'left' } });
    expect(walker(fixture)?.directTurn).toBeUndefined();
    fixture.session.frame(0.5, { steer: { steer: null, turn: 'left' } });
    fixture.session.frame(0.5, { steer: { steer: null, turn: 'left' } });
    expect(walker(fixture)?.directTurn).toBe('left');
  });

  // The page sends an empty steer while paused, in lab mode or warming; warming is a page
  // state and is covered where the page drives the session.
  it.each(['pause', 'lab mode'] as const)(
    'clears the steer on an empty frame during %s, and the body stays still after',
    (state) => {
      const fixture = directDoorSession();
      for (let frame = 0; frame < 10; frame += 1) {
        fixture.session.frame(DT, { steer: { steer: [-1, 0], turn: null } });
      }
      if (state === 'pause') {
        fixture.session.setPaused(true);
      } else {
        fixture.session.setLabMode(true);
      }
      fixture.session.frame(DT, { steer: NONE });
      expect('directSteer' in (walker(fixture) ?? {})).toBe(false);
      const held = walker(fixture)?.position;
      if (state === 'lab mode') {
        fixture.session.setLabMode(false);
      }
      fixture.session.setPaused(false);
      for (let frame = 0; frame < 10; frame += 1) {
        fixture.session.frame(DT, { steer: NONE });
      }
      expect(walker(fixture)?.position).toEqual(held);
    },
  );

  it('dispatches nothing for a frame without steer input', () => {
    const fixture = directDoorSession();
    const spy = vi.spyOn(fixture.coordinator, 'dispatchEffects');
    fixture.session.frame(DT);
    fixture.session.frame(DT, { aspect: 2 });
    expect(steerDispatches(spy)).toEqual([]);
  });

  it('clears the old body when the focus moves', () => {
    const fixture = directDoorSession();
    fixture.session.frame(DT, { steer: { steer: [-1, 0], turn: null } });
    expect(walker(fixture)?.directSteer).toEqual([-1, 0]);
    fixture.session.setFocusEntity('char_walker');
    expect(walker(fixture)?.directSteer).toEqual([-1, 0]);
    fixture.session.setFocusEntity('char_other');
    expect('directSteer' in (walker(fixture) ?? {})).toBe(false);
  });

  it('clears a rejected steer and does not retry it', () => {
    const fixture = directDoorSession();
    fixture.session.frame(DT, { steer: { steer: [1, 0], turn: null } });
    const spy = vi.spyOn(fixture.coordinator, 'dispatchEffects');
    for (let frame = 0; frame < 5; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: [2, 0], turn: null } });
    }
    expect(steerDispatches(spy)).toEqual([
      { type: 'set_direct_steer', entityId: 'char_walker', steer: [2, 0], turn: null },
      { type: 'set_direct_steer', entityId: 'char_walker', steer: null, turn: null },
    ]);
    expect('directSteer' in (walker(fixture) ?? {})).toBe(false);
  });

  it('ignores the steer for a waypoint focus body', () => {
    const fixture = directDoorSession();
    fixture.session.setFocusEntity('char_other');
    const spy = vi.spyOn(fixture.coordinator, 'dispatchEffects');
    const before = fixture.coordinator.getWorldState().entities['char_other']?.position;
    for (let frame = 0; frame < 10; frame += 1) {
      fixture.session.frame(DT, { steer: { steer: [1, 0], turn: null } });
    }
    expect(steerDispatches(spy)).toEqual([]);
    expect(fixture.coordinator.getWorldState().entities['char_other']?.position).toEqual(before);
  });

  it('refuses floor clicks and waypoint requests for a direct body', () => {
    const fixture = directDoorSession();
    const before = fixture.coordinator.getWorldState();
    expect(fixture.session.clickFloor(8, 0)).toBe('direct_body');
    expect(fixture.session.clickFloor(-50, 40)).toBe('direct_body');
    expect(fixture.session.requestMove('wp_inside')).toBe('direct_body');
    expect(fixture.session.getStatus()).toBe('direct_body');
    expect(fixture.coordinator.getWorldState()).toBe(before);
    fixture.session.setPaused(true);
    expect(fixture.session.clickFloor(8, 0)).toBe('paused');
    expect(fixture.session.requestMove('wp_inside')).toBe('paused');
  });
});
