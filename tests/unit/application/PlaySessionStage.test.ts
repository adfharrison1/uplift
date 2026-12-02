import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  CAMERA_ZOOM_OUT_FACTOR,
  formatPropSemanticId,
  PlaySession,
  RenderFrameBuilder,
  resolvePropShape,
  type ShapeLibrary,
} from '../../../src/application/index.js';
import {
  DEFAULT_HIGHGLASS_VISUAL_THEME,
  STARTER_HOLD_CHARACTER_VISUALS,
  STARTER_HOLD_PACK,
  STARTER_HOLD_SHAPES,
  STARTER_HOLD_STAGE_DIRECTORY,
} from '../../../src/content/index.js';
import { makeStageBlueprint } from '../../support/makeStageBlueprint.js';
import { makeShapeLibrary } from '../../support/makeShapeLibrary.js';
import {
  THEME,
  character,
  coordinatorFor,
  directDoorSession,
  doorSession,
} from './PlaySessionFixtures.js';

describe('PlaySession stage selection and rendering', () => {
  it('does not name a content pack or an exemplar place or character', () => {
    const source = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        '../../../src/application/shell/PlaySession.ts',
      ),
      'utf8',
    );
    expect(source).not.toContain('char_player_operative');
    expect(source).not.toContain('char_yard_walker');
    expect(source).not.toContain('space_glass_yard');
    expect(source).not.toContain('space_player_chambers');
    for (const shapeId of Object.keys(STARTER_HOLD_SHAPES)) {
      expect(source).not.toContain(shapeId);
    }
    expect(source).not.toContain('src/content');
    expect(source).not.toContain("from 'three'");
  });
  it('adopts the stage registered for a non-proving-slice space', () => {
    const coordinator = coordinatorFor(
      {
        epochId: 'epoch_play',
        packId: 'test_other_stage',
        packVersion: 1,
        imports: [],
        spaces: [
          {
            id: 'space_other',
            name: 'Other',
            kind: 'indoor_room',
            earshotRadiusMeters: 8,
            surfaceMaterial: 'stone',
            acousticClass: 'tight_interior',
            ambientMaskLoudness: 0.1,
            connectedSpaceIds: [],
            waypoints: [{ id: 'wp_other', position: [0, 0, 0] }],
          },
        ],
        characters: [character('char_other', 'space_other', 'wp_other')],
      },
      'gameplay',
    );
    const stage = makeStageBlueprint('space_other', {
      props: [
        {
          propId: 'prop_lamp',
          semanticId: formatPropSemanticId('space_other', 'prop_lamp'),
          kitbashId: 'other_lamp',
          position: [0, 0, 0],
        },
      ],
    });
    const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
      stages: new Map([['space_other', stage]]),
      shapes: makeShapeLibrary('other_lamp'),
      characterVisuals: [],
      theme: THEME,
      focusEntityId: 'char_other',
    });
    expect(session.getResidentStage()?.spaceId).toBe('space_other');
    expect(session.frame(1 / 60).renderFrame?.activeSpaceId).toBe('space_other');
  });

  it('swaps to the yard stage after an open door and keeps the chambers stage when the door is barred', () => {
    const open = doorSession('open');
    expect(open.session.requestMove('wp_lane')).toBe('path');
    let arrived = open.session.frame(1 / 60);
    for (let i = 1; i < 600; i += 1) {
      const next = open.session.frame(1 / 60);
      if (
        open.coordinator.getWorldState().entities['char_walker']?.spaceId === 'space_yard' &&
        arrived.residentStage?.spaceId !== 'space_yard'
      ) {
        arrived = next;
        break;
      }
      arrived = next;
    }
    expect(open.coordinator.getWorldState().entities['char_walker']?.spaceId).toBe('space_yard');
    expect(arrived.residentStage?.spaceId).toBe('space_yard');
    expect(arrived.releasedStageId).toBe('stage_space_room');
    const walker = open.coordinator.getWorldState().entities['char_walker'];
    const origin = open.session.getSpaceOrigin();
    const walkerPose = arrived.renderFrame?.entityPoses.find(
      (pose) => pose.entityId === 'char_walker',
    );
    expect(walkerPose?.spaceId).toBe('space_yard');
    walkerPose?.position.forEach((value, axis) => {
      expect(value).toBeCloseTo((walker?.position[axis] ?? Number.NaN) - (origin[axis] ?? 0), 6);
    });

    const barred = doorSession('barred');
    const before = barred.coordinator.getWorldState();
    expect(barred.session.requestMove('wp_lane')).toBe('blocked');
    expect(barred.coordinator.getWorldState()).toBe(before);
    expect(barred.session.getResidentStage()?.spaceId).toBe('space_room');
    expect(barred.session.getStatus()).toBe('blocked');
  });

  it('keeps the zoom-out and clears the focus override when the resident stage changes', () => {
    const { coordinator, session } = doorSession('open');
    const build = vi.spyOn(RenderFrameBuilder.prototype, 'buildFrame');
    session.setReduceMotionAndFlashing(true);
    session.toggleZoomOut();
    session.setCameraFocusOverride([3, 1, -2]);
    expect(session.requestMove('wp_lane')).toBe('path');
    let arrived = session.frame(1 / 60);
    for (let i = 1; i < 600 && arrived.releasedStageId === null; i += 1) {
      arrived = session.frame(1 / 60);
      if (arrived.releasedStageId === null) {
        expect(session.getCameraFocusOverride()).toEqual([3, 1, -2]);
        expect(build.mock.lastCall?.[0].focusPositionOverride).toEqual([3, 1, -2]);
      }
    }
    expect(arrived.residentStage?.spaceId).toBe('space_yard');
    expect(build.mock.lastCall?.[0].focusPositionOverride).toBeUndefined();
    expect(build.mock.lastCall?.[0].zoomedOut).toBe(true);
    build.mockRestore();
    expect(session.getCameraFocusOverride()).toBeNull();
    expect(session.isZoomedOut()).toBe(true);
    const camera = arrived.renderFrame?.camera;
    expect(camera?.activeVolumeId).toBe('vol_space_yard');
    expect(
      Math.hypot(
        (camera?.position[0] ?? Number.NaN) - (camera?.lookAt[0] ?? Number.NaN),
        (camera?.position[1] ?? Number.NaN) - (camera?.lookAt[1] ?? Number.NaN),
        (camera?.position[2] ?? Number.NaN) - (camera?.lookAt[2] ?? Number.NaN),
      ),
    ).toBeCloseTo(Math.hypot(0, 8, 10) * CAMERA_ZOOM_OUT_FACTOR, 6);

    let settled = arrived;
    for (let i = 0; i < 600; i += 1) {
      settled = session.frame(1 / 60);
    }
    const walker = coordinator.getWorldState().entities['char_walker'];
    const origin = session.getSpaceOrigin();
    settled.renderFrame?.camera.lookAt.forEach((value, axis) => {
      expect(value).toBeCloseTo((walker?.position[axis] ?? Number.NaN) - (origin[axis] ?? 0), 3);
    });
  });

  it('keeps the resident stage and reports missing_stage for an unregistered space', () => {
    const coordinator = coordinatorFor(
      {
        epochId: 'epoch_play',
        packId: 'test_missing_stage',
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
    const established = session.frame(0);
    expect(established.residentStage?.spaceId).toBe('space_home');
    expect(session.setFocusEntity('char_away')).toBeNull();
    expect(session.getResidentStage()?.spaceId).toBe('space_home');
    expect(session.getStatus()).toBe('missing_stage');
    const kept = session.frame(1 / 60).renderFrame;
    expect(kept?.activeSpaceId).toBe('space_home');
    expect(kept?.camera.lookAt).toEqual([0, 0, 0]);

    const swapped = new PlaySession(coordinator, new RenderFrameBuilder(), {
      stages: new Map([
        ['space_home', makeStageBlueprint('space_home')],
        ['space_unregistered', makeStageBlueprint('space_unregistered')],
      ]),
      shapes: makeShapeLibrary(),
      characterVisuals: [],
      theme: THEME,
      focusEntityId: 'char_home',
    });
    expect(swapped.setFocusEntity('char_away')).toBe('stage_space_home');
    expect(swapped.getResidentStage()?.spaceId).toBe('space_unregistered');
    expect(swapped.getStatus()).toBe('ready');
  });

  it('draws entities and props around the space origin and keeps authored height', () => {
    const coordinator = coordinatorFor(
      {
        epochId: 'epoch_play',
        packId: 'test_space_origin',
        packVersion: 1,
        imports: [],
        spaces: [
          {
            id: 'space_lane',
            name: 'Lane',
            kind: 'outdoor_area',
            earshotRadiusMeters: 12,
            surfaceMaterial: 'mud',
            acousticClass: 'open_court',
            ambientMaskLoudness: 0.2,
            connectedSpaceIds: [],
            waypoints: [
              { id: 'wp_gate', position: [0, 1.25, 0] },
              { id: 'wp_door', position: [4, 1.25, 0] },
            ],
          },
        ],
        characters: [character('char_walker', 'space_lane', 'wp_door')],
      },
      'fast',
    );
    const stage = makeStageBlueprint('space_lane', {
      props: [
        {
          propId: 'prop_marker',
          semanticId: formatPropSemanticId('space_lane', 'prop_marker'),
          kitbashId: 'test_marker',
          position: [4, 1.25, 0],
        },
      ],
    });
    const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
      stages: new Map([['space_lane', stage]]),
      shapes: makeShapeLibrary('test_marker'),
      characterVisuals: [],
      theme: THEME,
      focusEntityId: 'char_walker',
    });
    expect(session.getSpaceOrigin()).toEqual([2, 0, 0]);
    const frame = session.frame(1 / 60).renderFrame;
    expect(frame?.entityPoses.find((pose) => pose.entityId === 'char_walker')?.position).toEqual([
      2, 1.25, 0,
    ]);
    expect(frame?.propPoses[0]?.position).toEqual([2, 1.25, 0]);
  });

  it('rejects a launch whose waypoint is outside the stage floor', () => {
    const coordinator = coordinatorFor(
      {
        epochId: 'epoch_play',
        packId: 'test_wide_stage',
        packVersion: 1,
        imports: [],
        spaces: [
          {
            id: 'space_wide',
            name: 'Wide',
            kind: 'outdoor_area',
            earshotRadiusMeters: 12,
            surfaceMaterial: 'mud',
            acousticClass: 'open_court',
            ambientMaskLoudness: 0.2,
            connectedSpaceIds: [],
            waypoints: [
              { id: 'wp_near', position: [0, 0, 0] },
              { id: 'wp_far', position: [40, 0, 0] },
            ],
          },
        ],
        characters: [character('char_walker', 'space_wide', 'wp_near')],
      },
      'fast',
    );
    const world = coordinator.getWorldState();
    expect(
      () =>
        new PlaySession(coordinator, new RenderFrameBuilder(), {
          stages: new Map([['space_wide', makeStageBlueprint('space_wide')]]),
          shapes: makeShapeLibrary(),
          characterVisuals: [],
          theme: THEME,
          focusEntityId: 'char_walker',
        }),
    ).toThrow("Waypoint 'wp_near' is outside the floor of space 'space_wide'");
    expect(coordinator.getWorldState()).toBe(world);
  });

  describe('launch shape check', () => {
    function twoStageCoordinator() {
      const space = (id: string, waypointId: string) => ({
        id,
        name: id,
        kind: 'indoor_room' as const,
        earshotRadiusMeters: 8,
        surfaceMaterial: 'stone' as const,
        acousticClass: 'tight_interior' as const,
        ambientMaskLoudness: 0.1,
        connectedSpaceIds: [],
        waypoints: [{ id: waypointId, position: [0, 0, 0] as const }],
      });
      return coordinatorFor(
        {
          epochId: 'epoch_play',
          packId: 'test_launch_shapes',
          packVersion: 1,
          imports: [],
          spaces: [space('space_a', 'wp_a'), space('space_b', 'wp_b')],
          characters: [character('char_a', 'space_a', 'wp_a')],
        },
        'gameplay',
      );
    }

    function stageWithProp(spaceId: string, propId: string, kitbashId: string) {
      return makeStageBlueprint(spaceId, {
        footprint: { widthMeters: 20, depthMeters: 20, heightMeters: 6 },
        props: [
          {
            propId,
            semanticId: formatPropSemanticId(spaceId, propId),
            kitbashId,
            position: [0, 0, 0],
          },
        ],
      });
    }

    function launch(
      coordinator: ReturnType<typeof twoStageCoordinator>,
      shapes: unknown,
      stageA = stageWithProp('space_a', 'prop_one', 'missing_a'),
    ) {
      return new PlaySession(coordinator, new RenderFrameBuilder(), {
        stages: new Map([
          ['space_a', stageA],
          ['space_b', stageWithProp('space_b', 'prop_two', 'missing_b')],
        ]),
        shapes: shapes as ShapeLibrary,
        characterVisuals: [],
        theme: THEME,
        focusEntityId: 'char_a',
      });
    }

    function thrownMessage(run: () => unknown): string {
      try {
        run();
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
      throw new Error('expected the launch to throw');
    }

    it('reports every unknown shape in one error and leaves the world unchanged', () => {
      const coordinator = twoStageCoordinator();
      const world = coordinator.getWorldState();
      const message = thrownMessage(() => launch(coordinator, makeShapeLibrary('present_shape')));
      expect(message).toMatch(/^Launch stages name unknown shapes: /);
      for (const fragment of [
        "stage 'stage_space_a' prop 'prop_one' kitbashId 'missing_a'",
        "stage 'stage_space_b' prop 'prop_two' kitbashId 'missing_b'",
      ]) {
        expect(message).toContain(fragment);
      }
      expect(coordinator.getWorldState()).toBe(world);
    });

    it('rejects an invalid library by key and leaves the world unchanged', () => {
      const coordinator = twoStageCoordinator();
      const world = coordinator.getWorldState();
      const invalid = {
        bad_box: {
          surface: 'wood',
          parts: [{ primitive: 'box', width: 1, height: 1, depth: -1, offset: [0, 0, 0] }],
        },
      };
      expect(thrownMessage(() => launch(coordinator, invalid))).toBe(
        'Launch shape library is invalid at "bad_box"',
      );
      expect(coordinator.getWorldState()).toBe(world);
    });

    it.each([
      ['a null library', null, 'Launch shape library is invalid at (library)'],
      [
        'an own __proto__ key',
        JSON.parse('{"__proto__":{"surface":"wood","parts":[]}}') as unknown,
        'Launch shape library is invalid at "__proto__"',
      ],
      [
        'a key that is not an identifier token',
        { 'Oak Door\n[INFO] forged': { surface: 'wood', parts: [] } },
        'Launch shape library is invalid at "Oak Door\\n[INFO] forged"',
      ],
    ])('rejects %s with a quoted, bounded key', (_label, shapes, expected) => {
      expect(thrownMessage(() => launch(twoStageCoordinator(), shapes))).toBe(expected);
    });

    it('bounds a long miss list', () => {
      const coordinator = twoStageCoordinator();
      const props = Array.from({ length: 25 }, (_, index) => ({
        propId: `prop_${index}`,
        semanticId: formatPropSemanticId('space_a', `prop_${index}`),
        kitbashId: `missing_${index}`,
        position: [0, 0, 0] as const,
      }));
      const crowded = makeStageBlueprint('space_a', { props });
      const message = thrownMessage(() => launch(coordinator, makeShapeLibrary(), crowded));
      expect(message).toContain("kitbashId 'missing_19'");
      expect(message).not.toContain("kitbashId 'missing_20'");
      expect(message).toMatch(/; and 6 more$/);
    });

    it('quotes and bounds an unparsed id in the miss list', () => {
      const coordinator = twoStageCoordinator();
      const forged = 'evil\n' + 'x'.repeat(200);
      const base = makeStageBlueprint('space_a', {
        props: [
          {
            propId: 'prop_one',
            semanticId: formatPropSemanticId('space_a', 'prop_one'),
            kitbashId: 'missing_a',
            position: [0, 0, 0] as const,
          },
        ],
      });
      const unparsed = {
        ...base,
        props: base.props.map((prop) => ({ ...prop, kitbashId: forged })),
      };
      const message = thrownMessage(() => launch(coordinator, makeShapeLibrary(), unparsed));
      expect(message).not.toContain('\n');
      expect(message).toContain(`kitbashId ${JSON.stringify(forged.slice(0, 64))}`);
      expect(message).toContain("stage 'stage_space_a' prop 'prop_one'");
    });

    // wp_far lies outside the 20 m stage floor, so the floor check rejects this launch too;
    // the shape error winning proves the shape check runs first.
    it('checks shapes before the stage floor', () => {
      const offFloor = coordinatorFor(
        {
          epochId: 'epoch_play',
          packId: 'test_launch_order',
          packVersion: 1,
          imports: [],
          spaces: [
            {
              id: 'space_a',
              name: 'space_a',
              kind: 'indoor_room',
              earshotRadiusMeters: 8,
              surfaceMaterial: 'stone',
              acousticClass: 'tight_interior',
              ambientMaskLoudness: 0.1,
              connectedSpaceIds: [],
              waypoints: [
                { id: 'wp_a', position: [0, 0, 0] },
                { id: 'wp_far', position: [60, 0, 0] },
              ],
            },
          ],
          characters: [character('char_a', 'space_a', 'wp_a')],
        },
        'gameplay',
      );
      const stage = stageWithProp('space_a', 'prop_one', 'missing_a');
      const build = (shapes: ShapeLibrary) => () =>
        new PlaySession(offFloor, new RenderFrameBuilder(), {
          stages: new Map([['space_a', stage]]),
          shapes,
          characterVisuals: [],
          theme: THEME,
          focusEntityId: 'char_a',
        });
      expect(thrownMessage(build(makeShapeLibrary('missing_a')))).toMatch(/outside the floor/);
      expect(thrownMessage(build(makeShapeLibrary()))).toMatch(
        /^Launch stages name unknown shapes: /,
      );
    });

    it('accepts the proving launch and resolves the yard door to its box', () => {
      const coordinator = coordinatorFor(STARTER_HOLD_PACK, 'gameplay');
      const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
        stages: new Map(Object.entries(STARTER_HOLD_STAGE_DIRECTORY)),
        shapes: STARTER_HOLD_SHAPES,
        characterVisuals: STARTER_HOLD_CHARACTER_VISUALS,
        theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
        focusEntityId: 'char_player_operative',
      });
      expect(session.getResidentStage()?.spaceId).toBe('space_player_chambers');
      const door = STARTER_HOLD_STAGE_DIRECTORY['space_glass_yard']?.props.find(
        (prop) => prop.propId === 'prop_chambers_door',
      );
      expect(door === undefined ? null : resolvePropShape(door, STARTER_HOLD_SHAPES)).toMatchObject(
        {
          ok: true,
          parts: [{ primitive: 'box', width: 1.2, height: 2.2, depth: 0.14 }],
        },
      );
    });
  });
});

describe('PlaySession with a direct focus body at a portal', () => {
  const DT = 1 / 60;

  it('crosses into the next room, swaps the stage that frame, and cuts the camera', () => {
    const { coordinator, session } = directDoorSession('open');
    expect(session.getResidentStage()?.spaceId).toBe('space_room');
    const before = session.frame(DT);
    const crossed = session.frame(DT, { steer: { steer: [0, 1], turn: null } });
    const walker = coordinator.getWorldState().entities['char_walker'];
    expect(walker?.spaceId).toBe('space_yard');
    expect(crossed.residentStage?.spaceId).toBe('space_yard');
    expect(crossed.releasedStageId).toBe('stage_space_room');
    expect(session.getLastTick()?.teleportEntityIds).toContain('char_walker');
    // The camera is placed for the new stage on that frame, looking at the body, not blending
    // from the room's look-at, which differs.
    const origin = session.getSpaceOrigin();
    const lookAt = crossed.renderFrame?.camera.lookAt;
    const previousLookAt = before.renderFrame?.camera.lookAt;
    if (lookAt === undefined || previousLookAt === undefined) {
      throw new Error('expected render frames on both sides of the crossing');
    }
    const expected = [0, 1, 2].map(
      (axis) => (walker?.position[axis] ?? Number.NaN) - (origin[axis] ?? 0),
    );
    lookAt.forEach((value, axis) => {
      expect(value).toBeCloseTo(expected[axis] ?? Number.NaN, 6);
    });
    expect(
      Math.hypot(...previousLookAt.map((value, axis) => value - (expected[axis] ?? 0))),
    ).toBeGreaterThan(1);
  });

  it('stays put and reports landing_blocked when every landing is covered', () => {
    const { coordinator, session } = directDoorSession('open', { blockLanding: true });
    const result = session.frame(DT, { steer: { steer: [0, 1], turn: null } });
    expect(coordinator.getWorldState().entities['char_walker']?.spaceId).toBe('space_room');
    expect(result.status).toBe('landing_blocked');
    expect(session.getStatus()).toBe('landing_blocked');
    // The refusal is live: a frame without one clears it.
    session.frame(DT, { steer: { steer: null, turn: null } });
    expect(session.getStatus()).toBe('ready');
  });

  it('tolerates a stage for a space the registry lacks', () => {
    const base = directDoorSession();
    const session = new PlaySession(base.coordinator, new RenderFrameBuilder(), {
      stages: new Map([
        ['space_room', makeStageBlueprint('space_room')],
        ['space_yard', makeStageBlueprint('space_yard')],
        ['space_unregistered', makeStageBlueprint('space_unregistered')],
      ]),
      shapes: makeShapeLibrary(),
      characterVisuals: [],
      theme: THEME,
      focusEntityId: 'char_walker',
    });
    expect(session.getResidentStage()?.spaceId).toBe('space_room');
  });

  it('does not cross a closed door', () => {
    const { coordinator, session } = directDoorSession('closed');
    for (let frame = 0; frame < 10; frame += 1) {
      session.frame(DT, { steer: { steer: [0, 1], turn: null } });
    }
    expect(coordinator.getWorldState().entities['char_walker']?.spaceId).toBe('space_room');
  });

  it('refuses a launch whose direct character starts in a space without a stage', () => {
    const coordinator = coordinatorFor(
      {
        epochId: 'epoch_play',
        packId: 'test_direct_missing_stage',
        packVersion: 1,
        imports: [],
        spaces: [
          {
            id: 'space_room',
            name: 'Room',
            kind: 'indoor_room',
            earshotRadiusMeters: 6,
            surfaceMaterial: 'stone',
            acousticClass: 'tight_interior',
            ambientMaskLoudness: 0.1,
            connectedSpaceIds: [],
            waypoints: [{ id: 'wp_inside', position: [0, 0, 0] }],
          },
          {
            id: 'space_cellar',
            name: 'Cellar',
            kind: 'indoor_room',
            earshotRadiusMeters: 6,
            surfaceMaterial: 'stone',
            acousticClass: 'tight_interior',
            ambientMaskLoudness: 0.1,
            connectedSpaceIds: [],
            waypoints: [{ id: 'wp_cellar', position: [0, 0, 0] }],
          },
        ],
        props: [],
        characters: [
          character('char_watcher', 'space_room', 'wp_inside'),
          { ...character('char_digger', 'space_cellar', 'wp_cellar'), locomotionMode: 'direct' },
        ],
      },
      'fast',
    );
    const before = coordinator.getWorldState();
    expect(
      () =>
        new PlaySession(coordinator, new RenderFrameBuilder(), {
          stages: new Map([['space_room', makeStageBlueprint('space_room')]]),
          shapes: makeShapeLibrary(),
          characterVisuals: [],
          theme: THEME,
          focusEntityId: 'char_watcher',
        }),
    ).toThrow(/Direct character 'char_digger' starts in space 'space_cellar', which has no stage/);
    expect(coordinator.getWorldState()).toBe(before);
  });
});
