import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildDirectGeometry,
  PlaySession,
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
  'space_record_hall',
  'char_yard_walker',
  'char_player_operative',
  'char_record_clerk',
  'prop_chambers_door',
  'prop_record_hall_door',
  'prop_record_hall_postern',
  'prop_yard_crate',
  'prop_yard_barrel',
  'prop_chambers_stack',
  'prop_chambers_barrel',
  'prop_record_hall_boulder',
  'prop_record_hall_crate',
  'prop_yard_chambers_jamb_left',
  'prop_yard_chambers_jamb_right',
  'prop_yard_postern_jamb_left',
  'prop_yard_postern_jamb_right',
  'prop_chambers_yard_jamb_left',
  'prop_chambers_yard_jamb_right',
  'prop_chambers_hall_jamb_left',
  'prop_chambers_hall_jamb_right',
  'prop_hall_chambers_jamb_left',
  'prop_hall_chambers_jamb_right',
  'prop_hall_yard_jamb_left',
  'prop_hall_yard_jamb_right',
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
  it('registers the three-room hold, its portals and props, and exactly three characters', () => {
    const registry = new EpochModuleRegistry();
    registry.registerPack(STARTER_HOLD_PACK);
    expect(registry.getPrimaryPackIdentity()).toEqual({
      epochId: 'epoch_1_highglass',
      packId: 'starter_hold',
      packVersion: 1,
    });

    expect(registry.getSpace('space_glass_yard').kind).toBe('outdoor_area');
    expect(registry.getSpace('space_player_chambers').kind).toBe('indoor_room');
    expect(registry.getSpace('space_record_hall').kind).toBe('indoor_room');
    const portals = [
      registry.getProp('prop_chambers_door'),
      registry.getProp('prop_record_hall_door'),
      registry.getProp('prop_record_hall_postern'),
    ];
    expect(portals.map((prop) => prop.portalState)).toEqual(['open', 'ajar', 'closed']);
    expect(portals.map((prop) => prop.portalTargetWaypointId)).toEqual([
      'wp_player_chambers_threshold',
      'wp_record_hall_entry',
      'wp_record_hall_postern',
    ]);
    for (const propId of [
      'prop_yard_crate',
      'prop_yard_barrel',
      'prop_chambers_stack',
      'prop_chambers_barrel',
      'prop_record_hall_boulder',
      'prop_record_hall_crate',
    ]) {
      expect(registry.getProp(propId).tier).toBe('static');
    }
    for (const propId of HIGHGLASS_IDS.filter((id) => id.includes('_jamb_'))) {
      expect(registry.getProp(propId).tier).toBe('static');
    }
    expect(registry.getWaypoint('wp_player_chambers_threshold').spaceId).toBe(
      'space_player_chambers',
    );
    expect(
      registry
        .getAllCharacters()
        .map((character) => character.id)
        .sort(),
    ).toEqual(['char_player_operative', 'char_record_clerk', 'char_yard_walker']);
    expect(registry.getCharacter('char_player_operative').yawSpeedRadiansPerSec).toBe(12);
    expect(registry.getCharacter('char_yard_walker').yawSpeedRadiansPerSec).toBe(6);
    expect(registry.getCharacter('char_record_clerk').startingWaypointId).toBe(
      'wp_record_hall_desk',
    );
    expect(registry.getCharacter('char_record_clerk').yawSpeedRadiansPerSec).toBe(6);
    expect(STARTER_HOLD_PACK.offices).toBeUndefined();
    expect(STARTER_HOLD_PACK.rivals).toBeUndefined();
    expect(STARTER_HOLD_PACK.threads).toBeUndefined();
  });

  it('gives every pack character a visual with the same id and resolves all three stages', () => {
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

  it('poses the shared portals on each connected stage', () => {
    expect(STARTER_HOLD_YARD_STAGE.spaceId).toBe(STARTER_HOLD_PACK.spaces[0]?.id);
    expect(STARTER_HOLD_CHAMBERS_STAGE.spaceId).toBe(STARTER_HOLD_PACK.spaces[1]?.id);
    expect(STARTER_HOLD_STAGE_DIRECTORY['space_record_hall']?.spaceId).toBe('space_record_hall');
    for (const [spaceId, propIds] of [
      ['space_glass_yard', ['prop_chambers_door', 'prop_record_hall_postern']],
      ['space_player_chambers', ['prop_chambers_door', 'prop_record_hall_door']],
      ['space_record_hall', ['prop_record_hall_door', 'prop_record_hall_postern']],
    ] as const) {
      for (const propId of propIds) {
        expect(
          STARTER_HOLD_STAGE_DIRECTORY[spaceId]?.props.find((prop) => prop.propId === propId)
            ?.isPortal,
        ).toBe(true);
      }
      const jambs = STARTER_HOLD_STAGE_DIRECTORY[spaceId]?.props.filter(
        (prop) => prop.kitbashId === 'doorway_jamb',
      );
      expect(jambs).toHaveLength(4);
      expect(jambs?.every((jamb) => jamb.isPortal === false)).toBe(true);
    }
  });

  it('keeps two registered collision props in each room clear of all waypoints', () => {
    for (const space of STARTER_HOLD_PACK.spaces) {
      const stage = STARTER_HOLD_STAGE_DIRECTORY[space.id];
      expect(stage).toBeDefined();
      const staticProps =
        stage?.props.filter(
          (prop) =>
            prop.kitbashId !== 'doorway_jamb' &&
            STARTER_HOLD_PACK.props?.some(
              (registered) => registered.id === prop.propId && registered.tier === 'static',
            ),
        ) ?? [];
      expect(staticProps.length).toBeGreaterThanOrEqual(2);
      for (const prop of staticProps) {
        const [px, , pz] = prop.position;
        for (const waypoint of space.waypoints) {
          const [wx, , wz] = waypoint.position;
          expect(Math.hypot(px - wx, pz - wz)).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });

  it('exposes the same transformed chamber footprints to the lab overlay and direct movement', () => {
    const session = new PlaySession(coordinator(), new RenderFrameBuilder(), {
      stages: new Map(Object.entries(STARTER_HOLD_STAGE_DIRECTORY)),
      shapes: STARTER_HOLD_SHAPES,
      characterVisuals: STARTER_HOLD_CHARACTER_VISUALS,
      theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
      focusEntityId: 'char_player_operative',
    });
    const footprints = session.getNonPortalCollisionFootprints('space_player_chambers');
    expect(footprints).toHaveLength(15);
    expect(footprints.slice(0, 3).map((footprint) => footprint.propId)).toEqual([
      'prop_chambers_stack',
      'prop_chambers_stack',
      'prop_chambers_barrel',
    ]);
    expect(footprints.slice(3).map((footprint) => footprint.propId)).toEqual([
      'prop_chambers_yard_jamb_left',
      'prop_chambers_yard_jamb_left',
      'prop_chambers_yard_jamb_left',
      'prop_chambers_yard_jamb_right',
      'prop_chambers_yard_jamb_right',
      'prop_chambers_yard_jamb_right',
      'prop_chambers_hall_jamb_left',
      'prop_chambers_hall_jamb_left',
      'prop_chambers_hall_jamb_left',
      'prop_chambers_hall_jamb_right',
      'prop_chambers_hall_jamb_right',
      'prop_chambers_hall_jamb_right',
    ]);
    expect(footprints[0]).toMatchObject({
      kind: 'rectangle',
      position: [11, 2],
      offset: [0, 0],
      halfExtents: [0.48, 0.48],
    });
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
    expect(STARTER_HOLD_SHAPES['barrel_prop']?.parts[0]?.primitive).toBe('cylinder');
    expect(STARTER_HOLD_SHAPES['boulder_prop']?.parts[0]?.primitive).toBe('icosahedron');
    expect(STARTER_HOLD_SHAPES['crate_stack']?.parts).toHaveLength(2);
    expect(STARTER_HOLD_SHAPES['doorway_jamb']?.parts[0]).toMatchObject({
      primitive: 'box',
      width: 0.24,
      height: 2.5,
      depth: 0.24,
    });
    expect(STARTER_HOLD_SHAPES['doorway_jamb']?.parts).toHaveLength(3);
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
    const step = sim.stepFrame(20);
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
  const PORTALS = [
    {
      propId: 'prop_chambers_door',
      sides: [
        { spaceId: 'space_glass_yard', threshold: [4, -5.8], crossing: [0, -1] },
        { spaceId: 'space_player_chambers', threshold: [6, 1], crossing: [0, 1] },
      ],
    },
    {
      propId: 'prop_record_hall_door',
      sides: [
        { spaceId: 'space_player_chambers', threshold: [7, -2], crossing: [0, -1] },
        { spaceId: 'space_record_hall', threshold: [20, 2], crossing: [0, 1] },
      ],
    },
    {
      propId: 'prop_record_hall_postern',
      sides: [
        { spaceId: 'space_glass_yard', threshold: [2, 3], crossing: [0, 1] },
        { spaceId: 'space_record_hall', threshold: [20, -2], crossing: [0, -1] },
      ],
    },
  ] as const;

  function geometry() {
    return buildDirectGeometry({
      stages: new Map(Object.entries(STARTER_HOLD_STAGE_DIRECTORY)),
      shapes: STARTER_HOLD_SHAPES,
      spaces: STARTER_HOLD_PACK.spaces,
    });
  }

  function doorIn(spaceId: string, propId: string): DirectBlocker {
    const door = geometry()
      .spaces.get(spaceId)
      ?.blockers.find((blocker) => blocker.propId === propId);
    if (door === undefined) throw new Error(`no '${propId}' footprint in ${spaceId}`);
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

  function crossingIn(spaceId: string, propId: string): DirectGroundPoint {
    const side = geometry().portalSides.find(
      (candidate) => candidate.propId === propId && candidate.spaceId === spaceId,
    );
    if (side === undefined) throw new Error(`no '${propId}' crossing side in ${spaceId}`);
    return side.crossing;
  }

  it('makes the operative direct and keeps the walker on waypoints', () => {
    const entities = coordinator().getWorldState().entities;
    expect(entities['char_player_operative']?.locomotionMode).toBe('direct');
    expect('locomotionMode' in (entities['char_yard_walker'] ?? {})).toBe(false);
  });

  it('points each portal side along its authored room crossing direction', () => {
    for (const portal of PORTALS) {
      for (const side of portal.sides) {
        const actual = crossingIn(side.spaceId, portal.propId);
        expect(actual[0]).toBeCloseTo(side.crossing[0], 9);
        expect(actual[1]).toBeCloseTo(side.crossing[1], 9);
      }
    }
  });

  it('keeps every portal landing and approach clear of its leaf in every state', () => {
    for (const portal of PORTALS) {
      for (const side of portal.sides) {
        const door = doorIn(side.spaceId, portal.propId);
        const floor = geometry().spaces.get(side.spaceId)?.floor;
        const stage = STARTER_HOLD_STAGE_DIRECTORY[side.spaceId];
        const jambs = stage?.props.filter((prop) => prop.kitbashId === 'doorway_jamb') ?? [];
        expect(jambs).toHaveLength(4);
        for (const jamb of jambs) {
          expect(
            Math.hypot(side.threshold[0] - jamb.position[0], side.threshold[1] - jamb.position[2]),
          ).toBeGreaterThan(0.5);
        }
        for (const state of STATES) {
          expect(leafDistance(side.threshold, door, state)).toBeGreaterThanOrEqual(0.5 - 1e-9);
          // The approach runs back into the room against the crossing direction.
          for (let back = 0; back <= 2; back += 0.25) {
            const point: DirectGroundPoint = [
              side.threshold[0] - side.crossing[0] * back,
              side.threshold[1] - side.crossing[1] * back,
            ];
            expect(leafDistance(point, door, state)).toBeGreaterThan(DIRECT_BODY_RADIUS_METERS);
            expect(point[0]).toBeGreaterThanOrEqual(floor?.minX ?? Number.NaN);
            expect(point[0]).toBeLessThanOrEqual(floor?.maxX ?? Number.NaN);
            expect(point[1]).toBeGreaterThanOrEqual(floor?.minZ ?? Number.NaN);
            expect(point[1]).toBeLessThanOrEqual(floor?.maxZ ?? Number.NaN);
          }
        }
      }
    }
  });

  it('lays every closed leaf across its crossing line and swings it clear when open', () => {
    for (const portal of PORTALS) {
      for (const side of portal.sides) {
        const door = doorIn(side.spaceId, portal.propId);
        const onLine: DirectGroundPoint = [
          side.threshold[0] + side.crossing[0] * 0.6,
          side.threshold[1] + side.crossing[1] * 0.6,
        ];
        expect(leafDistance(onLine, door, 'closed')).toBeLessThan(0);
        expect(leafDistance(onLine, door, 'barred')).toBeLessThan(0);
        expect(leafDistance(onLine, door, 'open')).toBeGreaterThan(DIRECT_BODY_RADIUS_METERS);
      }
    }
    // Pins the rotation sense: the ajar yard leaf swings through the perimeter opening.
    const yardDoor = doorIn('space_glass_yard', 'prop_chambers_door');
    const ajarCentre: DirectGroundPoint = [3.4 + 0.6 * Math.cos(0.38), -6.4 - 0.6 * Math.sin(0.38)];
    expect(leafDistance(ajarCentre, yardDoor, 'ajar')).toBeLessThan(-0.05);
  });

  it('splits the yard perimeter wall around the reachable doorway', () => {
    const origin = spaceOrigin(
      STARTER_HOLD_PACK.spaces[0]?.waypoints.map((waypoint) => waypoint.position) ?? [],
    );
    const yard = STARTER_HOLD_YARD_STAGE;
    const threshold = [4, -5.8] as const;
    const localThreshold = [threshold[0] - origin[0], threshold[1] - origin[2]] as const;
    const walls = yard.wallSegments
      .filter((segment) => segment.compass === 'north')
      .map(
        (segment) =>
          [
            (segment.offsetAlongWallMeters ?? 0) - segment.widthMeters / 2,
            (segment.offsetAlongWallMeters ?? 0) + segment.widthMeters / 2,
          ] as const,
      )
      .sort((left, right) => left[0] - right[0]);
    expect(walls).toHaveLength(2);
    expect(walls[0]?.[0]).toBeCloseTo(-6, 9);
    expect(walls[0]?.[1]).toBeCloseTo(localThreshold[0] - 0.8, 9);
    expect(walls[1]?.[0]).toBeCloseTo(localThreshold[0] + 0.8, 9);
    expect(walls[1]?.[1]).toBeCloseTo(6, 9);

    const door = yard.props.find((prop) => prop.propId === 'prop_chambers_door');
    expect(door).toBeDefined();
    expect((door?.position[0] ?? Number.NaN) - origin[0]).toBeGreaterThan(walls[0]?.[1] ?? 0);
    expect((door?.position[0] ?? Number.NaN) + 1.2 - origin[0]).toBeLessThan(
      walls[1]?.[0] ?? Number.NaN,
    );
    expect((door?.position[2] ?? Number.NaN) - origin[2]).toBeCloseTo(-5, 9);
    expect(localThreshold[1]).toBeCloseTo(-4.4, 9);
  });
});
