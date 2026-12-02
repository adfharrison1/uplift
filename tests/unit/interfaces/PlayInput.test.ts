import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  controlBasis,
  type ControlYaw,
  EpochVisualThemeSchema,
  type PlayAction,
  PlaySession,
  RenderFrameBuilder,
  SimulationCoordinator,
  StageSceneBlueprintSchema,
} from '../../../src/application/index.js';
import {
  DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT,
  DEFAULT_HIGHGLASS_VISUAL_THEME,
  STARTER_HOLD_CHARACTER_VISUALS,
  STARTER_HOLD_PACK,
  STARTER_HOLD_SHAPES,
  STARTER_HOLD_STAGE_DIRECTORY,
} from '../../../src/content/index.js';
import {
  DIRECT_BODY_RADIUS_METERS,
  EpochModuleRegistry,
  type TelemetryClock,
} from '../../../src/domain/index.js';
import {
  FileSaveSlotRepository,
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
  NdjsonSessionTelemetry,
} from '../../../src/infrastructure/index.js';
import {
  createBridgeSaveStatus,
  createFrameReadoutLine,
  startCampaignFrameLoop,
} from '../../../src/interfaces/composition/browserMain.js';
import {
  createFrameReadout,
  formatFrameReadout,
} from '../../../src/interfaces/composition/frameReadout.js';
import { createBridgeSaveTransport } from '../../../src/interfaces/composition/bridgeTransport.js';
import {
  createInputState,
  type InputFrame,
  type KeyEventLike,
} from '../../../src/interfaces/composition/inputState.js';
import {
  createInputReadoutLine,
  createPlayInput,
  FREE_CAM_SPEED_METERS_PER_SECOND,
  formatInputReadout,
  type InputFrameContext,
  type PlayInputController,
} from '../../../src/interfaces/composition/playInput.js';
import {
  createResidentPlayLists,
  createSpaceTopology,
} from '../../../src/interfaces/composition/residentPlayLists.js';
import { createStageLab } from '../../../src/interfaces/composition/stageLabPanel.js';
import { makeShapeLibrary } from '../../support/makeShapeLibrary.js';
import { directDoorSession } from '../application/PlaySessionFixtures.js';
import {
  handleLocalDiskBridgeRequest,
  InMemoryDomAttributeSink,
  MAX_BRIDGE_BODY_BYTES,
  StageInspectorDomMirror,
} from '../../../src/interfaces/index.js';

function createClock(): TelemetryClock {
  return {
    nowIso(): string {
      return '2026-11-08T10:00:00.000Z';
    },
    elapsedSessionMs(): number {
      return 0;
    },
  };
}

function doorSession(
  portalState: 'open' | 'barred' = 'open',
  includeYardStage = true,
): {
  readonly coordinator: SimulationCoordinator;
  readonly session: PlaySession;
} {
  const registry = new EpochModuleRegistry();
  registry.registerPack({
    epochId: 'epoch_play',
    packId: 'test_play_input',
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
        connectedSpaceIds: ['space_yard'],
        waypoints: [{ id: 'wp_inside', position: [8, 0, 0] }],
      },
      {
        id: 'space_yard',
        name: 'Yard',
        kind: 'outdoor_area',
        earshotRadiusMeters: 12,
        surfaceMaterial: 'mud',
        acousticClass: 'open_court',
        ambientMaskLoudness: 0.2,
        connectedSpaceIds: ['space_room'],
        waypoints: [
          { id: 'wp_lane', position: [0, 0, 0] },
          { id: 'wp_door', position: [4, 0, 0] },
        ],
      },
    ],
    props: [
      {
        id: 'prop_door',
        name: 'Door',
        spaceId: 'space_yard',
        waypointId: 'wp_door',
        tier: 'interactive',
        initialState: {},
        portalState,
        portalTargetSpaceId: 'space_room',
        portalTargetWaypointId: 'wp_inside',
      },
    ],
    characters: [
      {
        id: 'char_walker',
        name: 'Walker',
        lineageId: 'lineage_walker',
        tier: 'role_routine',
        startingSpaceId: 'space_room',
        startingWaypointId: 'wp_inside',
        walkSpeedMetersPerSec: 1.4,
        yawSpeedRadiansPerSec: 6,
        listenerThreshold: 0.2,
        drives: { duty: 0.4 },
        emergencyVice: 'duty',
        inertiaPillars: [],
      },
      {
        id: 'char_other',
        name: 'Other',
        lineageId: 'lineage_other',
        tier: 'role_routine',
        startingSpaceId: 'space_yard',
        startingWaypointId: 'wp_lane',
        walkSpeedMetersPerSec: 1.4,
        yawSpeedRadiansPerSec: 6,
        listenerThreshold: 0.2,
        drives: { duty: 0.4 },
        emergencyVice: 'duty',
        inertiaPillars: [],
      },
    ],
  });
  const coordinator = new SimulationCoordinator({
    epochId: 'epoch_play',
    registry,
    telemetry: new InMemorySessionTelemetry('session_play', createClock()),
    saveRepository: new InMemorySaveSlotRepository(),
    clock: createClock(),
  });
  const stages = new Map<string, ReturnType<typeof roomStage>>([['space_room', roomStage()]]);
  if (includeYardStage) {
    stages.set('space_yard', yardStage());
  }
  const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
    stages,
    shapes: makeShapeLibrary('test_door'),
    characterVisuals: [],
    theme: EpochVisualThemeSchema.parse(theme()),
    focusEntityId: 'char_walker',
  });
  return { coordinator, session };
}

function theme() {
  return {
    id: 'theme_play',
    epochId: 'epoch_play',
    name: 'Play',
    stoneColorHex: '#888888',
    mudColorHex: '#887766',
    ironColorHex: '#666666',
    woodColorHex: '#775544',
    shadowTintHex: '#1a1f28',
    torchWarmHex: '#c4a574',
    ambientIntensity: 0.35,
    keyLightDirection: [-0.4, -1, -0.2] as const,
    keyLightIntensity: 1.1,
    desaturationFactor: 0.3,
    grimeIntensity: 0.2,
    fogDensity: 0.02,
    fogColorHex: '#1a1f28',
  };
}

function roomStage() {
  return StageSceneBlueprintSchema.parse({
    stageId: 'stage_space_room',
    spaceId: 'space_room',
    themeId: 'theme_play',
    footprint: { widthMeters: 12, depthMeters: 10, heightMeters: 4.5 },
    floorSemanticId: 'space_room.floor',
    wallSegments: [
      {
        segmentId: 'seg_01',
        compass: 'north',
        semanticId: 'space_room.wall.north.seg_01',
      },
    ],
    props: [
      {
        propId: 'prop_door',
        semanticId: 'space_room.prop.prop_door',
        kitbashId: 'test_door',
        position: [4, 0, 0],
        isPortal: true,
      },
    ],
    cameraVolumes: [
      {
        id: 'vol_room',
        spaceId: 'space_room',
        boundsMin: [-6, 0, -5],
        boundsMax: [6, 4.5, 5],
        offset: [0, 6, 8],
      },
    ],
  });
}

function yardStage() {
  return StageSceneBlueprintSchema.parse({
    stageId: 'stage_space_yard',
    spaceId: 'space_yard',
    themeId: 'theme_play',
    footprint: { widthMeters: 12, depthMeters: 10, heightMeters: 4.5 },
    floorSemanticId: 'space_yard.floor',
    wallSegments: [
      {
        segmentId: 'seg_01',
        compass: 'north',
        semanticId: 'space_yard.wall.north.seg_01',
      },
    ],
    props: [],
    cameraVolumes: [
      {
        id: 'vol_yard',
        spaceId: 'space_yard',
        boundsMin: [-6, 0, -5],
        boundsMax: [6, 4.5, 5],
        offset: [0, 6, 8],
      },
    ],
  });
}

function inputFrame(held: readonly PlayAction[], pressed: readonly PlayAction[] = []): InputFrame {
  return { held: new Set(held), pressed: new Set(pressed) };
}

const ROOM_STAGE = 'stage_space_room';
const YARD_STAGE = 'stage_space_yard';

function context(overrides: Partial<InputFrameContext> = {}): InputFrameContext {
  return {
    control: { stageId: ROOM_STAGE, yawDegrees: 0 },
    currentStageId: ROOM_STAGE,
    canDraw: true,
    dtSeconds: 1 / 60,
    ...overrides,
  };
}

function press(input: PlayInputController, ...actions: PlayAction[]): void {
  input.applyInputFrame(inputFrame([], actions), context());
}

function keyEvent(code: string, repeat = false): KeyEventLike {
  return {
    code,
    repeat,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    isComposing: false,
    target: { tagName: 'CANVAS' },
  };
}

function keyboardInput(): {
  readonly coordinator: SimulationCoordinator;
  readonly session: PlaySession;
  readonly input: PlayInputController;
} {
  const { coordinator, session } = doorSession();
  const input = createPlayInput({
    session,
    isPaused: () => coordinator.getWorldState().paused,
    isLabMode: () => session.getLabMode(),
    waypointIds: () => ['wp_inside'],
    entityIds: () => ['char_walker'],
    readPortalState: () => undefined,
    raycastFloor: () => null,
    raycastPortal: () => null,
    raycastPick: () => null,
    onPick: () => undefined,
  });
  return { coordinator, session, input };
}

function expectGround(
  actual: readonly [number, number, number],
  expected: readonly [number, number, number],
): void {
  actual.forEach((value, axis) => {
    expect(value).toBeCloseTo(expected[axis] ?? Number.NaN, 9);
  });
}

describe('play controls from the input frame', () => {
  it('toggles pause once for a held P, and F3 no longer pauses', () => {
    const { coordinator, input } = keyboardInput();
    const keys = createInputState();
    keys.keyDown(keyEvent('F3'));
    input.applyInputFrame(keys.fold(), context());
    expect(coordinator.getWorldState().paused).toBe(false);

    keys.keyDown(keyEvent('KeyP'));
    for (let frame = 0; frame < 4; frame += 1) {
      keys.keyDown(keyEvent('KeyP', true));
      input.applyInputFrame(keys.fold(), context());
    }
    expect(coordinator.getWorldState().paused).toBe(true);
    expect(input.statusText()).toBe('paused');
    keys.keyUp(keyEvent('KeyP'));
    keys.keyDown(keyEvent('KeyP'));
    input.applyInputFrame(keys.fold(), context());
    expect(coordinator.getWorldState().paused).toBe(false);
    expect(input.statusText()).toBe('ready');
  });

  it('keeps the lab status when P is pressed in lab mode', () => {
    const { coordinator, session, input } = keyboardInput();
    press(input, 'lab');
    press(input, 'pause');
    expect(session.getLabMode()).toBe(true);
    expect(coordinator.getWorldState().paused).toBe(true);
    expect(input.statusText()).toBe('lab');
  });

  it('toggles lab mode on backtick, shows lab as status, and reports each change', () => {
    const { coordinator, session } = doorSession();
    const changes: boolean[] = [];
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_inside'],
      entityIds: () => ['char_walker'],
      readPortalState: () => undefined,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
      onLabModeChange: (enabled) => {
        changes.push(enabled);
      },
    });
    press(input, 'lab');
    expect(session.getLabMode()).toBe(true);
    expect(coordinator.getWorldState().paused).toBe(true);
    expect(input.statusText()).toBe('lab');
    expect(session.frame(0).renderFrame?.camera.cameraMode).toBe('debug_free_cam');
    press(input, 'lab');
    expect(session.getLabMode()).toBe(false);
    expect(coordinator.getWorldState().paused).toBe(true);
    expect(input.statusText()).toBe('paused');
    press(input, 'pause');
    expect(coordinator.getWorldState().paused).toBe(false);
    expect(input.statusText()).toBe('ready');
    expect(changes).toEqual([true, false]);
  });

  it('toggles the session zoom on Z, including while paused', () => {
    const { session, input } = keyboardInput();
    press(input, 'zoom');
    expect(session.isZoomedOut()).toBe(true);
    press(input, 'pause');
    press(input, 'zoom');
    expect(session.isZoomedOut()).toBe(false);
    press(input, 'zoom');
    expect(session.isZoomedOut()).toBe(true);
  });

  it('counts each Space press once', () => {
    const { input } = keyboardInput();
    const keys = createInputState();
    for (let press = 0; press < 2; press += 1) {
      keys.keyDown(keyEvent('Space'));
      for (let frame = 0; frame < 3; frame += 1) {
        keys.keyDown(keyEvent('Space', true));
        input.applyInputFrame(keys.fold(), context());
      }
      keys.keyUp(keyEvent('Space'));
      input.applyInputFrame(keys.fold(), context());
    }
    expect(input.inputReadout()).toContain('use 2');
  });

  it('moves the free-cam 3 m along -X for one second of a held left arrow at yaw 0', () => {
    const { coordinator, session, input } = keyboardInput();
    const before = coordinator.getWorldState().entities;
    press(input, 'lab');
    for (let frame = 0; frame < 4; frame += 1) {
      input.applyInputFrame(inputFrame(['free_cam_left']), context({ dtSeconds: 0.25 }));
    }
    expectGround(session.getFreeCamOffset(), [-FREE_CAM_SPEED_METERS_PER_SECOND, 0, 0]);
    expect(coordinator.getWorldState().entities).toBe(before);
  });

  it('moves the free-cam along the yaw-90 control basis', () => {
    const { session, input } = keyboardInput();
    press(input, 'lab');
    input.applyInputFrame(
      inputFrame(['free_cam_forward']),
      context({ control: { stageId: ROOM_STAGE, yawDegrees: 90 }, dtSeconds: 0.25 }),
    );
    const [x, z] = controlBasis(90).forward;
    expectGround(session.getFreeCamOffset(), [x * 0.75, 0, z * 0.75]);
  });

  it('caps a stalled frame at 0.75 m of free-cam travel', () => {
    const { session, input } = keyboardInput();
    press(input, 'lab');
    input.applyInputFrame(
      inputFrame(['free_cam_right', 'free_cam_back']),
      context({ dtSeconds: 2 }),
    );
    const [x, y, z] = session.getFreeCamOffset();
    expect(y).toBe(0);
    expect(Math.hypot(x, z)).toBeLessThanOrEqual(0.75 + 1e-9);
    expect(Math.hypot(x, z)).toBeCloseTo(0.75, 9);
  });

  it('ignores the free-cam keys outside lab mode', () => {
    const { session, input } = keyboardInput();
    input.applyInputFrame(inputFrame(['free_cam_left']), context({ dtSeconds: 0.25 }));
    press(input, 'pause');
    input.applyInputFrame(inputFrame(['free_cam_left']), context({ dtSeconds: 0.25 }));
    expect(session.getFreeCamOffset()).toEqual([0, 0, 0]);
  });

  it('shows no steer while the stage cannot draw, then the latched forward', () => {
    const { input } = keyboardInput();
    const warming = input.applyInputFrame(inputFrame(['forward']), context({ canDraw: false }));
    expect(warming.steer).toBeNull();
    const drawn = input.applyInputFrame(
      inputFrame(['forward']),
      context({ control: { stageId: ROOM_STAGE, yawDegrees: 45 } }),
    );
    expect(drawn.latchedYawDegrees).toBe(0);
    expect(drawn.steer?.[0]).toBeCloseTo(0, 9);
    expect(drawn.steer?.[1]).toBeCloseTo(-1, 9);
  });

  it('re-latches to the new stage yaw after a release and re-press during a warm-up', () => {
    const { input } = keyboardInput();
    input.applyInputFrame(inputFrame(['forward']), context());
    const yard: ControlYaw = { stageId: YARD_STAGE, yawDegrees: 90 };
    const warm = { currentStageId: YARD_STAGE, canDraw: false };
    input.applyInputFrame(inputFrame(['forward']), context(warm));
    input.applyInputFrame(inputFrame([]), context({ ...warm, control: yard }));
    const repressed = input.applyInputFrame(
      inputFrame(['forward']),
      context({ ...warm, control: yard }),
    );
    expect(repressed.steer).toBeNull();
    expect(repressed.latchedYawDegrees).toBe(90);
    const drawn = input.applyInputFrame(
      inputFrame(['forward']),
      context({ control: yard, currentStageId: YARD_STAGE }),
    );
    const [x, z] = controlBasis(90).forward;
    expect(drawn.steer?.[0]).toBeCloseTo(x, 9);
    expect(drawn.steer?.[1]).toBeCloseTo(z, 9);
  });

  it('shows no steer while paused or in lab mode, including for a sideways key', () => {
    const { input } = keyboardInput();
    press(input, 'pause');
    for (const held of [['forward'], ['left']] as const) {
      const paused = input.applyInputFrame(inputFrame(held), context());
      expect(paused.steer).toBeNull();
    }
    press(input, 'pause');
    press(input, 'lab');
    const lab = input.applyInputFrame(inputFrame(['forward']), context());
    expect(lab.steer).toBeNull();
  });

  it('does not latch the previous stage yaw on a swap-frame first press', () => {
    const { input } = keyboardInput();
    const swap = input.applyInputFrame(
      inputFrame(['forward']),
      context({ currentStageId: YARD_STAGE }),
    );
    expect(swap.latchedYawDegrees).toBeNull();
    expect(swap.steer).toBeNull();
    const next = input.applyInputFrame(
      inputFrame(['forward']),
      context({ control: { stageId: YARD_STAGE, yawDegrees: 90 }, currentStageId: YARD_STAGE }),
    );
    expect(next.latchedYawDegrees).toBe(90);
  });

  it('never sets or clears the camera focus override', () => {
    const { session, input } = keyboardInput();
    const override = vi.spyOn(session, 'setCameraFocusOverride');
    const every: PlayAction[] = [
      'forward',
      'back',
      'left',
      'right',
      'use',
      'zoom',
      'pause',
      'lab',
      'free_cam_left',
      'free_cam_right',
      'free_cam_forward',
      'free_cam_back',
    ];
    for (let frame = 0; frame < 6; frame += 1) {
      input.applyInputFrame(inputFrame(every, every), context({ dtSeconds: 0.25 }));
      session.frame(1 / 60);
    }
    expect(override).not.toHaveBeenCalled();
    expect(session.getCameraFocusOverride()).toBeNull();
  });

  it('reads forward at yaw 0, then no steer and the Space count', () => {
    const { input } = keyboardInput();
    input.applyInputFrame(inputFrame(['forward']), context());
    expect(input.inputReadout()).toBe('steer 0.00, -1.00 · yaw 0 · zoom normal · use 0');
    press(input, 'use');
    press(input, 'use');
    press(input, 'zoom');
    expect(input.inputReadout()).toBe('steer none · yaw none · zoom out · use 2');
    input.applyInputFrame(inputFrame(['right']), context());
    expect(input.inputReadout()).toBe('steer 1.00, 0.00 · yaw 0 · zoom out · use 2');
    expect(
      formatInputReadout({
        steer: [-0.0001, 0.70710678],
        latchedYawDegrees: -0.2,
        zoomedOut: false,
        useCount: 0,
      }),
    ).toBe('steer 0.00, 0.71 · yaw 0 · zoom normal · use 0');
  });

  it('writes the input readout line only when its text changes, outside a live region', () => {
    const doc = { createElement: (): FakeNode => fakeNode(doc) };
    const panel = fakeNode(doc);
    const setText = createInputReadoutLine(panel as unknown as HTMLElement);
    const [line] = panel.children;
    expect(line?.dataset['devReadout']).toBe('input');
    expect(line?.attributes['aria-live']).toBeUndefined();
    expect(line?.attributes['role']).toBeUndefined();
    setText('steer none');
    expect(line?.textContent).toBe('steer none');
    if (line !== undefined) {
      line.textContent = 'untouched';
    }
    setText('steer none');
    expect(line?.textContent).toBe('untouched');
    setText('steer 0.00, -1.00');
    expect(line?.textContent).toBe('steer 0.00, -1.00');
  });
});

describe('the input frame drives a direct focus body', () => {
  const DT = 1 / 60;

  function chain(): {
    readonly fixture: ReturnType<typeof directDoorSession>;
    readonly input: PlayInputController;
    readonly step: (held: readonly PlayAction[], canDraw?: boolean) => void;
  } {
    const fixture = directDoorSession();
    const { coordinator, session } = fixture;
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => [],
      entityIds: () => ['char_walker'],
      readPortalState: () => undefined,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });
    // The same order as the page: apply the input frame, then step the session with its steer.
    const step = (held: readonly PlayAction[], canDraw = true): void => {
      const steer = input.applyInputFrame(
        inputFrame(held),
        context({ control: { stageId: ROOM_STAGE, yawDegrees: 0 }, canDraw, dtSeconds: DT }),
      );
      session.frame(DT, { steer });
    };
    return { fixture, input, step };
  }

  function walkerPosition(fixture: ReturnType<typeof directDoorSession>) {
    return fixture.coordinator.getWorldState().entities['char_walker']?.position;
  }

  it('walks the body along the latched forward while W is held', () => {
    const { fixture, step } = chain();
    const speed =
      fixture.coordinator.getWorldState().entities['char_walker']?.walkSpeedMetersPerSec ??
      Number.NaN;
    for (let frame = 0; frame < 60; frame += 1) {
      step(['forward']);
    }
    const position = walkerPosition(fixture);
    expect(position?.[0]).toBeCloseTo(8, 9);
    expect(position?.[2]).toBeCloseTo(-speed, 3);
  });

  it.each(['paused', 'lab mode', 'warming'] as const)('stands the body still while %s', (state) => {
    const { fixture, input, step } = chain();
    for (let frame = 0; frame < 10; frame += 1) {
      step(['forward']);
    }
    // Toggle the mode with its own key press first; the page then keeps holding W.
    if (state === 'paused') {
      input.applyInputFrame(inputFrame([], ['pause']), context());
    } else if (state === 'lab mode') {
      input.applyInputFrame(inputFrame([], ['lab']), context());
    }
    step(['forward'], state !== 'warming');
    const held = walkerPosition(fixture);
    expect(
      'directSteer' in (fixture.coordinator.getWorldState().entities['char_walker'] ?? {}),
    ).toBe(false);
    for (let frame = 0; frame < 10; frame += 1) {
      step(['forward'], state !== 'warming');
    }
    expect(walkerPosition(fixture)).toEqual(held);
  });
});

describe('the starter operative walks through the chambers door on keys', () => {
  const DT = 1 / 60;

  /** The starter launch driven like the page: input frame, then the session with its steer. */
  function starterWalk(
    portalState: 'open' | 'ajar' | 'closed' | 'barred',
    posternState?: 'open' | 'ajar' | 'closed' | 'barred',
  ) {
    const registry = new EpochModuleRegistry();
    registry.registerPack(STARTER_HOLD_PACK);
    const coordinator = new SimulationCoordinator({
      epochId: STARTER_HOLD_PACK.epochId,
      registry,
      telemetry: new InMemorySessionTelemetry('session_starter_walk', createClock()),
      saveRepository: new InMemorySaveSlotRepository(),
      clock: createClock(),
    });
    const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
      stages: new Map(Object.entries(STARTER_HOLD_STAGE_DIRECTORY)),
      shapes: STARTER_HOLD_SHAPES,
      characterVisuals: STARTER_HOLD_CHARACTER_VISUALS,
      theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
      focusEntityId: 'char_player_operative',
    });
    if (portalState !== 'open') {
      expect(coordinator.requestSetPortalState('prop_chambers_door', portalState)).toBe('updated');
    }
    if (posternState !== undefined) {
      expect(coordinator.requestSetPortalState('prop_record_hall_postern', posternState)).toBe(
        'updated',
      );
    }
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => [],
      entityIds: () => [],
      readPortalState: (propId) => coordinator.getWorldState().props[propId]?.portalState,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });
    let control: ControlYaw | null = null;
    const operative = () => coordinator.getWorldState().entities['char_player_operative'];
    /** Holds the keys for up to `frames` frames, stopping early once `until` holds. */
    const hold = (
      keys: readonly PlayAction[],
      frames: number,
      until: () => boolean = () => false,
    ): void => {
      for (let frame = 0; frame < frames && !until(); frame += 1) {
        const steer = input.applyInputFrame(inputFrame(keys), {
          control,
          currentStageId: session.getResidentStage()?.stageId ?? null,
          canDraw: true,
          dtSeconds: DT,
        });
        const result = session.frame(DT, { steer });
        const stage = result.residentStage;
        control =
          result.renderFrame === null || stage === null
            ? null
            : { stageId: stage.stageId, yawDegrees: result.renderFrame.camera.controlYawDegrees };
      }
    };
    return { coordinator, session, input, hold, operative };
  }

  it('walks screen-left on A alone and screen-right on D alone, facing the travel', () => {
    const { hold, operative } = starterWalk('open');
    const start = operative()?.position ?? [Number.NaN, Number.NaN, Number.NaN];
    const speed = operative()?.walkSpeedMetersPerSec ?? Number.NaN;
    // The first frame has no control yaw to latch yet, so the body walks the other 29.
    hold(['left'], 30);
    expect(operative()?.position[0]).toBeCloseTo(start[0] - (speed * 29) / 60, 6);
    expect(operative()?.position[2]).toBeCloseTo(start[2], 9);
    expect(operative()?.yawRadians).toBeCloseTo(-Math.PI / 2, 9);
    // A move key stays held, so the latch holds and every frame walks; a second covers the reversal.
    hold(['right'], 60);
    expect(operative()?.position[0]).toBeCloseTo(start[0] + (speed * 31) / 60, 6);
    expect(operative()?.yawRadians).toBeCloseTo(Math.PI / 2, 9);
    expect(operative()?.spaceId).toBe('space_player_chambers');
  });

  it.each(['open', 'ajar'] as const)(
    'crosses into the yard with S and back into the chambers with W when %s',
    (state) => {
      const { session, hold, operative } = starterWalk(state);
      const inYard = () => operative()?.spaceId === 'space_glass_yard';
      expect(operative()?.spaceId).toBe('space_player_chambers');
      // From the hearth, W+A then S+A heads for the chambers threshold, where S+A crosses.
      hold(['forward', 'left'], 60);
      hold(['back', 'left'], 120, inYard);
      expect(operative()?.spaceId).toBe('space_glass_yard');
      expect(session.getResidentStage()?.spaceId).toBe('space_glass_yard');
      // The body landed on the yard threshold. Release past the crossing lockout, then W crosses back.
      hold([], 30);
      expect(operative()?.spaceId).toBe('space_glass_yard');
      hold(['forward'], 60, () => !inYard());
      expect(operative()?.spaceId).toBe('space_player_chambers');
      expect(session.getResidentStage()?.spaceId).toBe('space_player_chambers');
    },
  );

  it('crosses the ajar hall door both ways while keeping the held direction', () => {
    const { session, hold, operative } = starterWalk('open');
    const inHall = () => operative()?.spaceId === 'space_record_hall';
    hold(['forward', 'left'], 60);
    hold(['forward'], 80, inHall);
    expect(inHall()).toBe(true);
    expect(session.getResidentStage()?.spaceId).toBe('space_record_hall');
    hold([], 30);
    hold(['back'], 60, () => operative()?.spaceId === 'space_player_chambers');
    expect(operative()?.spaceId).toBe('space_player_chambers');
    expect(session.getResidentStage()?.spaceId).toBe('space_player_chambers');
  });

  it('walks into the registered crate stack and record clerk without penetrating either', () => {
    const stackRun = starterWalk('open');
    stackRun.hold(['back'], 60);
    stackRun.hold(['right'], 120);
    const stackStop = stackRun.operative()?.position;
    expect(stackStop?.[0]).toBeGreaterThan(10);
    expect(stackStop?.[0]).toBeLessThan(10.5);
    expect(stackStop?.[2]).toBeCloseTo(2.4, 1);
    stackRun.hold(['right'], 60);
    expect(stackRun.operative()?.position[0]).toBeCloseTo(stackStop?.[0] ?? Number.NaN, 2);

    const clerkRun = starterWalk('open');
    clerkRun.hold(['forward', 'left'], 60);
    clerkRun.hold(['forward'], 80, () => clerkRun.operative()?.spaceId === 'space_record_hall');
    expect(clerkRun.operative()?.spaceId).toBe('space_record_hall');
    clerkRun.hold(['right', 'forward'], 120);
    const operative = clerkRun.operative();
    const clerk = clerkRun.coordinator.getWorldState().entities['char_record_clerk'];
    expect(operative?.spaceId).toBe('space_record_hall');
    expect(clerk?.spaceId).toBe('space_record_hall');
    const gap = Math.hypot(
      (operative?.position[0] ?? Number.NaN) - (clerk?.position[0] ?? Number.NaN),
      (operative?.position[2] ?? Number.NaN) - (clerk?.position[2] ?? Number.NaN),
    );
    expect(gap).toBeGreaterThan(DIRECT_BODY_RADIUS_METERS);
    expect(gap).toBeLessThan(1);
  });

  it('keeps the closed postern shut from the hall and yard, then opens the hall-to-yard loop', () => {
    const { coordinator, session, hold, operative } = starterWalk('open', 'closed');
    const inHall = () => operative()?.spaceId === 'space_record_hall';
    const inYard = () => operative()?.spaceId === 'space_glass_yard';
    hold(['forward', 'left'], 60);
    hold(['forward'], 80, inHall);
    expect(inHall()).toBe(true);
    hold(['forward'], 240);
    expect(inHall()).toBe(true);
    expect(operative()?.position[2]).toBeGreaterThan(-2.5);
    expect(coordinator.requestSetPortalState('prop_record_hall_postern', 'open')).toBe('updated');
    hold(['forward'], 60, inYard);
    expect(inYard()).toBe(true);
    expect(session.getResidentStage()?.spaceId).toBe('space_glass_yard');

    expect(coordinator.requestSetPortalState('prop_record_hall_postern', 'closed')).toBe('updated');
    hold(['back'], 60);
    expect(inYard()).toBe(true);
    expect(operative()?.position[2]).toBeLessThan(3.5);
    expect(coordinator.requestSetPortalState('prop_record_hall_postern', 'open')).toBe('updated');
    hold(['back'], 60, () => !inYard());
    expect(operative()?.spaceId).toBe('space_record_hall');
    expect(session.getResidentStage()?.spaceId).toBe('space_record_hall');
  });

  it('lets the pointer, the stage lab and the inspector use the chambers door, whose registry prop is in the yard', () => {
    // The launch itself accepts the shared prop: the session was built with both stages.
    const { coordinator, session } = starterWalk('open');
    const chambers = STARTER_HOLD_STAGE_DIRECTORY['space_player_chambers'];
    const door = chambers?.props.find((prop) => prop.propId === 'prop_chambers_door');
    expect(door?.isPortal).toBe(true);
    expect(session.getResidentStage()?.stageId).toBe(chambers?.stageId);

    // A portal click on the chambers-side leaf, through the real play input.
    const pointer = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => [],
      entityIds: () => [],
      readPortalState: (propId) => coordinator.getWorldState().props[propId]?.portalState,
      raycastFloor: () => null,
      raycastPortal: () => ({ propId: 'prop_chambers_door', semanticId: door?.semanticId ?? '' }),
      raycastPick: () => null,
      onPick: () => undefined,
    });
    pointer.pointerDown();
    expect(pointer.statusText()).toBe('updated');
    expect(coordinator.getWorldState().props['prop_chambers_door']?.portalState).toBe('ajar');

    // The stage lab and its inspector mirror pick the same leaf by its chambers semantic id.
    const sink = new InMemoryDomAttributeSink();
    session.setLabMode(true);
    const lab = createStageLab({
      mirror: new StageInspectorDomMirror(sink),
      isPaused: () => coordinator.getWorldState().paused,
      getStage: () => session.getResidentStage(),
      getVisuals: () => STARTER_HOLD_CHARACTER_VISUALS,
      requestPortal: (propId, portalState) =>
        coordinator.requestSetPortalState(propId, portalState),
      transport: () => undefined,
    });
    lab.pick(door?.semanticId ?? '', 'debug_free_cam');
    expect(sink.getAttribute('data-selected-semantic-id')).toBe(door?.semanticId);
    // Paused, the lab's portal request is refused like any paused request.
    expect(lab.requestSelectedPortal('barred')).toBe('paused');
  });

  it.each(['closed', 'barred'] as const)(
    'stays in the chambers and is held by the leaf when %s',
    (state) => {
      const { hold, operative } = starterWalk(state);
      // W+A then S+A for a second each ends on the chambers threshold, under the leaf; S then
      // walks straight at the closed leaf, whose half-depth is 0.07 plus 0.03 slop.
      hold(['forward', 'left'], 60);
      hold(['back', 'left'], 60);
      hold(['back'], 120);
      const body = operative();
      expect(body?.spaceId).toBe('space_player_chambers');
      const stop = 1.6 - 0.1 - DIRECT_BODY_RADIUS_METERS;
      // It walked up to the leaf and stopped there, rather than standing still all along.
      expect(body?.position[2]).toBeLessThanOrEqual(stop + 1e-6);
      expect(body?.position[2]).toBeGreaterThan(stop - 0.05);
    },
  );
});

describe('play input and the stage lab', () => {
  it('updates a portal from a pointer hit and does not raycast the floor or portal while paused', () => {
    const { coordinator, session } = doorSession();
    let floorCasts = 0;
    let portalCasts = 0;
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_inside'],
      entityIds: () => ['char_walker'],
      readPortalState: (propId) => coordinator.getWorldState().props[propId]?.portalState,
      raycastFloor: () => {
        floorCasts += 1;
        return { x: 0, z: 0 };
      },
      raycastPortal: () => {
        portalCasts += 1;
        return { propId: 'prop_door', semanticId: 'space_room.prop.prop_door' };
      },
      raycastPick: () => null,
      onPick: () => undefined,
    });
    input.pointerDown();
    expect(portalCasts).toBe(1);
    expect(floorCasts).toBe(0);
    expect(input.statusText()).toBe('updated');
    expect(coordinator.getWorldState().props['prop_door']?.portalState).toBe('ajar');

    press(input, 'pause');
    input.pointerDown();
    expect(portalCasts).toBe(1);
    expect(floorCasts).toBe(0);
    expect(coordinator.getWorldState().props['prop_door']?.portalState).toBe('ajar');
  });

  it('does not move a focus entity who has left the drawn stage', () => {
    const { coordinator, session } = doorSession('open', false);
    session.setFocusEntity('char_other');
    const input = createPlayInput({
      session,
      isPaused: () => false,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_lane', 'wp_door'],
      entityIds: () => ['char_other'],
      readPortalState: () => undefined,
      raycastFloor: () => ({ x: -4, z: 0 }),
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });
    input.pointerDown();
    expect(coordinator.getWorldState().entities['char_other']?.activePath).toEqual([]);
  });

  it('adds the space origin to a stage-local floor hit', () => {
    const { session } = doorSession();
    const input = createPlayInput({
      session,
      isPaused: () => false,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_inside'],
      entityIds: () => ['char_walker'],
      readPortalState: () => undefined,
      raycastFloor: () => ({ x: 0, z: 0 }),
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });
    input.pointerDown();
    expect(session.getSpaceOrigin()).toEqual([8, 0, 0]);
    expect(input.statusText()).toBe('already_there');
  });

  it('shows paused for a waypoint command and does not dispatch', () => {
    const { coordinator, session } = doorSession();
    let dispatches = 0;
    const dispatch = coordinator.dispatchEffects.bind(coordinator);
    coordinator.dispatchEffects = (effects, options) => {
      dispatches += 1;
      return dispatch(effects, options);
    };
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_lane'],
      entityIds: () => ['char_walker'],
      readPortalState: () => undefined,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });
    expect(input.activateWaypoint('wp_lane')).toBe('path');
    expect(dispatches).toBe(1);
    const planned = coordinator.getWorldState().entities['char_walker']?.activePath;
    const doc = {
      createElement(): FakeNode {
        return fakeNode(doc);
      },
    };
    const panel = fakeNode(doc);
    input.attach(panel as unknown as HTMLElement);
    session.setPaused(true);
    expect(input.activateWaypoint('wp_lane')).toBe('paused');
    expect(input.statusText()).toBe('paused');
    expect(panel.children[0]?.textContent).toBe('paused');
    expect(dispatches).toBe(1);
    expect(coordinator.getWorldState().entities['char_walker']?.activePath).toBe(planned);
  });

  it('mirrors a paused pick and does not change a portal from the stage panel while paused', () => {
    const sink = new InMemoryDomAttributeSink();
    const { coordinator, session } = doorSession();
    let released: string | null = null;
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_inside'],
      entityIds: () => ['char_walker', 'char_other'],
      readPortalState: (propId) => coordinator.getWorldState().props[propId]?.portalState,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
      onFocusStage: (releasedStageId) => {
        released = releasedStageId;
      },
    });
    const lab = createStageLab({
      mirror: new StageInspectorDomMirror(sink),
      isPaused: () => coordinator.getWorldState().paused,
      getStage: () => session.getResidentStage(),
      getVisuals: () => [],
      requestPortal: (propId, portalState) => input.requestPortal(propId, portalState),
      transport: () => undefined,
    });
    session.setLabMode(true);
    lab.pick('space_room.prop.prop_door', 'debug_free_cam');
    expect(sink.getAttribute('data-active-space-id')).toBe('space_room');
    expect(sink.getAttribute('data-hovered-semantic-id')).toBe('space_room.prop.prop_door');
    expect(sink.getAttribute('data-selected-semantic-id')).toBe('space_room.prop.prop_door');
    expect(sink.getAttribute('data-debug-paused')).toBe('true');
    expect(sink.getAttribute('data-camera-mode')).toBe('debug_free_cam');
    expect(lab.requestSelectedPortal('closed')).toBe('paused');
    expect(coordinator.getWorldState().props['prop_door']?.portalState).toBe('open');
    lab.clearSelection();
    expect(lab.selection()).toBeNull();
    expect(lab.requestSelectedPortal('closed')).toBeNull();
    expect(sink.getAttribute('data-selected-semantic-id')).toBeNull();
    expect(sink.getAttribute('data-hovered-semantic-id')).toBeNull();
    expect(sink.getAttribute('data-camera-mode')).toBe('tracking_volume');
    lab.pick('space_room.prop.prop_door', 'debug_free_cam');
    input.setFocus('char_other');
    expect(released).toBe('stage_space_room');
    expect(session.getResidentStage()?.spaceId).toBe('space_yard');
    expect(session.getFocusEntityId()).toBe('char_other');
  });

  it('lists a text command for every waypoint in the active space', () => {
    const { coordinator, session } = doorSession();
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_inside', 'wp_lane'],
      entityIds: () => ['char_walker'],
      readPortalState: () => undefined,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });
    const doc = {
      createElement(): FakeNode {
        return fakeNode(doc);
      },
    };
    const panel = fakeNode(doc);
    input.attach(panel as unknown as HTMLElement);
    expect(panel.children[1]?.children.map((button) => button.textContent)).toEqual([
      'wp_inside',
      'wp_lane',
    ]);
  });

  // The operative is walked directly, so the waypoint command runs on the yard walker.
  it('walks the proving yard walker to a connected-room command and swaps the stage', () => {
    const registry = new EpochModuleRegistry();
    registry.registerPack(STARTER_HOLD_PACK);
    const coordinator = new SimulationCoordinator({
      epochId: STARTER_HOLD_PACK.epochId,
      registry,
      telemetry: new InMemorySessionTelemetry('session_connected_room', createClock()),
      saveRepository: new InMemorySaveSlotRepository(),
      clock: createClock(),
    });
    const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
      stages: new Map(Object.entries(STARTER_HOLD_STAGE_DIRECTORY)),
      shapes: STARTER_HOLD_SHAPES,
      characterVisuals: STARTER_HOLD_CHARACTER_VISUALS,
      theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
      focusEntityId: 'char_yard_walker',
    });
    const focusSpaceId = (): string | undefined =>
      coordinator.getWorldState().entities[session.getFocusEntityId()]?.spaceId;
    const lists = createResidentPlayLists({
      focusSpaceId,
      entities: () => coordinator.getWorldState().entities,
      ...createSpaceTopology(registry.getAllSpaces()),
    });
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => lists.waypointIds(),
      entityIds: () => lists.entityIds(),
      readPortalState: (propId) => coordinator.getWorldState().props[propId]?.portalState,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });

    expect(session.getResidentStage()?.spaceId).toBe('space_glass_yard');
    expect(input.waypointIds()).toEqual([
      'wp_glass_yard_gate',
      'wp_glass_yard_threshold',
      'wp_glass_yard_postern',
      'wp_player_chambers_threshold',
      'wp_player_chambers_hearth',
      'wp_player_chambers_archway',
      'wp_record_hall_entry',
      'wp_record_hall_desk',
      'wp_record_hall_postern',
    ]);
    expect(input.activateWaypoint('wp_player_chambers_hearth')).toBe('path');

    let releasedStageId: string | null = null;
    for (let frame = 0; frame < 600 && focusSpaceId() !== 'space_player_chambers'; frame += 1) {
      releasedStageId = session.frame(1 / 30).releasedStageId ?? releasedStageId;
    }
    expect(focusSpaceId()).toBe('space_player_chambers');
    expect(releasedStageId).toBe(STARTER_HOLD_STAGE_DIRECTORY['space_glass_yard']?.stageId);
    expect(session.getResidentStage()?.spaceId).toBe('space_player_chambers');
    expect(input.waypointIds()).toEqual([
      'wp_player_chambers_threshold',
      'wp_player_chambers_hearth',
      'wp_player_chambers_archway',
      'wp_glass_yard_gate',
      'wp_glass_yard_threshold',
      'wp_glass_yard_postern',
      'wp_record_hall_entry',
      'wp_record_hall_desk',
      'wp_record_hall_postern',
    ]);
  });

  it('writes the dev frame readout as text and resets its peak from the command', () => {
    const listeners: Array<() => void> = [];
    const doc = {
      createElement(): FakeNode {
        const node = fakeNode(doc);
        node.addEventListener = (_type, listener) => {
          listeners.push(listener);
        };
        return node;
      },
    };
    const panel = fakeNode(doc);
    const readout = createFrameReadout();
    const setText = createFrameReadoutLine(panel as unknown as HTMLElement, readout);
    const [line, reset] = panel.children;
    expect(line?.dataset['devReadout']).toBe('frame');
    expect(line?.attributes['aria-live']).toBeUndefined();
    expect(reset?.dataset['devReadout']).toBe('reset');
    expect(reset?.textContent).toBe('reset peak');

    readout.record(0, 40);
    const text = formatFrameReadout(readout.windowStats(), 40, { live: 1, created: 2 }, null);
    setText(text);
    expect(line?.textContent).toBe(text);
    expect((line?.style as { whiteSpace?: string } | undefined)?.whiteSpace).toBe('pre-line');
    expect(listeners).toHaveLength(1);
    listeners[0]?.();
    expect(readout.peakMs()).toBe(0);
  });

  it('shows missing_stage when the focus space has no stage', () => {
    const { session } = doorSession('open', false);
    const input = createPlayInput({
      session,
      isPaused: () => false,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_inside'],
      entityIds: () => ['char_walker', 'char_other'],
      readPortalState: () => undefined,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });
    input.setFocus('char_other');
    expect(session.getStatus()).toBe('missing_stage');
    expect(input.statusText()).toBe('missing_stage');
    expect(session.getResidentStage()?.spaceId).toBe('space_room');
  });

  it('does not save a blueprint while the simulation is playing', () => {
    let calls = 0;
    const lab = createStageLab({
      mirror: new StageInspectorDomMirror(new InMemoryDomAttributeSink()),
      isPaused: () => false,
      getStage: () => DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT,
      getVisuals: () => STARTER_HOLD_CHARACTER_VISUALS,
      requestPortal: () => 'ready',
      transport: () => {
        calls += 1;
      },
    });
    lab.saveStage();
    const visual = STARTER_HOLD_CHARACTER_VISUALS[0];
    expect(visual).toBeDefined();
    if (visual === undefined) {
      return;
    }
    lab.saveVisual(visual.characterId);
    expect(calls).toBe(0);
  });

  it('shows collision footprints as a paused lab toggle', () => {
    let paused = false;
    const lab = createStageLab({
      mirror: new StageInspectorDomMirror(new InMemoryDomAttributeSink()),
      isPaused: () => paused,
      getStage: () => DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT,
      getVisuals: () => STARTER_HOLD_CHARACTER_VISUALS,
      requestPortal: () => 'ready',
      transport: () => undefined,
    });
    const doc = { createElement: (): FakeNode => fakeNode(doc) };
    const panel = fakeNode(doc);
    lab.attach(panel as unknown as HTMLElement);
    const toggle = panel.children.find((child) => child.textContent === 'Show collision outlines');
    expect(toggle?.attributes['aria-pressed']).toBe('false');
    toggle?.events.get('click')?.();
    expect(lab.collisionFootprintsVisible()).toBe(false);
    paused = true;
    toggle?.events.get('click')?.();
    expect(lab.collisionFootprintsVisible()).toBe(true);
    expect(toggle?.textContent).toBe('Hide collision outlines');
    expect(toggle?.attributes['aria-pressed']).toBe('true');
    toggle?.events.get('click')?.();
    expect(lab.collisionFootprintsVisible()).toBe(false);
    expect(toggle?.textContent).toBe('Show collision outlines');
    paused = false;
    toggle?.events.get('click')?.();
    expect(lab.collisionFootprintsVisible()).toBe(false);
  });

  it('retains an accessible save error through frame synchronization and replaces it on explicit retry', async () => {
    const { coordinator, session } = doorSession();
    const input = createPlayInput({
      session,
      isPaused: () => coordinator.getWorldState().paused,
      isLabMode: () => session.getLabMode(),
      waypointIds: () => ['wp_inside'],
      entityIds: () => ['char_walker'],
      readPortalState: () => undefined,
      raycastFloor: () => null,
      raycastPortal: () => null,
      raycastPick: () => null,
      onPick: () => undefined,
    });
    const doc = { createElement: (): FakeNode => fakeNode(doc) };
    const panel = fakeNode(doc);
    input.attach(panel as unknown as HTMLElement);
    const setStatus = createBridgeSaveStatus(panel as unknown as HTMLElement);
    const status = panel.children.find((node) => node.dataset['bridgeSaveStatus'] !== undefined);
    if (status === undefined) throw new Error('Missing bridge save status element');
    expect(status.attributes).toMatchObject({
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'true',
    });
    expect(status).not.toBe(panel.children[0]);
    let succeeds = false;
    const transport = createBridgeSaveTransport({
      getToken: () => 'a'.repeat(64),
      fetch: async () => ({ ok: succeeds, status: succeeds ? 200 : 500 }),
      setStatus,
    });
    const request = {
      method: 'PUT' as const,
      url: '/api/scene-blueprints/stage_test',
      rawBody: '{}',
    };
    transport(request);
    expect(status.textContent).toBe('Saving');
    await vi.waitFor(() => expect(status.textContent).toMatch(/save failed/i), { interval: 1 });
    const failure = status.textContent;
    press(input, 'pause');
    input.activateWaypoint('wp_inside');
    for (let frame = 0; frame < 3; frame += 1) {
      session.frame(0);
      input.sync();
    }
    expect(status.textContent).toBe(failure);
    expect(panel.children[0]?.textContent).toBe('paused');
    succeeds = true;
    transport(request);
    expect(status.textContent).toBe('Saving');
    await vi.waitFor(() => expect(status.textContent).toBe('Saved'), { interval: 1 });
    input.sync();
    expect(status.textContent).toBe('Saved');
    // Status strings are rendered as text, not interpreted markup.
    setStatus('<img src=x onerror=alert(1)>');
    expect(status.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(status.children).toEqual([]);
  });

  it('saves the stage blueprint through the scene-blueprint disk route', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'uplift-play-input-'));
    try {
      const telemetry = new NdjsonSessionTelemetry(join(tempDir, 'logs'));
      const saves = new FileSaveSlotRepository(join(tempDir, 'saves'));
      const sceneBlueprintsDir = join(tempDir, 'stages');
      const characterVisualsDir = join(tempDir, 'characters');
      const lab = createStageLab({
        mirror: new StageInspectorDomMirror(new InMemoryDomAttributeSink()),
        isPaused: () => true,
        getStage: () => DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT,
        getVisuals: () => [],
        requestPortal: () => 'ready',
        transport: (request) => {
          const response = handleLocalDiskBridgeRequest(
            { method: request.method, url: request.url, rawBody: request.rawBody },
            telemetry,
            saves,
            MAX_BRIDGE_BODY_BYTES,
            { sceneBlueprintsDir, characterVisualsDir },
          );
          expect(response.statusCode).toBe(200);
          expect(response.body['blueprint']).toEqual(DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT);
        },
      });
      lab.saveStage();
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('saves a character visual through the character-visual disk route', () => {
    const visual = STARTER_HOLD_CHARACTER_VISUALS[0];
    expect(visual).toBeDefined();
    if (visual === undefined) {
      return;
    }
    const tempDir = mkdtempSync(join(tmpdir(), 'uplift-play-visual-'));
    try {
      const telemetry = new NdjsonSessionTelemetry(join(tempDir, 'logs'));
      const saves = new FileSaveSlotRepository(join(tempDir, 'saves'));
      const lab = createStageLab({
        mirror: new StageInspectorDomMirror(new InMemoryDomAttributeSink()),
        isPaused: () => true,
        getStage: () => null,
        getVisuals: () => STARTER_HOLD_CHARACTER_VISUALS,
        requestPortal: () => 'ready',
        transport: (request) => {
          const response = handleLocalDiskBridgeRequest(
            { method: request.method, url: request.url, rawBody: request.rawBody },
            telemetry,
            saves,
            MAX_BRIDGE_BODY_BYTES,
            {
              sceneBlueprintsDir: join(tempDir, 'stages'),
              characterVisualsDir: join(tempDir, 'characters'),
            },
          );
          expect(response.statusCode).toBe(200);
          expect(request.url).toBe(`/api/character-visuals/${visual.characterId}`);
          expect(response.body['visual']).toEqual(visual);
        },
      });
      lab.saveVisual(visual.characterId);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
  it('re-arms the animation frame after a tick throws', () => {
    let scheduled = 0;
    let calls = 0;
    let recorded = '';
    const windowLike = {
      requestAnimationFrame(callback: (nowMs: number) => void): number {
        scheduled += 1;
        if (calls === 0) {
          callback(16);
        }
        return scheduled;
      },
    };
    startCampaignFrameLoop(
      windowLike,
      () => {
        calls += 1;
        if (calls === 1) {
          throw new Error('boom');
        }
      },
      (error) => {
        recorded = error instanceof Error ? error.message : String(error);
      },
    );
    expect(scheduled).toBeGreaterThanOrEqual(2);
    expect(calls).toBe(1);
    expect(recorded).toBe('boom');
  });
});

interface FakeNode {
  readonly style: {
    position: string;
    top: string;
    left: string;
    color: string;
    font: string;
  };
  readonly dataset: Record<string, string>;
  readonly attributes: Record<string, string>;
  setAttribute: (name: string, value: string) => void;
  textContent: string;
  type: string;
  readonly ownerDocument: { createElement: (tag: string) => FakeNode };
  readonly children: FakeNode[];
  readonly events: Map<string, () => void>;
  append: (...nodes: FakeNode[]) => void;
  replaceChildren: () => void;
  addEventListener: (type: string, listener: () => void) => void;
}

function fakeNode(doc: { createElement: (tag: string) => FakeNode }): FakeNode {
  const node: FakeNode = {
    style: { position: '', top: '', left: '', color: '', font: '' },
    dataset: {},
    attributes: {},
    setAttribute: (name, value) => {
      node.attributes[name] = value;
    },
    textContent: '',
    type: '',
    ownerDocument: doc,
    children: [],
    events: new Map(),
    append: (...nodes: FakeNode[]) => {
      node.children.push(...nodes);
    },
    replaceChildren: () => {
      node.children.length = 0;
    },
    addEventListener: (type, listener) => {
      node.events.set(type, listener);
    },
  };
  return node;
}
