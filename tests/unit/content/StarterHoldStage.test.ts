import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildDirectGeometry,
  RenderFrameBuilder,
  resolvePropShape,
  SimulationCoordinator,
  spaceOrigin,
  toLocal,
} from '../../../src/application/index.js';
import {
  DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT,
  DEFAULT_HIGHGLASS_VISUAL_THEME,
  STARTER_HOLD_CHAMBERS_STAGE,
  STARTER_HOLD_CHARACTER_VISUALS,
  STARTER_HOLD_PACK,
  STARTER_HOLD_STAGE_DIRECTORY,
  STARTER_HOLD_YARD_STAGE,
} from '../../../src/content/index.js';
import { STARTER_HOLD_SHAPES } from '../../../src/content/scene/starterHoldStages.js';
import {
  createInitialWorldState,
  DIRECT_BODY_RADIUS_METERS,
  type DirectBlocker,
  type DirectGroundPoint,
  EpochModuleRegistry,
  FAST_EVAL_PACING_CONFIG,
  planWaypointPath,
  type PortalState,
  type TelemetryClock,
} from '../../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../../src/infrastructure/index.js';

const HIGHGLASS_IDS = [
  'space_glass_yard',
  'space_player_chambers',
  'char_yard_walker',
  'char_player_operative',
  'prop_chambers_door',
] as const;

function createClock(): TelemetryClock {
  return {
    nowIso(): string {
      return '2026-11-07T20:00:00.000Z';
    },
    elapsedSessionMs(): number {
      return 0;
    },
  };
}

function coordinator(): SimulationCoordinator {
  const registry = new EpochModuleRegistry();
  registry.registerPack(STARTER_HOLD_PACK);
  return new SimulationCoordinator({
    epochId: STARTER_HOLD_PACK.epochId,
    registry,
    telemetry: new InMemorySessionTelemetry('session_starter_hold', createClock()),
    saveRepository: new InMemorySaveSlotRepository(),
    clock: createClock(),
    pacingConfig: FAST_EVAL_PACING_CONFIG,
  });
}

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      files.push(...sourceFiles(path));
      continue;
    }
    if (path.endsWith('.ts')) {
      files.push(path);
    }
  }
  return files;
}

describe('starter hold pack and stages', () => {
  it('registers the yard, the chambers, the open door, and exactly two characters', () => {
    const registry = new EpochModuleRegistry();
    registry.registerPack(STARTER_HOLD_PACK);
    expect(registry.getPrimaryPackIdentity()).toEqual({
      epochId: 'epoch_1_highglass',
      packId: 'starter_hold',
      packVersion: 1,
    });

    expect(registry.getSpace('space_glass_yard').kind).toBe('outdoor_area');
    expect(registry.getSpace('space_player_chambers').kind).toBe('indoor_room');
    const door = registry.getProp('prop_chambers_door');
    expect(door.portalState).toBe('open');
    expect(door.portalTargetWaypointId).toBe('wp_player_chambers_threshold');
    expect(registry.getWaypoint('wp_player_chambers_threshold').spaceId).toBe(
      'space_player_chambers',
    );
    expect(
      registry
        .getAllCharacters()
        .map((character) => character.id)
        .sort(),
    ).toEqual(['char_player_operative', 'char_yard_walker']);
    expect(STARTER_HOLD_PACK.offices).toBeUndefined();
    expect(STARTER_HOLD_PACK.rivals).toBeUndefined();
    expect(STARTER_HOLD_PACK.threads).toBeUndefined();
  });

  it('gives every pack character a visual with the same id and resolves both stages', () => {
    const characters = STARTER_HOLD_PACK.characters ?? [];
    expect(characters.length).toBeGreaterThan(0);
    for (const character of characters) {
      const matches = STARTER_HOLD_CHARACTER_VISUALS.filter(
        (visual) => visual.characterId === character.id,
      );
      expect(matches).toEqual([
        expect.objectContaining({
          characterId: character.id,
          lineageId: character.lineageId,
        }),
      ]);
    }
    expect(Object.keys(STARTER_HOLD_STAGE_DIRECTORY).sort()).toEqual(
      STARTER_HOLD_PACK.spaces.map((space) => space.id).sort(),
    );
    for (const space of STARTER_HOLD_PACK.spaces) {
      const stage = STARTER_HOLD_STAGE_DIRECTORY[space.id];
      expect(stage?.spaceId).toBe(space.id);
      if (stage === undefined) {
        continue;
      }
      expect(stage.footprint.widthMeters).toBe(12);
      expect(stage.footprint.depthMeters).toBe(10);
      const halfWidth = stage.footprint.widthMeters / 2;
      const halfDepth = stage.footprint.depthMeters / 2;
      const volume = stage.cameraVolumes[0];
      expect(volume).toBeDefined();
      if (volume === undefined) {
        continue;
      }
      const origin = spaceOrigin(space.waypoints.map((waypoint) => waypoint.position));
      for (const waypoint of space.waypoints) {
        const [x, , z] = toLocal(waypoint.position, origin);
        expect(Math.abs(x)).toBeLessThanOrEqual(halfWidth);
        expect(Math.abs(z)).toBeLessThanOrEqual(halfDepth);
        expect(x).toBeGreaterThanOrEqual(volume.boundsMin[0]);
        expect(x).toBeLessThanOrEqual(volume.boundsMax[0]);
        expect(z).toBeGreaterThanOrEqual(volume.boundsMin[2]);
        expect(z).toBeLessThanOrEqual(volume.boundsMax[2]);
      }
      for (const prop of stage.props) {
        const [x, , z] = toLocal(prop.position, origin);
        expect(Math.abs(x)).toBeLessThanOrEqual(halfWidth);
        expect(Math.abs(z)).toBeLessThanOrEqual(halfDepth);
      }
    }
  });

  it('keeps every authored camera volume on focus plus offset', () => {
    const world = createInitialWorldState({ epochId: 'epoch_1', entities: {} });
    const stages = [
      STARTER_HOLD_YARD_STAGE,
      STARTER_HOLD_CHAMBERS_STAGE,
      DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT,
    ];
    let checked = 0;
    for (const stage of stages) {
      for (const volume of stage.cameraVolumes) {
        const focus = [
          (volume.boundsMin[0] + volume.boundsMax[0]) / 2,
          (volume.boundsMin[1] + volume.boundsMax[1]) / 2,
          (volume.boundsMin[2] + volume.boundsMax[2]) / 2,
        ] as const;
        const { camera } = new RenderFrameBuilder().buildFrame({
          worldState: world,
          theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
          stage,
          focusPositionOverride: focus,
        });
        expect(camera.activeVolumeId).toBe(volume.id);
        camera.position.forEach((value, axis) => {
          const placed = value - (focus[axis] ?? Number.NaN);
          expect(Math.abs(placed - (volume.offset[axis] ?? Number.NaN))).toBeLessThan(0.001);
        });
        checked += 1;
      }
    }
    expect(checked).toBe(stages.reduce((sum, stage) => sum + stage.cameraVolumes.length, 0));
    expect(checked).toBeGreaterThanOrEqual(4);
  });

  it('poses the chambers door as a portal on the yard stage', () => {
    expect(STARTER_HOLD_YARD_STAGE.spaceId).toBe(STARTER_HOLD_PACK.spaces[0]?.id);
    expect(STARTER_HOLD_CHAMBERS_STAGE.spaceId).toBe(STARTER_HOLD_PACK.spaces[1]?.id);
    expect(
      STARTER_HOLD_YARD_STAGE.props.find((prop) => prop.propId === 'prop_chambers_door')?.isPortal,
    ).toBe(true);
  });

  it('gives every stage prop a frozen shape entry and leaves the prop surface to the shape', () => {
    expect(Object.isFrozen(STARTER_HOLD_SHAPES)).toBe(true);
    expect(Object.isFrozen(STARTER_HOLD_SHAPES['oak_portal_door']?.parts[0]?.offset)).toBe(true);
    const door = STARTER_HOLD_YARD_STAGE.props.find((prop) => prop.propId === 'prop_chambers_door');
    expect(door?.kitbashId).toBe('oak_portal_door');
    for (const stage of Object.values(STARTER_HOLD_STAGE_DIRECTORY)) {
      for (const prop of stage.props) {
        expect(prop.surfaceMaterial).toBeUndefined();
        const resolved = resolvePropShape(prop, STARTER_HOLD_SHAPES);
        expect(resolved.ok).toBe(true);
      }
    }
    expect(door === undefined ? null : resolvePropShape(door, STARTER_HOLD_SHAPES)).toMatchObject({
      ok: true,
      surface: 'wood',
      parts: [{ primitive: 'box', width: 1.2, height: 2.2, depth: 0.14, offset: [0.6, 1.1, 0] }],
    });
    expect(STARTER_HOLD_SHAPES['crate_prop']?.parts).toEqual([
      { primitive: 'box', width: 0.9, height: 0.9, depth: 0.9, offset: [0, 0.45, 0] },
    ]);
  });

  it('keeps the Highglass ids out of domain and application source', () => {
    const sources = [...sourceFiles('src/domain'), ...sourceFiles('src/application')];
    const combined = sources.map((path) => readFileSync(path, 'utf8')).join('\n');
    for (const id of HIGHGLASS_IDS) {
      expect(combined).not.toContain(id);
    }
  });

  it('walks the yard character through the open door and plans the return', () => {
    const sim = coordinator();
    expect(sim.requestWaypointMove('char_yard_walker', 'wp_player_chambers_threshold')).toBe(
      'path',
    );
    const step = sim.stepFrame(10);
    const walker = step.state.entities['char_yard_walker'];
    expect(walker?.spaceId).toBe('space_player_chambers');
    expect(step.arrivals.some((event) => event.waypointId === 'wp_player_chambers_threshold')).toBe(
      true,
    );

    const door = step.state.props['prop_chambers_door'];
    const plan = planWaypointPath(
      sim.getRegistry().getAllSpaces(),
      [
        {
          nearWaypointId: 'wp_glass_yard_threshold',
          farWaypointId: 'wp_player_chambers_threshold',
          ...(door?.portalState !== undefined ? { portalState: door.portalState } : {}),
        },
      ],
      'wp_player_chambers_threshold',
      'wp_glass_yard_threshold',
    );
    expect(plan.status).toBe('path');
  });

  it('refuses the yard crossing when the door is barred', () => {
    const sim = coordinator();
    expect(sim.requestSetPortalState('prop_chambers_door', 'barred')).toBe('updated');
    expect(sim.requestWaypointMove('char_yard_walker', 'wp_player_chambers_threshold')).toBe(
      'blocked',
    );
    expect(sim.getWorldState().entities['char_yard_walker']?.spaceId).toBe('space_glass_yard');
  });
});

describe('starter hold direct walking geometry', () => {
  const STATES: readonly PortalState[] = ['open', 'ajar', 'closed', 'barred'];
  const THRESHOLDS: Readonly<Record<string, DirectGroundPoint>> = {
    space_glass_yard: [4, 0],
    space_player_chambers: [6, 1],
  };

  function geometry() {
    return buildDirectGeometry({
      stages: new Map(Object.entries(STARTER_HOLD_STAGE_DIRECTORY)),
      shapes: STARTER_HOLD_SHAPES,
      spaces: STARTER_HOLD_PACK.spaces,
    });
  }

  function doorIn(spaceId: string): DirectBlocker {
    const door = geometry()
      .spaces.get(spaceId)
      ?.blockers.find((blocker) => blocker.propId === 'prop_chambers_door');
    if (door === undefined) throw new Error(`no door footprint in ${spaceId}`);
    return door;
  }

  /** Distance from a point to the door leaf's footprint in a state, using the renderer's rotation sense. */
  function leafDistance(point: DirectGroundPoint, door: DirectBlocker, state: PortalState): number {
    if (door.kind !== 'rectangle') throw new Error('the door leaf is a box');
    const yaw = door.yawRadians + (door.hingeYawByState?.[state] ?? 0);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const center = [
      door.position[0] + door.offset[0] * cos + door.offset[1] * sin,
      door.position[1] - door.offset[0] * sin + door.offset[1] * cos,
    ] as const;
    const dx = point[0] - center[0];
    const dz = point[1] - center[1];
    const localX = dx * cos - dz * sin;
    const localZ = dx * sin + dz * cos;
    const qx = Math.abs(localX) - door.halfExtents[0];
    const qz = Math.abs(localZ) - door.halfExtents[1];
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
  }

  function crossingIn(spaceId: string): DirectGroundPoint {
    const side = geometry().portalSides.find(
      (candidate) => candidate.propId === 'prop_chambers_door' && candidate.spaceId === spaceId,
    );
    if (side === undefined) throw new Error(`no crossing side in ${spaceId}`);
    return side.crossing;
  }

  it('makes the operative direct and keeps the walker on waypoints', () => {
    const entities = coordinator().getWorldState().entities;
    expect(entities['char_player_operative']?.locomotionMode).toBe('direct');
    expect('locomotionMode' in (entities['char_yard_walker'] ?? {})).toBe(false);
  });

  it('crosses the yard door with W and the chambers door with S', () => {
    const yard = crossingIn('space_glass_yard');
    const chambers = crossingIn('space_player_chambers');
    expect(yard[0]).toBeCloseTo(0, 9);
    expect(yard[1]).toBeCloseTo(-1, 9);
    expect(chambers[0]).toBeCloseTo(0, 9);
    expect(chambers[1]).toBeCloseTo(1, 9);
  });

  it('keeps every landing and approach clear of the leaf in every state', () => {
    for (const [spaceId, threshold] of Object.entries(THRESHOLDS)) {
      const door = doorIn(spaceId);
      const crossing = crossingIn(spaceId);
      const floor = geometry().spaces.get(spaceId)?.floor;
      for (const state of STATES) {
        expect(leafDistance(threshold, door, state)).toBeGreaterThanOrEqual(0.5 - 1e-9);
        // The approach runs back into the room against the crossing direction.
        for (let back = 0; back <= 2; back += 0.25) {
          const point: DirectGroundPoint = [
            threshold[0] - crossing[0] * back,
            threshold[1] - crossing[1] * back,
          ];
          expect(leafDistance(point, door, state)).toBeGreaterThan(DIRECT_BODY_RADIUS_METERS);
          expect(point[0]).toBeGreaterThanOrEqual(floor?.minX ?? Number.NaN);
          expect(point[0]).toBeLessThanOrEqual(floor?.maxX ?? Number.NaN);
          expect(point[1]).toBeGreaterThanOrEqual(floor?.minZ ?? Number.NaN);
          expect(point[1]).toBeLessThanOrEqual(floor?.maxZ ?? Number.NaN);
        }
      }
    }
  });

  it('lays the closed leaf across the crossing line and swings it away when passable', () => {
    for (const [spaceId, threshold] of Object.entries(THRESHOLDS)) {
      const door = doorIn(spaceId);
      const crossing = crossingIn(spaceId);
      const onLine: DirectGroundPoint = [
        threshold[0] + crossing[0] * 0.6,
        threshold[1] + crossing[1] * 0.6,
      ];
      expect(leafDistance(onLine, door, 'closed')).toBeLessThan(0);
      expect(leafDistance(onLine, door, 'barred')).toBeLessThan(0);
      expect(leafDistance(onLine, door, 'open')).toBeGreaterThan(DIRECT_BODY_RADIUS_METERS);
    }
    // Pins the rotation sense: the ajar yard leaf's centre swings toward −Z, to about (3.96, −0.82).
    const yardDoor = doorIn('space_glass_yard');
    const ajarCentre: DirectGroundPoint = [3.4 + 0.6 * Math.cos(0.38), -0.6 - 0.6 * Math.sin(0.38)];
    expect(leafDistance(ajarCentre, yardDoor, 'ajar')).toBeLessThan(-0.05);
  });
});
