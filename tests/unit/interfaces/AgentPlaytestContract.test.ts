import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FOOTPRINT_SLOP_METERS,
  PlaySession,
  RenderFrameBuilder,
  resolvePropShape,
  SimulationCoordinator,
  type StageSceneBlueprint,
  StageSceneBlueprintSchema,
} from '../../../src/application/index.js';
import {
  DEFAULT_HIGHGLASS_VISUAL_THEME,
  STARTER_HOLD_CHARACTER_VISUALS,
  STARTER_HOLD_PACK,
  STARTER_HOLD_SHAPES,
  STARTER_HOLD_STAGE_DIRECTORY,
} from '../../../src/content/index.js';
import {
  EpochModuleRegistry,
  hashWorldState,
  type TelemetryClock,
} from '../../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../../src/infrastructure/index.js';
import {
  AGENT_PLAYTEST_GLOBAL,
  AGENT_PLAYTEST_PAGE_LIMIT,
  type AgentPlaytestContract,
  type AgentPlaytestPorts,
  type ContractError,
  createAgentPlaytestContract,
  createAgentPlaytestPorts,
  type EntityRecord,
  installAgentPlaytestContract,
  type Page,
  VertexBounds,
} from '../../../src/interfaces/composition/agentPlaytestContract.js';
import {
  createDrawnFrameRecorder,
  loadAgentPlaytestContract,
  recordAgentPlaytestLoadFailure,
  startCampaignFrameLoop,
} from '../../../src/interfaces/composition/browserMain.js';
import { createFrameReadout } from '../../../src/interfaces/composition/frameReadout.js';
import {
  createStageResidency,
  drawableGraph,
  stepCampaignFrame,
} from '../../../src/interfaces/composition/stageResidency.js';
import {
  applyRenderFrameToScene,
  type BuiltStageScene,
  buildStageSceneGraph,
  disposeSceneGraph,
} from '../../../src/interfaces/three/ChiaroscuroStageRenderer.js';
import { createStageResourceCache } from '../../../src/interfaces/three/StageResourceCache.js';

const FRAME_SECONDS = 1 / 60;
const CSS_WIDTH = 1280;
const CSS_HEIGHT = 720;
const CHAMBERS = 'space_player_chambers';
const YARD_WALKER = 'char_yard_walker';
const OPERATIVE = 'char_player_operative';
const YARD = 'space_glass_yard';
const STACK = 'prop_chambers_stack';

function createClock(): TelemetryClock {
  let elapsed = 0;
  return {
    nowIso: () => '2026-12-03T09:00:00.000Z',
    elapsedSessionMs: () => (elapsed += 16),
  };
}

function isError<T>(value: T | ContractError): value is ContractError {
  return typeof value === 'object' && value !== null && 'error' in value;
}

function ok<T>(value: T | ContractError): T {
  if (isError(value)) throw new Error(`contract error: ${JSON.stringify(value)}`);
  return value;
}

/** Reads every page of a query at `limit`, failing on an error. */
function readAll<T>(
  query: (request: { limit: number; cursor?: string }) => Page<T> | ContractError,
  limit: number,
): T[] {
  const records: T[] = [];
  let cursor: string | null = null;
  for (let guard = 0; guard < 1000; guard += 1) {
    const page: Page<T> = ok(query(cursor === null ? { limit } : { limit, cursor }));
    records.push(...page.records);
    if (page.cursor === null) return records;
    cursor = page.cursor;
  }
  throw new Error('paging did not terminate');
}

interface PageOptions {
  readonly stageOverrides?: Partial<
    Record<string, (stage: StageSceneBlueprint) => StageSceneBlueprint>
  >;
  readonly gpu?: string | null;
}

/** The campaign page's handles, built headlessly; `render` updates matrices as WebGL would. */
function starterPage(options: PageOptions = {}) {
  const stages = new Map(
    Object.entries(STARTER_HOLD_STAGE_DIRECTORY).map(([spaceId, stage]) => [
      spaceId,
      options.stageOverrides?.[spaceId]?.(stage) ?? stage,
    ]),
  );
  const registry = new EpochModuleRegistry();
  registry.registerPack(STARTER_HOLD_PACK);
  const coordinator = new SimulationCoordinator({
    epochId: STARTER_HOLD_PACK.epochId,
    registry,
    telemetry: new InMemorySessionTelemetry('session_contract', createClock()),
    saveRepository: new InMemorySaveSlotRepository(),
    clock: createClock(),
  });
  const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
    stages,
    shapes: STARTER_HOLD_SHAPES,
    characterVisuals: STARTER_HOLD_CHARACTER_VISUALS,
    theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
    focusEntityId: OPERATIVE,
  });
  const resources = createStageResourceCache();
  const warmUps: Array<() => void> = [];
  const residency = createStageResidency<BuiltStageScene>({
    build: (stage) =>
      buildStageSceneGraph({
        theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
        stage,
        shapes: STARTER_HOLD_SHAPES,
        characterVisuals: STARTER_HOLD_CHARACTER_VISUALS,
        resources,
      }),
    release: (graph) => {
      disposeSceneGraph(graph.scene);
    },
    warm: () =>
      new Promise<void>((resolve) => {
        warmUps.push(resolve);
      }),
    sweep: () => {
      resources.sweep();
    },
    report: () => undefined,
  });
  residency.swap(session.getResidentStage());
  const frameReadout = createFrameReadout();
  [16, 17, 16, 33, 16].forEach((interval, index) => {
    frameReadout.record(index * 16, interval);
  });
  const recorder = createDrawnFrameRecorder(session, () => residency.generation());
  const renderer = {
    info: { render: { calls: 37, triangles: 4096 } },
    getPixelRatio: () => 1,
    getContext: () => ({
      getExtension: (): unknown => (options.gpu === null ? null : {}),
      getParameter: (): unknown => options.gpu ?? 'ANGLE (Intel, Intel(R) UHD Graphics 630)',
    }),
  };
  const ports = createAgentPlaytestPorts({
    packId: STARTER_HOLD_PACK.packId,
    theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
    shapes: STARTER_HOLD_SHAPES,
    stages,
    session,
    coordinator,
    residency,
    drawnGraph: () => drawableGraph(residency),
    drawn: recorder.drawn,
    canvas: {
      clientWidth: CSS_WIDTH,
      clientHeight: CSS_HEIGHT,
      width: CSS_WIDTH,
      height: CSS_HEIGHT,
    },
    renderer,
    frameReadout,
  });
  const step = (steer?: readonly [number, number]) =>
    stepCampaignFrame({
      session,
      residency,
      dtSeconds: FRAME_SECONDS,
      input: {
        aspect: CSS_WIDTH / CSS_HEIGHT,
        ...(steer === undefined ? {} : { steer: { steer } }),
      },
      apply: (graph, frame) => {
        recorder.apply(frame);
        applyRenderFrameToScene(graph, frame, DEFAULT_HIGHGLASS_VISUAL_THEME);
      },
      render: (graph) => {
        // What WebGLRenderer.render does to matrices, then the page's own recording.
        graph.scene.updateMatrixWorld();
        graph.camera.updateMatrixWorld();
        recorder.render();
      },
    });
  /** Ends every pending warm-up without drawing. */
  const finishWarmUps = async (): Promise<void> => {
    for (const resolve of warmUps.splice(0)) resolve();
    await Promise.resolve();
    await Promise.resolve();
  };
  /** Ends every pending warm-up, then draws one frame. */
  const settle = async (): Promise<void> => {
    await finishWarmUps();
    step();
  };
  return {
    session,
    coordinator,
    residency,
    ports,
    frameReadout,
    contract: createAgentPlaytestContract(ports),
    step,
    settle,
    finishWarmUps,
  };
}

/**
 * Every drawn part's footprint-frame reading matches its placed footprint: the same centre and
 * yaw, a box's actual extents exactly the footprint less its slop, and a radial part inside it.
 */
function expectExactFootprintBounds(page: ReturnType<typeof starterPage>, spaceId: string): number {
  const footprints = page.session.getPlacedCollisionFootprints(spaceId);
  let compared = 0;
  for (const prop of ok(page.contract.props()).records) {
    for (const part of prop.parts) {
      const footprint = footprints.find(
        (candidate) => candidate.propId === prop.propId && candidate.partIndex === part.partIndex,
      );
      const bounds = part.drawnFootprintBounds;
      if (footprint === undefined || bounds === null) throw new Error(`no reading ${prop.propId}`);
      expect(bounds.center).toEqual(footprint.center);
      expect(bounds.yawRadians).toBe(footprint.yawRadians);
      if (footprint.kind === 'rectangle') {
        const [halfX, halfZ] = footprint.halfExtents;
        expect(bounds.minX).toBeCloseTo(-(halfX - FOOTPRINT_SLOP_METERS), 5);
        expect(bounds.maxX).toBeCloseTo(halfX - FOOTPRINT_SLOP_METERS, 5);
        expect(bounds.minZ).toBeCloseTo(-(halfZ - FOOTPRINT_SLOP_METERS), 5);
        expect(bounds.maxZ).toBeCloseTo(halfZ - FOOTPRINT_SLOP_METERS, 5);
      } else {
        expect(bounds.maxRadius).toBeLessThanOrEqual(
          footprint.radius - FOOTPRINT_SLOP_METERS + 1e-5,
        );
        expect(bounds.maxRadius).toBeGreaterThan(0.9 * (footprint.radius - FOOTPRINT_SLOP_METERS));
      }
      compared += 1;
    }
  }
  return compared;
}

/** The smoothed view yaw the drawn camera shows, recovered from its position and target. */
function viewYawDegrees(camera: {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}): number {
  return (
    (Math.atan2(camera.position[0] - camera.target[0], camera.position[2] - camera.target[2]) *
      180) /
    Math.PI
  );
}

/** A focus change to another room, then a frame so residency swaps. */
function moveFocusTo(page: ReturnType<typeof starterPage>, entityId: string): void {
  page.session.setFocusEntity(entityId);
  page.step();
}

function syntheticPorts(overrides: Partial<AgentPlaytestPorts> = {}): {
  ports: AgentPlaytestPorts;
  setGeneration: (generation: number) => void;
} {
  let generation = 1;
  const entity = (index: number): EntityRecord => ({
    semanticId: `npc.char_${String(index).padStart(3, '0')}`,
    entityId: `char_${String(index).padStart(3, '0')}`,
    characterId: null,
    packId: 'pack_synthetic',
    position: [index, 0, 0],
    screenRect: null,
    heightRange: null,
    drawnTick: null,
    drawnSeconds: null,
  });
  const fail = (): never => {
    throw new Error('not used');
  };
  return {
    setGeneration: (next) => {
      generation = next;
    },
    ports: {
      residency: () => ({ stageId: 'stage_a', spaceId: 'space_a', generation, state: 'drawing' }),
      summary: fail,
      entities: () => [4, 0, 3, 1, 2].map(entity),
      props: () => [],
      lights: () => [],
      footprints: () => [],
      doors: () => [],
      frameTiming: fail,
      ...overrides,
    },
  };
}

describe('agent playtest contract core', () => {
  it('reports its version and every capability, with reasons for the unavailable ones', () => {
    const contract = createAgentPlaytestContract(syntheticPorts().ports);
    expect(contract.version).toBe(1);
    const capabilities = contract.capabilities();
    const available = [
      'summary',
      'entities',
      'props',
      'lights',
      'footprints',
      'doors',
      'frameTiming',
    ];
    const unavailable = [
      'fixtureSelection',
      'manualStepping',
      'inputReplay',
      'recentEvents',
      'traceCorrelation',
      'debugViews',
      'gpuTimer',
    ];
    expect(Object.keys(capabilities).sort()).toEqual([...available, ...unavailable].sort());
    for (const name of available)
      expect(capabilities[name as keyof typeof capabilities]).toEqual({ available: true });
    for (const name of unavailable) {
      const capability = capabilities[name as keyof typeof capabilities];
      expect(capability.available).toBe(false);
      expect(capability.reason?.length ?? 0).toBeGreaterThan(0);
    }
    expect(Object.isFrozen(capabilities)).toBe(true);
  });

  it('pages in code-unit order so limit-2 pages concatenate to the full listing', () => {
    const contract = createAgentPlaytestContract(syntheticPorts().ports);
    const full = ok(contract.entities()).records.map((record) => record.entityId);
    expect(full).toEqual(['char_000', 'char_001', 'char_002', 'char_003', 'char_004']);
    const paged = readAll((request) => contract.entities(request), 2).map(
      (record) => record.entityId,
    );
    expect(paged).toEqual(full);
    expect(new Set(paged).size).toBe(paged.length);
  });

  it('clamps a limit of 500 to 64 and returns a cursor for the rest', () => {
    const many = Array.from({ length: 100 }, (_, index) => ({
      semanticId: `npc.char_${String(index).padStart(3, '0')}`,
      entityId: `char_${index}`,
      characterId: null,
      packId: 'pack_synthetic',
      position: [0, 0, 0] as const,
      screenRect: null,
      heightRange: null,
      drawnTick: null,
      drawnSeconds: null,
    }));
    const contract = createAgentPlaytestContract(syntheticPorts({ entities: () => many }).ports);
    const first = ok(contract.entities({ limit: 500 }));
    expect(first.records).toHaveLength(AGENT_PLAYTEST_PAGE_LIMIT);
    expect(first.cursor).not.toBeNull();
    expect(ok(contract.entities({ limit: 0 })).records).toHaveLength(1);
    expect(readAll((request) => contract.entities(request), 500)).toHaveLength(100);
  });

  it('rejects a cursor from another generation as stale, and malformed or foreign cursors', () => {
    const synthetic = syntheticPorts();
    const contract = createAgentPlaytestContract(synthetic.ports);
    const cursor = ok(contract.entities({ limit: 2 })).cursor;
    if (cursor === null) throw new Error('expected a cursor');
    synthetic.setGeneration(2);
    expect(contract.entities({ cursor })).toEqual({ error: 'stale_cursor', cursor });
    for (const bad of ['not base64!', btoa('{"q":"entities"}'), btoa('[1,2]'), '']) {
      expect(contract.entities({ cursor: bad })).toEqual({
        error: 'malformed_cursor',
        cursor: bad,
      });
    }
    synthetic.setGeneration(1);
    expect(contract.props({ cursor })).toEqual({ error: 'malformed_cursor', cursor });
  });

  it('pages records that share a semantic id without gaps, using the record id to break ties', () => {
    const shared = ['prop_c', 'prop_a', 'prop_b'].map((propId) => ({
      semanticId: 'space_a.prop.same',
      propId,
      kitbashId: 'crate',
      packId: 'pack_synthetic',
      isPortal: false,
      position: [0, 0, 0] as const,
      yawRadians: 0,
      screenRect: null,
      parts: [],
    }));
    const contract = createAgentPlaytestContract(syntheticPorts({ props: () => shared }).ports);
    expect(readAll((request) => contract.props(request), 1).map((prop) => prop.propId)).toEqual([
      'prop_a',
      'prop_b',
      'prop_c',
    ]);
  });

  it('accepts a null request and echoes a non-string cursor only as text', () => {
    const contract = createAgentPlaytestContract(syntheticPorts().ports);
    expect(ok(contract.entities(null)).records).toHaveLength(5);
    const objectCursor = { cursor: 'x' } as unknown as string;
    const result = contract.entities({ cursor: objectCursor });
    expect(result).toEqual({ error: 'malformed_cursor', cursor: '[object Object]' });
    expect(Object.isFrozen(objectCursor)).toBe(false);
    const unprintable = { cursor: Object.create(null) as string };
    expect(contract.entities(unprintable)).toEqual({ error: 'malformed_cursor', cursor: '' });
    const throwing = {
      get cursor(): string {
        throw new Error('hostile getter');
      },
    };
    expect(contract.entities(throwing)).toEqual({ error: 'malformed_cursor', cursor: '' });
    expect(contract.entities({ cursor: 'x'.repeat(10_000) })).toEqual({
      error: 'malformed_cursor',
      cursor: 'x'.repeat(512),
    });
  });

  it('reports a non-finite number or a malformed record from a port as a typed error', () => {
    const nonFinite = createAgentPlaytestContract(
      syntheticPorts({
        lights: () => [
          {
            semanticId: 'space_a.light.torch',
            lightId: 'torch',
            kind: 'point',
            position: [Number.NaN, 0, 0],
            colorHex: '#ffffff',
            intensity: 1,
            falloffDistance: 5,
          },
        ],
      }).ports,
    );
    expect(nonFinite.lights()).toMatchObject({ error: 'port_failed', method: 'lights' });
    const notAnArray = createAgentPlaytestContract(
      syntheticPorts({ doors: () => 'nope' as unknown as [] }).ports,
    );
    expect(notAnArray.doors()).toMatchObject({ error: 'port_failed', method: 'doors' });
  });

  it('turns a throwing port into a typed error', () => {
    const contract = createAgentPlaytestContract(
      syntheticPorts({
        entities: () => {
          throw new Error('graph released');
        },
      }).ports,
    );
    expect(contract.entities()).toEqual({
      error: 'port_failed',
      method: 'entities',
      message: 'graph released',
    });
    expect(contract.summary()).toEqual({
      error: 'port_failed',
      method: 'summary',
      message: 'not used',
    });
  });

  it('installs a non-enumerable global that a reload can replace', () => {
    const target: Record<string, unknown> = {};
    installAgentPlaytestContract(target, syntheticPorts().ports);
    installAgentPlaytestContract(target, syntheticPorts().ports);
    const contract = target[AGENT_PLAYTEST_GLOBAL] as AgentPlaytestContract;
    expect(contract.version).toBe(1);
    expect(Object.keys(target)).toEqual([]);
  });
});

describe('agent playtest contract over the starter hold', () => {
  it('summarises the drawing view', async () => {
    const page = starterPage();
    await page.settle();
    const summary = ok(page.contract.summary());
    expect(summary).toMatchObject({
      packId: STARTER_HOLD_PACK.packId,
      focusEntityId: OPERATIVE,
      stageId: 'stage_player_chambers',
      spaceId: CHAMBERS,
      generation: 1,
      state: 'drawing',
      zoomedOut: false,
      paused: false,
      labMode: false,
      tick: page.coordinator.getWorldState().worldTick,
      frames: {
        positions: 'world',
        stageOrigin: page.session.getSpaceOriginFor(CHAMBERS),
        screenRects: 'canvas_css_pixels',
      },
      canvas: { cssWidth: CSS_WIDTH, cssHeight: CSS_HEIGHT, pixelRatio: 1 },
      gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 630)',
      walkableFloor: page.session.getWalkableFloor(CHAMBERS),
      bodyRadiusMeters: 0.22,
    });
    expect(summary.camera?.position).toHaveLength(3);
    expect(summary.camera?.fovDegrees).toBeGreaterThan(0);
    expect(summary.palette['stoneColorHex']).toBe(DEFAULT_HIGHGLASS_VISUAL_THEME.stoneColorHex);
    expect(structuredClone(summary)).toEqual(summary);
    expect(Object.isFrozen(summary.frames)).toBe(true);
  });

  it('reports the new room with null camera fields while it warms, without throwing', async () => {
    const page = starterPage();
    await page.settle();
    moveFocusTo(page, YARD_WALKER);
    const summary = ok(page.contract.summary());
    expect(summary).toMatchObject({
      stageId: 'stage_glass_yard',
      spaceId: 'space_glass_yard',
      state: 'warming',
      generation: 2,
      camera: null,
    });
    for (const prop of ok(page.contract.props()).records) {
      expect(prop.screenRect).toBeNull();
      for (const part of prop.parts) expect(part.drawnExtent).toBeNull();
    }
    expect(ok(page.contract.footprints()).records.length).toBeGreaterThan(0);
  });

  it('reports a moved focus body and advanced simulation time under held steer', async () => {
    const page = starterPage();
    await page.settle();
    const before = ok(page.contract.summary());
    for (let frame = 0; frame < 60; frame += 1) page.step([0, -1]);
    const after = ok(page.contract.summary());
    expect(after.simulationSeconds).toBeGreaterThan(before.simulationSeconds);
    expect(after.focusPosition).not.toEqual(before.focusPosition);
  });

  it('pages props to the full ordered listing and lists only resident records', async () => {
    const page = starterPage();
    await page.settle();
    const full = ok(page.contract.props({ limit: 64 })).records;
    expect(full.map((prop) => prop.semanticId)).toEqual(
      (STARTER_HOLD_STAGE_DIRECTORY[CHAMBERS]?.props ?? []).map((prop) => prop.semanticId).sort(),
    );
    expect(readAll((request) => page.contract.props(request), 2)).toEqual(full);
    const entities = ok(page.contract.entities()).records;
    const resident = Object.values(page.coordinator.getWorldState().entities)
      .filter((entity) => entity.spaceId === CHAMBERS)
      .map((entity) => entity.entityId);
    expect(entities.map((entity) => entity.entityId)).toEqual(resident.sort());
    expect(new Set(entities.map((entity) => entity.semanticId)).size).toBe(entities.length);
    expect(entities[0]).toMatchObject({ semanticId: `npc.${OPERATIVE}`, characterId: OPERATIVE });
  });

  it('marks a cursor stale after a swap away and back to the same stage', async () => {
    const page = starterPage();
    await page.settle();
    const cursor = ok(page.contract.props({ limit: 2 })).cursor;
    if (cursor === null) throw new Error('expected a cursor');
    moveFocusTo(page, YARD_WALKER);
    moveFocusTo(page, OPERATIVE);
    expect(page.residency.stageId()).toBe('stage_player_chambers');
    expect(page.contract.props({ cursor, limit: 2 })).toEqual({ error: 'stale_cursor', cursor });
  });

  it('withholds drawn state after a swap settles but before the new stage is drawn', async () => {
    const page = starterPage();
    await page.settle();
    page.coordinator.setPaused(true);
    // Away and back with the same focus while paused: tick, simulation time and view all
    // match the last draw, so only the residency generation shows that nothing is drawn yet.
    moveFocusTo(page, YARD_WALKER);
    moveFocusTo(page, OPERATIVE);
    await page.finishWarmUps();
    expect(page.residency.canDraw()).toBe(true);
    expect(ok(page.contract.summary())).toMatchObject({
      stageId: 'stage_player_chambers',
      state: 'drawing',
      generation: 3,
      camera: null,
    });
    for (const prop of ok(page.contract.props()).records) {
      expect(prop.parts[0]?.drawnExtent).toBeNull();
    }
    page.step();
    expect(ok(page.contract.summary()).camera).not.toBeNull();
  });

  it('withholds the camera when a view setting changes without a simulation step', async () => {
    const page = starterPage();
    await page.settle();
    page.coordinator.setPaused(true);
    page.step();
    expect(ok(page.contract.summary()).camera).not.toBeNull();
    page.session.toggleZoomOut();
    expect(ok(page.contract.summary())).toMatchObject({ zoomedOut: true, camera: null });
    page.step();
    expect(ok(page.contract.summary()).camera).not.toBeNull();
  });

  it('keeps listing the drawn stage until the residency swaps after a focus change', async () => {
    const page = starterPage();
    await page.settle();
    page.session.setFocusEntity(YARD_WALKER);
    const pageBeforeSwap = ok(page.contract.props());
    expect(pageBeforeSwap.stageId).toBe('stage_player_chambers');
    expect(pageBeforeSwap.records.every((prop) => prop.semanticId.startsWith(`${CHAMBERS}.`))).toBe(
      true,
    );
    expect(ok(page.contract.summary()).spaceId).toBe(CHAMBERS);
  });

  it('lists the resident stage lights', async () => {
    const page = starterPage({
      stageOverrides: {
        [CHAMBERS]: (stage) =>
          StageSceneBlueprintSchema.parse({
            ...stage,
            lights: [
              { id: 'torch_b', semanticId: `${CHAMBERS}.light.torch_b`, position: [1, 2, 3] },
              { id: 'torch_a', semanticId: `${CHAMBERS}.light.torch_a`, position: [0, 2, 0] },
            ],
          }),
      },
    });
    await page.settle();
    const origin = page.session.getSpaceOriginFor(CHAMBERS);
    const lights = ok(page.contract.lights()).records;
    expect(lights.map((light) => light.lightId)).toEqual(['torch_a', 'torch_b']);
    expect(lights[1]).toMatchObject({
      kind: 'point',
      position: [1 + origin[0], 2 + origin[1], 3 + origin[2]],
    });
  });

  it('reports footprints equal to the movement geometry, joined to prop parts', async () => {
    const page = starterPage();
    await page.settle();
    const expected = [...page.session.getPlacedCollisionFootprints(CHAMBERS)].sort((a, b) =>
      a.propId === b.propId ? a.partIndex - b.partIndex : a.propId < b.propId ? -1 : 1,
    );
    const footprints = readAll((request) => page.contract.footprints(request), 3);
    expect(footprints).toEqual(expected);
    const props = new Map(ok(page.contract.props()).records.map((prop) => [prop.propId, prop]));
    // The un-yawed crate stack: each box footprint is its drawn extent plus the 0.03 m slop.
    const stack = footprints.filter((footprint) => footprint.propId === 'prop_chambers_stack');
    expect(stack.map((footprint) => footprint.partIndex)).toEqual([0, 1]);
    for (const footprint of stack) {
      const drawn = props.get(footprint.propId)?.parts[footprint.partIndex]?.drawnExtent;
      if (footprint.kind !== 'rectangle' || drawn === null || drawn === undefined) {
        throw new Error('expected a drawn box part');
      }
      expect(footprint.center[0]).toBeCloseTo((drawn.minX + drawn.maxX) / 2, 6);
      expect(footprint.center[1]).toBeCloseTo((drawn.minZ + drawn.maxZ) / 2, 6);
      expect(footprint.halfExtents[0]).toBeCloseTo((drawn.maxX - drawn.minX) / 2 + 0.03, 6);
      expect(footprint.halfExtents[1]).toBeCloseTo((drawn.maxZ - drawn.minZ) / 2 + 0.03, 6);
    }
    for (const footprint of footprints) {
      expect(props.get(footprint.propId)?.parts).toHaveLength(
        footprints.filter((other) => other.propId === footprint.propId).length,
      );
    }
  });

  it('reports doors with world state and far-side targets, and follows a state change', async () => {
    const page = starterPage();
    await page.settle();
    const doors = ok(page.contract.doors()).records;
    expect(doors.map((door) => door.propId)).toEqual([
      'prop_chambers_door',
      'prop_record_hall_door',
    ]);
    for (const door of doors) {
      expect(door.portalState).toBe(
        page.coordinator.getWorldState().props[door.propId]?.portalState,
      );
      expect(door.targetSpaceId).not.toBeNull();
      expect(door.targetWaypointId).not.toBeNull();
      expect(door.targetSpaceId).not.toBe(CHAMBERS);
    }
    const doorId = 'prop_chambers_door';
    const next = doors[0]?.portalState === 'closed' ? 'open' : 'closed';
    const leafBefore = ok(page.contract.footprints()).records.find(
      (record) => record.propId === doorId,
    );
    const drawnBefore = ok(page.contract.props()).records.find((prop) => prop.propId === doorId);
    expect(drawnBefore?.parts[0]?.drawnExtent).not.toBeNull();
    page.session.requestPortalState(doorId, next);
    expect(ok(page.contract.doors()).records[0]?.portalState).toBe(next);
    const leafAfter = ok(page.contract.footprints()).records.find(
      (record) => record.propId === doorId,
    );
    expect(leafAfter?.yawRadians).not.toBeCloseTo(leafBefore?.yawRadians ?? Number.NaN, 6);
    // No frame has drawn the new leaf yet, so its drawn extent is withheld.
    const stale = ok(page.contract.props()).records.find((prop) => prop.propId === doorId);
    expect(stale?.parts[0]?.drawnExtent).toBeNull();
    page.step();
    const redrawn = ok(page.contract.props()).records.find((prop) => prop.propId === doorId);
    expect(redrawn?.parts[0]?.drawnExtent).not.toBeNull();
    expect(redrawn?.parts[0]?.drawnExtent).not.toEqual(drawnBefore?.parts[0]?.drawnExtent);
  });

  it('names the far side of a door from either room', async () => {
    const page = starterPage();
    await page.settle();
    const targets = (
      records: ReadonlyArray<{
        propId: string;
        targetSpaceId: string | null;
        targetWaypointId: string | null;
      }>,
    ) =>
      Object.fromEntries(
        records.map((door) => [door.propId, [door.targetSpaceId, door.targetWaypointId]]),
      );
    // prop_chambers_door is authored in the yard; prop_record_hall_door in the chambers.
    expect(targets(ok(page.contract.doors()).records)).toEqual({
      prop_chambers_door: ['space_glass_yard', 'wp_glass_yard_threshold'],
      prop_record_hall_door: ['space_record_hall', 'wp_record_hall_entry'],
    });
    moveFocusTo(page, YARD_WALKER);
    await page.settle();
    expect(targets(ok(page.contract.doors()).records)).toEqual({
      prop_chambers_door: ['space_player_chambers', 'wp_player_chambers_threshold'],
      prop_record_hall_postern: ['space_record_hall', 'wp_record_hall_postern'],
    });
  });

  it('takes a 30 degree yawed box extent from its transformed vertices', async () => {
    const yaw = Math.PI / 6;
    const page = starterPage({
      stageOverrides: {
        [CHAMBERS]: (stage) =>
          StageSceneBlueprintSchema.parse({
            ...stage,
            props: stage.props.map((prop) =>
              prop.propId === 'prop_chambers_stack' ? { ...prop, yawRadians: yaw } : prop,
            ),
          }),
      },
    });
    await page.settle();
    const stack = ok(page.contract.props()).records.find(
      (prop) => prop.propId === 'prop_chambers_stack',
    );
    const blueprint = page.session
      .getResidentStage()
      ?.props.find((prop) => prop.propId === 'prop_chambers_stack');
    if (stack === undefined || blueprint === undefined) throw new Error('missing stack');
    const shape = resolvePropShape(blueprint, STARTER_HOLD_SHAPES);
    if (!shape.ok) throw new Error('missing shape');
    shape.parts.forEach((part, partIndex) => {
      if (part.primitive !== 'box') throw new Error('expected boxes');
      const xs: number[] = [];
      const zs: number[] = [];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          // Scale, then rotate about +Y (three.js sense), then translate to the world position.
          // Vertices are float32, so compare to 1e-6 m; a transformed bounding box is centimetres off.
          const lx = (part.offset[0] + (sx * part.width) / 2) * blueprint.scale[0];
          const lz = (part.offset[2] + (sz * part.depth) / 2) * blueprint.scale[2];
          xs.push(blueprint.position[0] + Math.cos(yaw) * lx + Math.sin(yaw) * lz);
          zs.push(blueprint.position[2] - Math.sin(yaw) * lx + Math.cos(yaw) * lz);
        }
      }
      const extent = stack.parts[partIndex]?.drawnExtent;
      expect(extent?.minX).toBeCloseTo(Math.min(...xs), 6);
      expect(extent?.maxX).toBeCloseTo(Math.max(...xs), 6);
      expect(extent?.minZ).toBeCloseTo(Math.min(...zs), 6);
      expect(extent?.maxZ).toBeCloseTo(Math.max(...zs), 6);
    });
  });

  it('reads every drawn part in its placed footprint frame, with the stage origin and offsets', async () => {
    const yaw = Math.PI / 4;
    const page = starterPage({
      stageOverrides: {
        [CHAMBERS]: (stage) =>
          StageSceneBlueprintSchema.parse({
            ...stage,
            props: stage.props.map((prop) =>
              prop.propId === STACK ? { ...prop, yawRadians: yaw } : prop,
            ),
          }),
      },
    });
    await page.settle();
    expect(expectExactFootprintBounds(page, CHAMBERS)).toBeGreaterThan(0);
    // The yawed stack's parts sit off the pivot, so each footprint centre is its rotated offset.
    const stack = ok(page.contract.props()).records.find((prop) => prop.propId === STACK);
    const centres = stack?.parts.map((part) => part.drawnFootprintBounds?.center) ?? [];
    expect(centres).toHaveLength(2);
    expect(centres[0]).not.toEqual(centres[1]);
    expect(stack?.parts.every((part) => part.drawnFootprintBounds?.yawRadians === yaw)).toBe(true);
    moveFocusTo(page, YARD_WALKER);
    await page.settle();
    expect(page.session.getSpaceOriginFor(YARD)).not.toEqual([0, 0, 0]);
    expect(expectExactFootprintBounds(page, YARD)).toBeGreaterThan(0);
  });

  it('follows a door leaf to its current hinge basis and withholds it until redrawn', async () => {
    const page = starterPage();
    await page.settle();
    const doorId = 'prop_chambers_door';
    const leaf = () =>
      ok(page.contract.props()).records.find((prop) => prop.propId === doorId)?.parts[0]
        ?.drawnFootprintBounds;
    const before = leaf();
    const state = page.coordinator.getWorldState().props[doorId]?.portalState;
    page.session.requestPortalState(doorId, state === 'closed' ? 'open' : 'closed');
    expect(leaf()).toBeNull();
    page.step();
    const after = leaf();
    expect(after?.yawRadians).not.toBeCloseTo(before?.yawRadians ?? Number.NaN, 6);
    expectExactFootprintBounds(page, CHAMBERS);
  });

  it('withholds footprint readings without a footprint, while warming or lagging, never as zero', async () => {
    const page = starterPage();
    await page.settle();
    const readings = () =>
      ok(page.contract.props()).records.flatMap((prop) =>
        prop.parts.map((part) => part.drawnFootprintBounds),
      );
    expect(readings().every((bounds) => bounds !== null)).toBe(true);
    const missing = vi.spyOn(page.session, 'getPlacedCollisionFootprints').mockReturnValue([]);
    const unmatched = ok(page.contract.props()).records.flatMap((prop) => prop.parts);
    expect(unmatched.every((part) => part.drawnFootprintBounds === null)).toBe(true);
    expect(unmatched.every((part) => part.drawnExtent !== null)).toBe(true);
    missing.mockRestore();
    page.session.frame(FRAME_SECONDS);
    expect(readings().every((bounds) => bounds === null)).toBe(true);
    page.step();
    moveFocusTo(page, YARD_WALKER);
    expect(ok(page.contract.summary()).state).toBe('warming');
    expect(readings().every((bounds) => bounds === null)).toBe(true);
  });

  it('reads footprint bounds as fresh frozen copies without touching meshes', async () => {
    const page = starterPage();
    await page.settle();
    const graph = drawableGraph(page.residency);
    const mesh = graph?.propGroups
      .get(STACK)
      ?.children.find((child) => child instanceof THREE.Mesh);
    if (mesh === undefined) throw new Error('expected a stack mesh');
    const matrix = mesh.matrixWorld.toArray();
    const hash = hashWorldState(page.coordinator.getWorldState());
    const first = ok(page.contract.props());
    const second = ok(page.contract.props());
    const bounds = first.records.find((prop) => prop.propId === STACK)?.parts[0]
      ?.drawnFootprintBounds;
    expect(bounds).not.toBeNull();
    expect(Object.isFrozen(bounds)).toBe(true);
    expect(Object.isFrozen(bounds?.center)).toBe(true);
    expect(structuredClone(first)).toEqual(first);
    expect(second).toEqual(first);
    expect(second.records[0]?.parts[0]?.drawnFootprintBounds).not.toBe(
      first.records[0]?.parts[0]?.drawnFootprintBounds,
    );
    expect(mesh.matrixWorld.toArray()).toEqual(matrix);
    expect(hashWorldState(page.coordinator.getWorldState())).toBe(hash);
  });

  it('reports the input control yaw, not the smoothed view yaw, while the camera blends', async () => {
    let turnYaw = 0;
    let corner: readonly [number, number, number] = [0, 0, 0];
    const page = starterPage({
      stageOverrides: {
        [CHAMBERS]: (stage) => {
          const main = stage.cameraVolumes[0];
          if (main === undefined) throw new Error('expected a camera volume');
          turnYaw = main.yawDegrees <= 90 ? main.yawDegrees + 90 : main.yawDegrees - 90;
          corner = [main.boundsMax[0] - 0.5, main.boundsMin[1] + 0.1, main.boundsMax[2] - 0.5];
          return StageSceneBlueprintSchema.parse({
            ...stage,
            cameraVolumes: [
              ...stage.cameraVolumes,
              {
                ...main,
                id: 'vol_contract_turn',
                priority: 99,
                boundsMin: [main.boundsMax[0] - 1, main.boundsMin[1], main.boundsMax[2] - 1],
                boundsMax: main.boundsMax,
                yawDegrees: turnYaw,
              },
            ],
          });
        },
      },
    });
    await page.settle();
    const start = ok(page.contract.summary());
    expect(start.controlYawDegrees).not.toBeNull();
    expect(start.controlYawDegrees).not.toBeCloseTo(turnYaw, 3);
    page.session.setCameraFocusOverride(corner);
    const outcome = page.step();
    const blending = ok(page.contract.summary());
    if (blending.camera === null) throw new Error('expected a drawn camera');
    // What browserMain passes to the next input frame is this drawn frame's control yaw.
    expect(blending.controlYawDegrees).toBe(outcome.result.renderFrame?.camera.controlYawDegrees);
    expect(blending.controlYawDegrees).toBeCloseTo(turnYaw, 6);
    expect(Math.abs(viewYawDegrees(blending.camera) - turnYaw)).toBeGreaterThan(10);
    page.session.frame(FRAME_SECONDS);
    expect(ok(page.contract.summary())).toMatchObject({ camera: null, controlYawDegrees: null });
    moveFocusTo(page, YARD_WALKER);
    expect(ok(page.contract.summary())).toMatchObject({
      state: 'warming',
      controlYawDegrees: null,
    });
  });

  it('builds one mesh per shape part in part order', async () => {
    const page = starterPage();
    await page.settle();
    const graph = drawableGraph(page.residency);
    if (graph === null) throw new Error('expected a drawn graph');
    for (const prop of page.session.getResidentStage()?.props ?? []) {
      const shape = resolvePropShape(prop, STARTER_HOLD_SHAPES);
      if (!shape.ok) throw new Error(`missing shape ${prop.kitbashId}`);
      const meshes =
        graph.propGroups
          .get(prop.propId)
          ?.children.filter((child) => child instanceof THREE.Mesh) ?? [];
      expect(meshes.map((mesh) => mesh.position.toArray())).toEqual(
        shape.parts.map((part) => [...part.offset]),
      );
    }
  });

  it('withholds drawn fields while the drawing lags the simulation and restores them after a draw', async () => {
    const page = starterPage();
    await page.settle();
    expect(ok(page.contract.props()).records[0]?.parts[0]?.drawnTick).toBe(
      page.coordinator.getWorldState().worldTick,
    );
    page.session.frame(FRAME_SECONDS);
    const lagging = ok(page.contract.props()).records;
    expect(lagging.every((prop) => prop.parts.every((part) => part.drawnExtent === null))).toBe(
      true,
    );
    expect(ok(page.contract.entities()).records[0]?.heightRange).toBeNull();
    page.step();
    const entity = ok(page.contract.entities()).records[0];
    // The drawn body sits on or above its ground position and is under three metres tall.
    const range = entity?.heightRange;
    expect(range?.min).toBeGreaterThanOrEqual((entity?.position[1] ?? Number.NaN) - 1e-6);
    expect((range?.max ?? 0) - (range?.min ?? 0)).toBeGreaterThan(0.2);
    expect(range?.max).toBeLessThan((entity?.position[1] ?? 0) + 3);
    expect(entity?.screenRect).not.toBeNull();
    expect(entity?.drawnSeconds).toBe(page.coordinator.getWorldState().elapsedSimulationSeconds);
  });

  it('reports frame timing from the readout with the GPU string, flagging software and hidden GPUs', async () => {
    const page = starterPage();
    await page.settle();
    expect(ok(page.contract.frameTiming())).toEqual({
      ...page.frameReadout.windowStats(),
      drawCalls: 37,
      triangles: 4096,
      gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 630)',
      unrepresentative: false,
    });
    const software = starterPage({ gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' });
    expect(ok(software.contract.frameTiming()).unrepresentative).toBe(true);
    const hidden = starterPage({ gpu: null });
    expect(ok(hidden.contract.frameTiming())).toMatchObject({ gpu: null, unrepresentative: true });
  });

  it('returns plain, frozen data that survives structuredClone', async () => {
    const page = starterPage();
    await page.settle();
    const results = [
      page.contract.summary(),
      page.contract.frameTiming(),
      page.contract.entities(),
      page.contract.props(),
      page.contract.lights(),
      page.contract.footprints(),
      page.contract.doors(),
    ];
    for (const result of results) {
      expect(structuredClone(result)).toEqual(result);
      expect(Object.isFrozen(result)).toBe(true);
    }
  });

  it('leaves the world, render frames and camera unchanged when read between frames', async () => {
    const quiet = starterPage();
    const read = starterPage();
    await quiet.settle();
    await read.settle();
    const forbidden = [
      vi.spyOn(THREE.Object3D.prototype, 'updateMatrixWorld'),
      vi.spyOn(THREE.Object3D.prototype, 'updateWorldMatrix'),
      vi.spyOn(THREE.BufferGeometry.prototype, 'computeBoundingBox'),
      vi.spyOn(THREE.BufferGeometry.prototype, 'computeBoundingSphere'),
      vi.spyOn(THREE.Box3.prototype, 'setFromObject'),
    ];
    for (let frame = 0; frame < 30; frame += 1) {
      for (const spy of forbidden) spy.mockClear();
      const graph = drawableGraph(read.residency);
      const matrix = graph?.camera.matrixWorld.toArray();
      const position = graph?.camera.position.toArray();
      read.contract.summary();
      read.contract.frameTiming();
      read.contract.capabilities();
      readAll((request) => read.contract.entities(request), 2);
      readAll((request) => read.contract.props(request), 2);
      readAll((request) => read.contract.lights(request), 2);
      readAll((request) => read.contract.footprints(request), 2);
      readAll((request) => read.contract.doors(request), 2);
      expect(graph?.camera.matrixWorld.toArray()).toEqual(matrix);
      expect(graph?.camera.position.toArray()).toEqual(position);
      for (const spy of forbidden) expect(spy).not.toHaveBeenCalled();
      const steer = frame < 20 ? ([1, 0] as const) : undefined;
      const quietFrame = quiet.step(steer).result.renderFrame;
      const readFrame = read.step(steer).result.renderFrame;
      expect(readFrame).toEqual(quietFrame);
      expect(hashWorldState(read.coordinator.getWorldState())).toBe(
        hashWorldState(quiet.coordinator.getWorldState()),
      );
    }
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('screen rectangles', () => {
  const camera = new THREE.PerspectiveCamera(60, CSS_WIDTH / CSS_HEIGHT, 0.1, 100);
  camera.position.set(0, 0, 5);
  camera.updateMatrixWorld();
  const viewProjection = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  const meshAt = (x: number, y: number, z: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5));
    mesh.position.set(x, y, z);
    mesh.updateMatrixWorld();
    return mesh;
  };

  it('gives a canvas rectangle in front of the camera and null behind it or off the canvas', () => {
    const front = new VertexBounds(viewProjection, CSS_WIDTH, CSS_HEIGHT);
    front.addMesh(meshAt(0, 0, 0));
    const rect = front.screenRect();
    expect(rect?.x).toBeGreaterThan(0);
    expect((rect?.x ?? 0) + (rect?.width ?? 0)).toBeLessThan(CSS_WIDTH);
    const behind = new VertexBounds(viewProjection, CSS_WIDTH, CSS_HEIGHT);
    behind.addMesh(meshAt(0, 0, 10));
    expect(behind.screenRect()).toBeNull();
    const aside = new VertexBounds(viewProjection, CSS_WIDTH, CSS_HEIGHT);
    aside.addMesh(meshAt(40, 0, 0));
    expect(aside.screenRect()).toBeNull();
    const undrawn = new VertexBounds(null, 0, 0);
    undrawn.addMesh(meshAt(0, 0, 0));
    expect(undrawn.screenRect()).toBeNull();
  });

  it('centres a centred box, clips to the canvas and refuses geometry crossing the camera plane', () => {
    const centred = new VertexBounds(viewProjection, CSS_WIDTH, CSS_HEIGHT);
    centred.addMesh(meshAt(0, 0, 0));
    const rect = centred.screenRect();
    expect((rect?.x ?? 0) + (rect?.width ?? 0) / 2).toBeCloseTo(CSS_WIDTH / 2, 6);
    expect((rect?.y ?? 0) + (rect?.height ?? 0) / 2).toBeCloseTo(CSS_HEIGHT / 2, 6);
    const above = new VertexBounds(viewProjection, CSS_WIDTH, CSS_HEIGHT);
    above.addMesh(meshAt(0, 1, 0));
    expect(above.screenRect()?.y ?? CSS_HEIGHT).toBeLessThan(rect?.y ?? 0);
    const edge = new VertexBounds(viewProjection, CSS_WIDTH, CSS_HEIGHT);
    edge.addMesh(meshAt(5.1, 0, 0));
    const clipped = edge.screenRect();
    expect((clipped?.x ?? 0) + (clipped?.width ?? 0)).toBe(CSS_WIDTH);
    const slab = new VertexBounds(viewProjection, CSS_WIDTH, CSS_HEIGHT);
    const long = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 40));
    long.position.set(0, -3, 0);
    long.updateMatrixWorld();
    slab.addMesh(long);
    expect(slab.screenRect()).toBeNull();
  });
});

describe('footprint-frame vertex bounds', () => {
  const origin = [10, 0, 5] as const;
  const corners = (extent: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
    [
      [extent.minX, extent.minZ],
      [extent.minX, extent.maxZ],
      [extent.maxX, extent.minZ],
      [extent.maxX, extent.maxZ],
    ] as const;

  it('keeps a 45 degree box at its true local half-extents, unlike its world box corners', () => {
    const yaw = Math.PI / 4;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1));
    mesh.position.set(3, 0.5, -2);
    mesh.rotation.y = yaw;
    mesh.updateMatrixWorld();
    const center = [3 + origin[0], -2 + origin[2]] as const;
    const bounds = new VertexBounds(null, 0, 0, { center, yawRadians: yaw, origin });
    bounds.addMesh(mesh);
    const reading = bounds.footprintBounds();
    expect(reading?.center).toEqual(center);
    expect(reading?.yawRadians).toBe(yaw);
    expect(reading?.minX).toBeCloseTo(-1, 6);
    expect(reading?.maxX).toBeCloseTo(1, 6);
    expect(reading?.minZ).toBeCloseTo(-0.5, 6);
    expect(reading?.maxZ).toBeCloseTo(0.5, 6);
    expect(reading?.maxRadius).toBeCloseTo(Math.hypot(1, 0.5), 6);
    // Rotating the world box's empty corners back would invent 1.5 m on both axes.
    const world = bounds.ground(origin);
    if (world === null) throw new Error('expected a world extent');
    const local = corners(world).map(([x, z]) => {
      const dx = x - center[0];
      const dz = z - center[1];
      return [Math.cos(yaw) * dx - Math.sin(yaw) * dz, Math.sin(yaw) * dx + Math.cos(yaw) * dz];
    });
    expect(Math.max(...local.map(([x]) => x ?? 0))).toBeCloseTo(1.5, 6);
  });

  it('reports a radial mesh at its actual radius, not its world box corner radius', () => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16));
    mesh.position.set(-4, 0.5, 1);
    mesh.updateMatrixWorld();
    const center = [-4 + origin[0], 1 + origin[2]] as const;
    const bounds = new VertexBounds(null, 0, 0, { center, yawRadians: 0, origin });
    bounds.addMesh(mesh);
    const reading = bounds.footprintBounds();
    expect(reading?.maxRadius).toBeCloseTo(1, 6);
    expect([reading?.minX, reading?.maxX, reading?.minZ, reading?.maxZ]).toEqual([
      expect.closeTo(-1, 6),
      expect.closeTo(1, 6),
      expect.closeTo(-1, 6),
      expect.closeTo(1, 6),
    ]);
    const world = bounds.ground(origin);
    if (world === null) throw new Error('expected a world extent');
    expect(Math.hypot(world.maxX - center[0], world.maxZ - center[1])).toBeCloseTo(Math.SQRT2, 6);
  });

  it('gives null without a footprint frame or a drawn point, never a zero-size reading', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    mesh.updateMatrixWorld();
    const unframed = new VertexBounds(null, 0, 0);
    unframed.addMesh(mesh);
    expect(unframed.footprintBounds()).toBeNull();
    expect(unframed.ground([0, 0, 0])).not.toBeNull();
    const empty = new VertexBounds(null, 0, 0, { center: [0, 0], yawRadians: 0, origin });
    expect(empty.footprintBounds()).toBeNull();
  });
});

describe('contract loading', () => {
  it('records a failed load or install and keeps the frame loop running', async () => {
    const failures: unknown[] = [];
    loadAgentPlaytestContract(
      () => Promise.reject(new Error('chunk missing')),
      () => undefined,
      (error) => failures.push(error),
    );
    loadAgentPlaytestContract(
      () => Promise.resolve({}),
      () => {
        throw new Error('install failed');
      },
      (error) => failures.push(error),
    );
    const frames: number[] = [];
    const scheduled: Array<(nowMs: number) => void> = [];
    startCampaignFrameLoop(
      {
        requestAnimationFrame: (callback) => {
          scheduled.push(callback);
          return scheduled.length;
        },
      },
      (nowMs) => frames.push(nowMs),
      () => undefined,
    );
    loadAgentPlaytestContract(
      () => {
        throw new Error('loader threw');
      },
      () => undefined,
      (error) => failures.push(error),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const now of [16, 32]) {
      const run = scheduled.at(-1);
      if (run === undefined) throw new Error('loop stopped');
      run(now);
    }
    expect(failures.map((error) => (error as Error).message).sort()).toEqual([
      'chunk missing',
      'install failed',
      'loader threw',
    ]);
    expect(frames).toEqual([16, 32]);
  });

  it('writes a telemetry warning, and survives a throwing sink', () => {
    const telemetry = new InMemorySessionTelemetry('session_load', createClock());
    recordAgentPlaytestLoadFailure(telemetry, 'epoch_1', new Error('chunk missing'));
    expect(telemetry.query()).toMatchObject([
      { level: 'warn', action: 'load_failed', message: 'chunk missing' },
    ]);
    expect(() => {
      recordAgentPlaytestLoadFailure(
        {
          record: () => {
            throw new Error('sink full');
          },
        },
        'epoch_1',
        'x',
      );
    }).not.toThrow();
  });
});
