import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  EpochVisualThemeSchema,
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
import { EpochModuleRegistry, type TelemetryClock } from '../../../src/domain/index.js';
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
import { createPlayInput } from '../../../src/interfaces/composition/playInput.js';
import {
  createResidentPlayLists,
  createSpaceTopology,
} from '../../../src/interfaces/composition/residentPlayLists.js';
import { createStageLab } from '../../../src/interfaces/composition/stageLabPanel.js';
import { makeShapeLibrary } from '../../support/makeShapeLibrary.js';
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

    input.keyDown('F3');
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

  it('pauses on F3, toggles lab on backtick, and free-cam keys require lab mode', () => {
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
    const origin = coordinator.getWorldState().entities['char_walker']?.position;
    input.keyDown('ArrowRight');
    expect(session.getFreeCamOffset()).toEqual([0, 0, 0]);
    input.keyDown('F3');
    expect(coordinator.getWorldState().paused).toBe(true);
    expect(session.getLabMode()).toBe(false);
    input.keyDown('ArrowRight');
    expect(session.getFreeCamOffset()).toEqual([0, 0, 0]);
    input.keyDown('Backquote');
    expect(session.getLabMode()).toBe(true);
    input.keyDown('F3');
    expect(coordinator.getWorldState().paused).toBe(true);
    input.keyDown('ArrowRight');
    expect(coordinator.getWorldState().entities['char_walker']?.position).toEqual(origin);
    expect(session.getFreeCamOffset()).toEqual([0.5, 0, 0]);
    const framed = session.frame(0);
    expect(framed.renderFrame?.camera.cameraMode).toBe('debug_free_cam');
    input.keyDown('Backquote');
    expect(session.getLabMode()).toBe(false);
    expect(coordinator.getWorldState().paused).toBe(true);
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

  it('walks the proving operative to a connected-room command and swaps the stage', () => {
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
      focusEntityId: 'char_player_operative',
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

    expect(session.getResidentStage()?.spaceId).toBe('space_player_chambers');
    expect(input.waypointIds()).toEqual([
      'wp_player_chambers_threshold',
      'wp_player_chambers_hearth',
      'wp_glass_yard_gate',
      'wp_glass_yard_threshold',
    ]);
    expect(input.activateWaypoint('wp_glass_yard_gate')).toBe('path');

    let releasedStageId: string | null = null;
    for (let frame = 0; frame < 600 && focusSpaceId() !== 'space_glass_yard'; frame += 1) {
      releasedStageId = session.frame(1 / 30).releasedStageId ?? releasedStageId;
    }
    expect(focusSpaceId()).toBe('space_glass_yard');
    expect(releasedStageId).toBe(STARTER_HOLD_STAGE_DIRECTORY['space_player_chambers']?.stageId);
    expect(session.getResidentStage()?.spaceId).toBe('space_glass_yard');
    expect(input.waypointIds()).toEqual([
      'wp_glass_yard_gate',
      'wp_glass_yard_threshold',
      'wp_player_chambers_threshold',
      'wp_player_chambers_hearth',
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
    const text = formatFrameReadout(40, 40, { live: 1, created: 2 }, null);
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
    input.keyDown('F3');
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
    append: (...nodes: FakeNode[]) => {
      node.children.push(...nodes);
    },
    replaceChildren: () => {
      node.children.length = 0;
    },
    addEventListener: () => undefined,
  };
  return node;
}
