import { describe, expect, it } from 'vitest';
import {
  CAMERA_MIN_DISTANCE_METERS,
  CAMERA_ZOOM_OUT_FACTOR,
  type BuildRenderFrameInput,
  type CameraRenderState,
  CharacterVisualBlueprintSchema,
  EpochVisualThemeSchema,
  projectWorldToNdc,
  portalHingeYawRadians,
  RenderFrameBuilder,
  selectActiveCameraVolume,
  SimulationCoordinator,
  StageSceneBlueprintSchema,
} from '../../../src/application/index.js';
import {
  applyWorldEffects,
  createInitialWorldState,
  type EntitySimulationState,
} from '../../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../../src/infrastructure/index.js';
import { makeRegistry } from '../../support/makeRegistry.js';
import { makeStageBlueprint } from '../../support/makeStageBlueprint.js';
import { createClock } from './SimulationCoordinator/fixtures.js';

it('keeps the shared portal hinge angles unchanged', () => {
  expect(portalHingeYawRadians('open')).toBe(Math.PI / 2);
  expect(portalHingeYawRadians('ajar')).toBe(0.38);
  expect(portalHingeYawRadians('closed')).toBe(0);
  expect(portalHingeYawRadians('barred')).toBe(0);
  expect(portalHingeYawRadians(undefined)).toBe(0);
});

function makeEntity(
  entityId: string,
  position: readonly [number, number, number],
): EntitySimulationState {
  return {
    entityId,
    lineageId: `lineage_${entityId}`,
    spaceId: 'charnel_stairs',
    waypointId: 'wp_1',
    position,
    yawRadians: 0.4,
    walkSpeedMetersPerSec: 1.4,
    yawSpeedRadiansPerSec: 6.0,
    cognitivePhase: 'idle',
    phaseRemainingSeconds: 0,
    pendingDwellSeconds: 5,
    pendingCooldownSeconds: 2,
    requiresExternalTrigger: false,
    activePath: [],
    drives: { curiosity: 0.7 },
    emergencyVice: 'curiosity',
    inertiaPillars: [],
    pendingStimuli: [],
  };
}

/** Camera position relative to its look-at target for a yaw, pitch and distance. */
function cameraOffsetFor(
  yawDegrees: number,
  pitchDegrees: number,
  distance: number,
): readonly [number, number, number] {
  const yaw = (yawDegrees * Math.PI) / 180;
  const pitch = (pitchDegrees * Math.PI) / 180;
  return [
    distance * Math.cos(pitch) * Math.sin(yaw),
    -distance * Math.sin(pitch),
    distance * Math.cos(pitch) * Math.cos(yaw),
  ];
}

function expectTripleClose(
  actual: readonly [number, number, number],
  expected: readonly [number, number, number],
  digits = 6,
): void {
  expect(actual[0]).toBeCloseTo(expected[0], digits);
  expect(actual[1]).toBeCloseTo(expected[1], digits);
  expect(actual[2]).toBeCloseTo(expected[2], digits);
}

function makeTheme(desaturationFactor = 0.3) {
  return EpochVisualThemeSchema.parse({
    id: 'theme_highglass',
    epochId: 'epoch_1',
    name: 'Highglass Chiaroscuro',
    stoneColorHex: '#4a525d',
    mudColorHex: '#3b3228',
    ironColorHex: '#2c3137',
    woodColorHex: '#523d2b',
    desaturationFactor,
    fogDensity: 0.025,
  });
}

function makeStage() {
  return StageSceneBlueprintSchema.parse({
    stageId: 'stage_charnel',
    spaceId: 'charnel_stairs',
    themeId: 'theme_highglass',
    footprint: { widthMeters: 20, depthMeters: 20, heightMeters: 6 },
    floorSemanticId: 'charnel_stairs.floor',
    wallSegments: [
      {
        segmentId: 'seg_02',
        compass: 'north',
        zone: 'wall',
        semanticId: 'charnel_stairs.wall.north.seg_02',
        widthMeters: 5,
        heightMeters: 5,
        motifs: [{ id: 'ossuary_skull_niche', count: 24 }],
      },
    ],
    props: [
      {
        propId: 'door_01',
        semanticId: 'charnel_stairs.prop.door_01',
        kitbashId: 'oak_portal_door',
        position: [0, 0, -4],
        isPortal: true,
      },
    ],
    cameraVolumes: [
      {
        id: 'vol_courtyard_wide',
        spaceId: 'charnel_stairs',
        priority: 0,
        boundsMin: [-10, 0, -10],
        boundsMax: [10, 6, 10],
        offset: [0, 10, 12],
        pitchDegrees: -35,
        yawDegrees: 170,
        fovDegrees: 46,
        springStiffness: 12,
      },
      {
        id: 'vol_alcove_tight',
        spaceId: 'charnel_stairs',
        priority: 10,
        boundsMin: [-2, 0, -2],
        boundsMax: [2, 4, 2],
        offset: [0, 4, 5],
        pitchDegrees: -22,
        yawDegrees: -170,
        fovDegrees: 34,
        springStiffness: 12,
      },
      {
        id: 'vol_tie_smaller',
        spaceId: 'charnel_stairs',
        priority: 10,
        boundsMin: [-1, 0, -1],
        boundsMax: [1, 2, 1],
        offset: [0, 4, 6],
        pitchDegrees: -20,
        yawDegrees: -170,
        fovDegrees: 36,
        springStiffness: 12,
      },
    ],
  });
}

describe('RenderFrameBuilder', () => {
  it('poses only entities in the drawn stage space, in id order', () => {
    const world = createInitialWorldState({
      epochId: 'epoch_1',
      entities: {
        char_zed: makeEntity('char_zed', [1, 0, 1]),
        char_away: { ...makeEntity('char_away', [2, 0, 2]), spaceId: 'other_space' },
        char_alpha: makeEntity('char_alpha', [0, 0, 0]),
      },
      props: {},
    });
    const frame = new RenderFrameBuilder().buildFrame({
      worldState: world,
      theme: makeTheme(),
      stage: makeStage(),
      characterVisuals: [],
    });
    expect(frame.entityPoses.map((pose) => pose.entityId)).toEqual(['char_alpha', 'char_zed']);
  });

  it('keeps a registered character renderable after a malformed cameo rejects', () => {
    const registry = makeRegistry({ imports: [{ packId: 'cameo', packVersion: 1 }] });
    const coordinator = new SimulationCoordinator({
      epochId: 'epoch_sim_test',
      registry,
      telemetry: new InMemorySessionTelemetry('render_registered', createClock()),
      saveRepository: new InMemorySaveSlotRepository(),
      clock: createClock(),
    });
    const previousWorld = coordinator.getWorldState();
    const character = registry.getAllCharacters()[0];
    if (character === undefined) throw new Error('Missing test character');
    expect(() =>
      registry.registerPack({
        epochId: 'epoch_sim_test',
        packId: 'cameo',
        packVersion: 1,
        imports: [],
        spaces: [],
        characters: [{ ...character, id: 'Bad.Id' }],
      }),
    ).toThrow(/Bad.Id/);
    expect(coordinator.getWorldState()).toBe(previousWorld);
    const frame = new RenderFrameBuilder().buildFrame({
      worldState: coordinator.getWorldState(),
      theme: { ...makeTheme(), id: 'theme_play', epochId: 'epoch_sim_test' },
      stage: makeStageBlueprint('space_alpha'),
      focusEntityId: 'char_alpha',
    });
    expect(frame.entityPoses.find((pose) => pose.entityId === 'char_alpha')?.semanticId).toBe(
      'npc.char_alpha',
    );
  });

  it('selects CameraVolumeBlueprint by priority then smallest AABB, falls back when outside all volumes, and interpolates smoothly via critically damped springs', () => {
    const theme = makeTheme();
    const stage = makeStage();
    const builder = new RenderFrameBuilder();

    // Outside all volumes ([99, 0, 99]) falls back to first volume ('vol_courtyard_wide')
    expect(selectActiveCameraVolume(stage, [99, 0, 99]).id).toBe('vol_courtyard_wide');
    // At [0, 0, 0], both priority-10 volumes contain the point -> smallest AABB ('vol_tie_smaller') wins
    expect(selectActiveCameraVolume(stage, [0, 0, 0]).id).toBe('vol_tie_smaller');

    const stateOutside = createInitialWorldState({
      epochId: 'epoch_1',
      entities: {
        char_alpha: makeEntity('char_alpha', [6, 0, 6]),
      },
    });

    // Frame 1 at [6, 0, 6]: inside outer courtyard volume (priority 0)
    const frame1 = builder.buildFrame({
      worldState: stateOutside,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      dtSeconds: 1 / 60,
    });

    expect(frame1.camera.activeVolumeId).toBe('vol_courtyard_wide');
    expect(frame1.camera.fovDegrees).toBeCloseTo(46);
    expect(frame1.camera.pitchDegrees).toBeCloseTo(-35);
    expect(frame1.camera.yawDegrees).toBeCloseTo(170);

    // Move char_alpha into [1.5, 0, 1.5], inside vol_alcove_tight (priority 10, yaw -170)
    const stateInside = createInitialWorldState({
      epochId: 'epoch_1',
      entities: {
        char_alpha: makeEntity('char_alpha', [1.5, 0, 1.5]),
      },
    });

    const frame2 = builder.buildFrame({
      worldState: stateInside,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      dtSeconds: 1 / 60,
    });

    expect(frame2.camera.activeVolumeId).toBe('vol_alcove_tight');
    // Spring smoothly moves FOV (46 -> 34), pitch (-35 -> -22), and camera height without instantaneous snap
    expect(frame2.camera.fovDegrees).toBeLessThan(46);
    expect(frame2.camera.fovDegrees).toBeGreaterThan(34);
    expect(frame2.camera.pitchDegrees).toBeGreaterThan(-35);
    expect(frame2.camera.pitchDegrees).toBeLessThan(-22);
    const courtyardHeight = cameraOffsetFor(170, -35, Math.hypot(10, 12))[1];
    const alcoveHeight = cameraOffsetFor(-170, -22, Math.hypot(4, 5))[1];
    expect(frame2.camera.position[1]).toBeLessThan(courtyardHeight);
    expect(frame2.camera.position[1]).toBeGreaterThan(alcoveHeight);

    // Oversized dtSeconds spike (5.0s) is clamped to 0.25s without overshooting past target
    const spikeFrame = builder.buildFrame({
      worldState: stateInside,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      dtSeconds: 5.0,
    });
    expect(Number.isFinite(spikeFrame.camera.fovDegrees)).toBe(true);
    expect(spikeFrame.camera.fovDegrees).toBeGreaterThanOrEqual(34);

    for (let i = 0; i < 40; i += 1) {
      builder.buildFrame({
        worldState: stateInside,
        theme,
        stage,
        focusEntityId: 'char_alpha',
        dtSeconds: 1 / 60,
      });
    }

    const converged = builder.buildFrame({
      worldState: stateInside,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      dtSeconds: 1 / 60,
    });
    expect(converged.camera.fovDegrees).toBeCloseTo(34, 2);
    expect(converged.camera.pitchDegrees).toBeCloseTo(-22, 2);
    expect(converged.camera.yawDegrees).toBeCloseTo(-170, 1);
  });

  it('applies Emergency and orbital Zenith Burn camera tilts & fog density, respects reduceMotionAndFlashing, and switches to debug_free_cam with +0.40 desaturation (clamped to 1.0)', () => {
    const theme = makeTheme(0.3);
    const highDesatTheme = makeTheme(0.8);
    const stage = makeStage();

    const baseWorld = createInitialWorldState({
      epochId: 'epoch_1',
      entities: {
        char_alpha: makeEntity('char_alpha', [6, 0, 6]),
      },
    });

    const { state: emergencyAndBurnWorld } = applyWorldEffects(baseWorld, [
      { type: 'trigger_emergency', emergencyId: 'emergency_plague' },
      { type: 'spend_orbital_delta', mode: 'burn', cost: 15 },
    ]);

    const builderNormal = new RenderFrameBuilder();
    const normalFrame = builderNormal.buildFrame({
      worldState: emergencyAndBurnWorld,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      reduceMotionAndFlashing: false,
    });

    // Base pitch -35, emergency -2.0, zenith burn -1.5 -> -38.5; roll +1.5; fogDensity * 1.35
    expect(normalFrame.camera.pitchDegrees).toBeCloseTo(-38.5);
    // The modifiers tilt the real pitch: the camera moves and still looks at the target.
    expectTripleClose(normalFrame.camera.lookAt, [6, 0, 6]);
    const tilted = cameraOffsetFor(170, -38.5, Math.hypot(10, 12));
    expectTripleClose(normalFrame.camera.position, [6 + tilted[0], tilted[1], 6 + tilted[2]]);
    expect(normalFrame.camera.rollDegrees).toBeCloseTo(1.5);
    expect(normalFrame.effectiveFogDensity).toBeCloseTo(0.025 * 1.35);
    expect(normalFrame.suppressGodRays).toBe(false);

    // With reduceMotionAndFlashing: true, camera tilts and emergency fog boost are suppressed and god-rays are disabled
    const builderReduced = new RenderFrameBuilder();
    const reducedFrame = builderReduced.buildFrame({
      worldState: emergencyAndBurnWorld,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      reduceMotionAndFlashing: true,
    });
    expect(reducedFrame.camera.pitchDegrees).toBeCloseTo(-35);
    expect(reducedFrame.camera.rollDegrees).toBe(0);
    expect(reducedFrame.effectiveFogDensity).toBeCloseTo(0.025);
    expect(reducedFrame.suppressGodRays).toBe(true);

    // Lab-mode cameraDeAnchored switches to debug_free_cam, applies freeCamOffset, and boosts desaturation by +0.40
    const deAnchoredFrame = builderReduced.buildFrame({
      worldState: emergencyAndBurnWorld,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      debugMode: true,
      cameraDeAnchored: true,
      freeCamOffset: [3, 2, -4],
    });
    expect(deAnchoredFrame.camera.cameraMode).toBe('debug_free_cam');
    expectTripleClose(deAnchoredFrame.camera.lookAt, [6 + 3, 2, 6 - 4]);
    const deAnchoredOffset = cameraOffsetFor(
      deAnchoredFrame.camera.yawDegrees,
      deAnchoredFrame.camera.pitchDegrees,
      Math.hypot(10, 12),
    );
    expectTripleClose(deAnchoredFrame.camera.position, [
      6 + 3 + deAnchoredOffset[0],
      2 + deAnchoredOffset[1],
      6 - 4 + deAnchoredOffset[2],
    ]);
    expect(deAnchoredFrame.effectiveDesaturation).toBeCloseTo(0.7);
    expect(deAnchoredFrame.domMirror.cameraMode).toBe('debug_free_cam');
    expect(deAnchoredFrame.domMirror.debugPaused).toBe(true);

    // Theme with 0.8 desaturation clamps to 1.0 under cameraDeAnchored
    const clampedFrame = builderReduced.buildFrame({
      worldState: emergencyAndBurnWorld,
      theme: highDesatTheme,
      stage,
      focusEntityId: 'char_alpha',
      debugMode: true,
      cameraDeAnchored: true,
    });
    expect(clampedFrame.effectiveDesaturation).toBe(1.0);
  });

  it('projects 3D world anchors into NDC with behind-camera and out-of-frustum culling and emits DebugInspectorCards for entities, props, and wall segments', () => {
    const theme = makeTheme();
    const stage = makeStage();
    const builder = new RenderFrameBuilder();
    const charVisual = CharacterVisualBlueprintSchema.parse({
      characterId: 'char_in_front',
      lineageId: 'lineage_char_in_front',
      heightScale: 1.1,
      primaryColorHex: '#3a404a',
      accentColorHex: '#7a684b',
    });

    // Camera on vol_tie_smaller's yaw -170 and pitch -20 line, looking at [0, 0, 0].
    // char_in_front at [0, 0, 0] is in front; char_behind sits twice as far out on the same line, behind the camera;
    // char_offscreen sits 50 m along the camera's screen-right direction, off-screen right.
    const behind = cameraOffsetFor(-170, -20, 2 * Math.hypot(4, 6));
    const yawRadians = (-170 * Math.PI) / 180;
    const offscreen = [50 * Math.cos(yawRadians), 0, -50 * Math.sin(yawRadians)] as const;
    const world = createInitialWorldState({
      epochId: 'epoch_1',
      entities: {
        char_in_front: makeEntity('char_in_front', [0, 0, 0]),
        char_behind: makeEntity('char_behind', behind),
        char_offscreen: makeEntity('char_offscreen', offscreen),
      },
      props: {
        door_01: {
          propId: 'door_01',
          spaceId: 'charnel_stairs',
          waypointId: 'wp_1',
          state: { locked: false },
          portalState: 'open',
        },
      },
    });

    const frame = builder.buildFrame({
      worldState: world,
      theme,
      stage,
      characterVisuals: [charVisual],
      focusPositionOverride: [0, 0, 0],
      debugMode: true,
      hoveredSemanticId: 'charnel_stairs.wall.north.seg_02',
      selectedSemanticId: 'npc.char_in_front',
    });

    expect(frame.propPoses[0]?.hingeYawOffsetRadians).toBeCloseTo(Math.PI * 0.5);

    const frontCard = frame.inspectorCards.find((c) => c.semanticId === 'npc.char_in_front');
    const behindCard = frame.inspectorCards.find((c) => c.semanticId === 'npc.char_behind');
    const offscreenCard = frame.inspectorCards.find((c) => c.semanticId === 'npc.char_offscreen');
    const propCard = frame.inspectorCards.find(
      (c) => c.semanticId === 'charnel_stairs.prop.door_01',
    );
    const wallCard = frame.inspectorCards.find(
      (c) => c.semanticId === 'charnel_stairs.wall.north.seg_02',
    );

    expect(frontCard).toBeDefined();
    expect(frontCard?.worldAnchor[1]).toBeCloseTo(1.8 * 1.1);
    expect(frontCard?.ndc.visibleInFrustum).toBe(true);
    expect(Math.abs(frontCard?.ndc.ndcX ?? 99)).toBeLessThanOrEqual(1);
    expect(Math.abs(frontCard?.ndc.ndcY ?? 99)).toBeLessThanOrEqual(1);
    expect(Math.abs(frontCard?.ndc.ndcZ ?? 99)).toBeLessThanOrEqual(1);

    expect(behindCard).toBeDefined();
    expect(behindCard?.ndc.clipW).toBeLessThanOrEqual(0);
    expect(behindCard?.ndc.visibleInFrustum).toBe(false);
    expect(behindCard?.ndc.ndcX).toBe(0);
    expect(behindCard?.ndc.ndcY).toBe(0);

    expect(offscreenCard).toBeDefined();
    expect(offscreenCard?.ndc.visibleInFrustum).toBe(false);
    expect(offscreenCard?.ndc.ndcX).toBe(1);

    expect(propCard?.targetKind).toBe('prop');
    expect(propCard?.summary['portalState']).toBe('open');
    expect(wallCard?.targetKind).toBe('wall_segment');

    expect(frame.domMirror).toEqual({
      activeSpaceId: 'charnel_stairs',
      hoveredSemanticId: 'charnel_stairs.wall.north.seg_02',
      selectedSemanticId: 'npc.char_in_front',
      cameraMode: 'tracking_volume',
      debugPaused: false,
    });

    // Degenerate camera parameters return visibleInFrustum: false without NaN
    const degenerate = projectWorldToNdc([0, 0, 0], {
      ...frame.camera,
      fovDegrees: 0,
    });
    expect(degenerate.visibleInFrustum).toBe(false);
    expect(Number.isFinite(degenerate.ndcX)).toBe(true);
  });

  it('lerps stage-local entity position and yaw between tick pose snapshots when alpha is strictly between 0 and 1', () => {
    const theme = makeTheme();
    const stage = makeStage();
    const world = createInitialWorldState({
      epochId: 'epoch_1',
      entities: {
        char_alpha: {
          ...makeEntity('char_alpha', [10, 0, 0]),
          yawRadians: Math.PI * 0.5,
        },
      },
    });
    const frame = new RenderFrameBuilder().buildFrame({
      worldState: world,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      tickInterpolation: {
        alpha: 0.5,
        fromPoses: {
          char_alpha: { position: [0, 0, 0], yawRadians: 0 },
        },
        toPoses: {
          char_alpha: { position: [10, 0, 0], yawRadians: Math.PI * 0.5 },
        },
        teleportEntityIds: [],
      },
    });
    const pose = frame.entityPoses.find((entry) => entry.entityId === 'char_alpha');
    expect(pose?.position[0]).toBeCloseTo(5);
    expect(pose?.position[1]).toBeCloseTo(0);
    expect(pose?.position[2]).toBeCloseTo(0);
    expect(pose?.yawRadians).toBeCloseTo(Math.PI * 0.25);
  });

  it('snaps teleported entities to the current simulation pose without cross-fade', () => {
    const theme = makeTheme();
    const stage = makeStage();
    const world = createInitialWorldState({
      epochId: 'epoch_1',
      entities: {
        char_alpha: { ...makeEntity('char_alpha', [12, 0, 0]), yawRadians: 0.2 },
      },
    });
    const frame = new RenderFrameBuilder().buildFrame({
      worldState: world,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      tickInterpolation: {
        alpha: 0.5,
        fromPoses: {
          char_alpha: { position: [0, 0, 0], yawRadians: 0 },
        },
        toPoses: {
          char_alpha: { position: [12, 0, 0], yawRadians: 0.2 },
        },
        teleportEntityIds: ['char_alpha'],
      },
    });
    const pose = frame.entityPoses.find((entry) => entry.entityId === 'char_alpha');
    expect(pose?.position[0]).toBeCloseTo(12);
    expect(pose?.yawRadians).toBeCloseTo(0.2);
  });

  it('de-anchors the camera without building inspector cards', () => {
    const theme = makeTheme();
    const stage = makeStage();
    const world = createInitialWorldState({
      epochId: 'epoch_1',
      entities: { char_alpha: makeEntity('char_alpha', [0, 0, 0]) },
      props: {},
    });
    const frame = new RenderFrameBuilder().buildFrame({
      worldState: world,
      theme,
      stage,
      focusEntityId: 'char_alpha',
      cameraDeAnchored: true,
      freeCamOffset: [1, 0, 0],
    });
    expect(frame.camera.cameraMode).toBe('debug_free_cam');
    expect(frame.inspectorCards).toEqual([]);
    expect(frame.effectiveDesaturation).toBeCloseTo(0.7);
  });
});

interface CameraVolumeSpec {
  readonly id: string;
  readonly yawDegrees: number;
  readonly pitchDegrees: number;
  readonly offset: readonly [number, number, number];
  readonly boundsMin?: readonly [number, number, number];
  readonly boundsMax?: readonly [number, number, number];
}

const CAMERA_SPACE = 'camera_space';
const EMPTY_WORLD = createInitialWorldState({ epochId: 'epoch_1', entities: {} });

function cameraStage(volumes: readonly CameraVolumeSpec[]) {
  return makeStageBlueprint(CAMERA_SPACE, {
    cameraVolumes: volumes.map((volume) => ({
      spaceId: CAMERA_SPACE,
      boundsMin: [-10, 0, -10],
      boundsMax: [10, 6, 10],
      ...volume,
    })),
  });
}

function cameraFrame(
  builder: RenderFrameBuilder,
  stage: BuildRenderFrameInput['stage'],
  focus: readonly [number, number, number],
  extra: Partial<BuildRenderFrameInput> = {},
): CameraRenderState {
  return builder.buildFrame({
    worldState: EMPTY_WORLD,
    theme: makeTheme(),
    stage,
    focusPositionOverride: focus,
    dtSeconds: 1 / 60,
    ...extra,
  }).camera;
}

function relative(camera: CameraRenderState): readonly [number, number, number] {
  return [
    camera.position[0] - camera.lookAt[0],
    camera.position[1] - camera.lookAt[1],
    camera.position[2] - camera.lookAt[2],
  ];
}

function cameraDistance(camera: CameraRenderState): number {
  const [x, y, z] = relative(camera);
  return Math.hypot(x, y, z);
}

describe('camera placed by yaw, pitch and distance', () => {
  const FLAT = { id: 'vol_flat', yawDegrees: 0, pitchDegrees: -30, offset: [0, 0, 10] } as const;

  it('places the camera at yaw 0, pitch -30 and the offset length, looking at the target', () => {
    const camera = cameraFrame(new RenderFrameBuilder(), cameraStage([FLAT]), [1, 0, 2]);
    expectTripleClose(camera.lookAt, [1, 0, 2]);
    expectTripleClose(relative(camera), [0, 5, 10 * Math.cos(Math.PI / 6)]);
    expect(camera.controlYawDegrees).toBe(0);
  });

  it('turns the camera a quarter turn about the target at yaw 90', () => {
    const camera = cameraFrame(
      new RenderFrameBuilder(),
      cameraStage([{ ...FLAT, yawDegrees: 90 }]),
      [0, 0, 0],
    );
    expectTripleClose(relative(camera), [10 * Math.cos(Math.PI / 6), 5, 0]);
  });

  it('reads only the offset length, not its direction', () => {
    const a = cameraFrame(new RenderFrameBuilder(), cameraStage([FLAT]), [0, 0, 0]);
    const b = cameraFrame(
      new RenderFrameBuilder(),
      cameraStage([{ ...FLAT, offset: [6, 8, 0] }]),
      [0, 0, 0],
    );
    expectTripleClose(a.position, b.position);
  });

  it('settles at the zoom-out factor times the distance with the same yaw and pitch', () => {
    const builder = new RenderFrameBuilder();
    const stage = cameraStage([FLAT]);
    const normal = cameraFrame(builder, stage, [0, 0, 0]);
    let zoomed = normal;
    for (let i = 0; i < 300; i += 1) {
      zoomed = cameraFrame(builder, stage, [0, 0, 0], { zoomedOut: true });
    }
    expect(cameraDistance(zoomed)).toBeCloseTo(10 * CAMERA_ZOOM_OUT_FACTOR, 6);
    const scaled = relative(normal).map((v) => v * CAMERA_ZOOM_OUT_FACTOR);
    expectTripleClose(relative(zoomed), [scaled[0] ?? 0, scaled[1] ?? 0, scaled[2] ?? 0]);
  });

  it('cuts the zoom on the next frame under reduced motion', () => {
    const builder = new RenderFrameBuilder();
    const stage = cameraStage([FLAT]);
    cameraFrame(builder, stage, [0, 0, 0], { reduceMotionAndFlashing: true });
    const zoomed = cameraFrame(builder, stage, [0, 0, 0], {
      reduceMotionAndFlashing: true,
      zoomedOut: true,
    });
    expect(cameraDistance(zoomed)).toBeCloseTo(10 * CAMERA_ZOOM_OUT_FACTOR, 9);
  });

  it('eases the zoom without reduced motion', () => {
    const builder = new RenderFrameBuilder();
    const stage = cameraStage([FLAT]);
    cameraFrame(builder, stage, [0, 0, 0]);
    const next = cameraDistance(cameraFrame(builder, stage, [0, 0, 0], { zoomedOut: true }));
    expect(next).toBeGreaterThan(10);
    expect(next).toBeLessThan(10 * CAMERA_ZOOM_OUT_FACTOR);
  });

  const SPLIT = (yawB: number) =>
    cameraStage([
      { ...FLAT, id: 'vol_west', boundsMin: [-10, 0, -10], boundsMax: [0, 6, 10] },
      {
        ...FLAT,
        id: 'vol_east',
        yawDegrees: yawB,
        boundsMin: [0.5, 0, -10],
        boundsMax: [10, 6, 10],
      },
    ]);

  it('cuts a volume yaw change under reduced motion', () => {
    const builder = new RenderFrameBuilder();
    const stage = SPLIT(90);
    cameraFrame(builder, stage, [-5, 0, 0], { reduceMotionAndFlashing: true });
    const east = cameraFrame(builder, stage, [5, 0, 0], { reduceMotionAndFlashing: true });
    expect(east.activeVolumeId).toBe('vol_east');
    expect(east.yawDegrees).toBe(90);
    expectTripleClose(relative(east), cameraOffsetFor(90, -30, 10));
  });

  it('reports the target volume yaw as the control yaw while the camera blends', () => {
    const builder = new RenderFrameBuilder();
    const stage = SPLIT(45);
    cameraFrame(builder, stage, [-5, 0, 0]);
    let previousYaw = 0;
    for (let i = 0; i < 10; i += 1) {
      const camera = cameraFrame(builder, stage, [5, 0, 0]);
      expect(camera.controlYawDegrees).toBe(45);
      expect(camera.yawDegrees).toBeGreaterThan(previousYaw);
      expect(camera.yawDegrees).toBeLessThan(45);
      previousYaw = camera.yawDegrees;
    }
    const back = cameraFrame(
      new RenderFrameBuilder(),
      cameraStage([{ ...FLAT, yawDegrees: -180 }]),
      [0, 0, 0],
    );
    expect(back.controlYawDegrees).toBe(180);
  });

  it('keeps a zero-length or non-finite offset finite at the minimum distance', () => {
    const zero = cameraStage([{ ...FLAT, offset: [0, 0, 0] }]);
    const valid = cameraStage([FLAT]);
    const nonFinite = {
      ...valid,
      cameraVolumes: valid.cameraVolumes.map((volume) => ({
        ...volume,
        offset: [Number.POSITIVE_INFINITY, Number.NaN, 0] as const,
      })),
    };
    for (const stage of [zero, nonFinite]) {
      const builder = new RenderFrameBuilder();
      for (let i = 0; i < 2; i += 1) {
        const camera = cameraFrame(builder, stage, [0, 0, 0]);
        expect(camera.position.every(Number.isFinite)).toBe(true);
        expect(cameraDistance(camera)).toBeCloseTo(CAMERA_MIN_DISTANCE_METERS, 9);
      }
    }
  });
  it('tilts the real pitch for Emergency alone and for the zenith burn alone', () => {
    const stage = cameraStage([FLAT]);
    const { state: emergencyWorld } = applyWorldEffects(EMPTY_WORLD, [
      { type: 'trigger_emergency', emergencyId: 'emergency_plague' },
    ]);
    const { state: burnWorld } = applyWorldEffects(EMPTY_WORLD, [
      { type: 'spend_orbital_delta', mode: 'burn', cost: 15 },
    ]);
    for (const [worldState, pitch] of [
      [emergencyWorld, -32],
      [burnWorld, -31.5],
    ] as const) {
      const camera = cameraFrame(new RenderFrameBuilder(), stage, [1, 0, 1], { worldState });
      expect(camera.pitchDegrees).toBeCloseTo(pitch, 9);
      expectTripleClose(camera.lookAt, [1, 0, 1]);
      expectTripleClose(relative(camera), cameraOffsetFor(0, pitch, 10));
    }
  });

  it('clamps a steep pitch with modifiers so the camera stays above and in front', () => {
    const valid = cameraStage([FLAT]);
    const steep = {
      ...valid,
      cameraVolumes: valid.cameraVolumes.map((volume) => ({ ...volume, pitchDegrees: -88 })),
    };
    const { state: worldState } = applyWorldEffects(EMPTY_WORLD, [
      { type: 'trigger_emergency', emergencyId: 'emergency_plague' },
      { type: 'spend_orbital_delta', mode: 'burn', cost: 15 },
    ]);
    const camera = cameraFrame(new RenderFrameBuilder(), steep, [0, 0, 0], { worldState });
    expect(camera.pitchDegrees).toBe(-89);
    expectTripleClose(relative(camera), cameraOffsetFor(0, -89, 10));
    expect(relative(camera)[2]).toBeGreaterThan(0);
  });

  it('falls back to a finite pitch and yaw for a non-finite volume angle', () => {
    const valid = cameraStage([FLAT]);
    const broken = {
      ...valid,
      cameraVolumes: valid.cameraVolumes.map((volume) => ({
        ...volume,
        pitchDegrees: Number.NaN,
        yawDegrees: Number.POSITIVE_INFINITY,
      })),
    };
    const builder = new RenderFrameBuilder();
    for (let i = 0; i < 3; i += 1) {
      const camera = cameraFrame(builder, broken, [0, 0, 0]);
      expect(camera.pitchDegrees).toBe(0);
      expect(camera.yawDegrees).toBe(0);
      expect(camera.controlYawDegrees).toBe(0);
      expectTripleClose(relative(camera), [0, 0, 10]);
    }
    const recovered = cameraFrame(builder, valid, [0, 0, 0], { reduceMotionAndFlashing: true });
    expectTripleClose(relative(recovered), cameraOffsetFor(0, -30, 10));
  });
});
