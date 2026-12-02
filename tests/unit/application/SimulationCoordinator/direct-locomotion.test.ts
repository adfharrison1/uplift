import { describe, expect, it, vi } from 'vitest';
import { SimulationCoordinator } from '../../../../src/application/index.js';
import {
  type CharacterBlueprint,
  type EpochModuleRegistry,
  hashWorldState,
  type SaveSlotRepositoryPort,
} from '../../../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../../../src/infrastructure/index.js';
import { makeRegistry } from '../../../support/makeRegistry.js';
import { createClock } from './fixtures.js';

function registryWithDirect(directIds: ReadonlySet<string>): EpochModuleRegistry {
  const characters: CharacterBlueprint[] = makeRegistry()
    .getAllCharacters()
    .map((character) => {
      const { locomotionMode: _mode, ...rest } = character;
      void _mode;
      return directIds.has(character.id) ? { ...rest, locomotionMode: 'direct' } : rest;
    });
  return makeRegistry({ characters });
}

function coordinator(
  registry: EpochModuleRegistry,
  saveRepository: SaveSlotRepositoryPort = new InMemorySaveSlotRepository(),
): SimulationCoordinator {
  return new SimulationCoordinator({
    epochId: 'epoch_sim_test',
    registry,
    telemetry: new InMemorySessionTelemetry('session_direct', createClock()),
    saveRepository,
    clock: createClock(),
  });
}

describe('SimulationCoordinator with direct bodies', () => {
  function portalSubject(sameSpace = false, movingLandingBlocker = false) {
    const base = registryWithDirect(new Set(['char_alpha']));
    const registry = makeRegistry({
      characters: base
        .getAllCharacters()
        .filter(
          (body) => body.id === 'char_alpha' || (movingLandingBlocker && body.id === 'char_beta'),
        )
        .map((body) =>
          movingLandingBlocker && body.id === 'char_beta'
            ? {
                ...body,
                startingSpaceId: 'space_beta',
                startingWaypointId: 'wp_b1',
                locomotionMode: 'direct',
                walkSpeedMetersPerSec: 4,
              }
            : body,
        ),
      props: [
        {
          id: 'prop_door',
          name: 'Door',
          spaceId: 'space_alpha',
          waypointId: 'wp_a1',
          tier: 'interactive',
          initialState: {},
          portalState: 'open',
          portalTargetSpaceId: 'space_beta',
          portalTargetWaypointId: 'wp_b1',
        },
      ],
    });
    // Registration rejects same-space edges; inject a corrupt read to exercise the defensive warning.
    if (sameSpace) {
      const props = registry.getAllProps().map((prop) => ({
        ...prop,
        portalTargetSpaceId: 'space_alpha',
        portalTargetWaypointId: 'wp_a2',
      }));
      vi.spyOn(registry, 'getAllProps').mockReturnValue(props);
    }
    const telemetry = new InMemorySessionTelemetry('portals', createClock());
    const repository = new InMemorySaveSlotRepository();
    const subject = new SimulationCoordinator({
      epochId: 'epoch_sim_test',
      registry,
      telemetry,
      saveRepository: repository,
      clock: createClock(),
    });
    const spaces = new Map(
      ['space_alpha', 'space_beta'].map((id) => [
        id,
        { floor: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, blockers: [] },
      ]),
    );
    const portalSides = [
      { propId: 'prop_door', spaceId: 'space_alpha', crossing: [1, 0] as const },
      { propId: 'prop_door', spaceId: 'space_beta', crossing: [-1, 0] as const },
    ];
    subject.dispatchEffects([
      { type: 'set_direct_steer', entityId: 'char_alpha', steer: [1, 0], turn: null },
    ]);
    if (movingLandingBlocker)
      subject.dispatchEffects([
        { type: 'set_direct_steer', entityId: 'char_beta', steer: [1, 0], turn: null },
      ]);
    return { subject, telemetry, repository, registry, spaces, portalSides };
  }

  it('does not expose a stale refused landing after a later successful crossing in the same tick', () => {
    const { subject, telemetry, spaces, portalSides } = portalSubject(false, true);
    subject.setDirectGeometry({ spaces, portalSides });
    const tick = subject.tick(0.25);
    expect(tick.portalCrossings).toHaveLength(1);
    expect(tick.portalCrossingRefusals).toBeUndefined();
    expect(tick.teleportEntityIds).toEqual(['char_alpha']);
    // Historical records retain the early refusals; the final frame result supersedes them.
    expect(telemetry.query({ action: 'portal_crossing' }).length).toBeGreaterThan(1);
    expect(subject.getWorldState().entities['char_alpha']?.spaceId).toBe('space_beta');
  });

  it('crosses through stepFrame, logs names, and persists the crossing lockout with an equal hash', () => {
    const { subject, telemetry, repository, registry, spaces, portalSides } = portalSubject();
    subject.setDirectGeometry({ spaces, portalSides });
    const result = subject.stepFrame(1 / 60);
    expect(result.portalCrossings).toEqual([
      {
        entityId: 'char_alpha',
        propId: 'prop_door',
        fromSpaceId: 'space_alpha',
        toSpaceId: 'space_beta',
      },
    ]);
    expect(telemetry.query({ action: 'portal_crossing' })[0]).toMatchObject({
      actorId: 'char_alpha',
      category: 'kinematics',
      inputs: {
        propId: 'prop_door',
        fromSpaceId: 'space_alpha',
        toSpaceId: 'space_beta',
        outcome: 'crossed',
      },
    });
    subject.saveToSlot('crossed');
    const restored = coordinator(registry, repository).loadFromSlot('crossed');
    expect(restored.entities['char_alpha']?.portalHopCooldownSeconds).toBe(0.4);
    expect(hashWorldState(restored)).toBe(hashWorldState(result.state));
  });

  it('marks a direct crossing as a teleport during tick', () => {
    const { subject, spaces, portalSides } = portalSubject();
    subject.setDirectGeometry({ spaces, portalSides });
    const tick = subject.tick(1 / 60);
    expect(tick.teleportEntityIds).toEqual(['char_alpha']);
    expect(tick.portalCrossings?.[0]).toMatchObject({
      entityId: 'char_alpha',
      propId: 'prop_door',
    });
    expect(tick.toPoses['char_alpha']?.position).toEqual([5, 0, 0]);
  });

  it('warns once per missing side at setup, and that side cannot cross', () => {
    const { subject, telemetry, spaces } = portalSubject();
    subject.setDirectGeometry({ spaces, portalSides: [] });
    subject.stepFrame(1 / 60);
    subject.stepFrame(1 / 60);
    expect(telemetry.query({ action: 'direct_geometry_warning' })).toHaveLength(2);
    expect(telemetry.query({ action: 'direct_geometry_warning' })[0]).toMatchObject({
      inputs: { propId: 'prop_door', reason: 'missing_crossing_direction' },
    });
    expect(subject.getWorldState().entities['char_alpha']?.spaceId).toBe('space_alpha');
  });

  it('records each unresolved shape as a missing_shape warning', () => {
    const { subject, telemetry, spaces, portalSides } = portalSubject();
    subject.setDirectGeometry({
      spaces,
      portalSides,
      shapeWarnings: [{ stageId: 'stage_alpha', propId: 'prop_crate', kitbashId: 'lost_crate' }],
    });
    expect(telemetry.query({ action: 'direct_geometry_warning' })).toEqual([
      expect.objectContaining({
        level: 'warn',
        actorId: 'prop_crate',
        inputs: {
          stageId: 'stage_alpha',
          propId: 'prop_crate',
          kitbashId: 'lost_crate',
          reason: 'missing_shape',
        },
      }),
    ]);
  });

  it('warns once for a same-space link and skips it', () => {
    const { subject, telemetry, spaces, portalSides } = portalSubject(true);
    subject.setDirectGeometry({ spaces, portalSides });
    expect(subject.stepFrame(1 / 60).portalCrossings).toBeUndefined();
    expect(telemetry.query({ action: 'direct_geometry_warning' })).toHaveLength(1);
    expect(telemetry.query({ action: 'direct_geometry_warning' })[0]).toMatchObject({
      inputs: { reason: 'same_space_link', propId: 'prop_door' },
    });
  });

  it('logs a landing refusal without marking a teleport', () => {
    const { subject, telemetry, spaces, portalSides } = portalSubject();
    spaces.delete('space_beta');
    subject.setDirectGeometry({ spaces, portalSides });
    const tick = subject.tick(1 / 60);
    expect(tick.teleportEntityIds).toEqual([]);
    expect(tick.portalCrossingRefusals).toEqual([{ entityId: 'char_alpha', propId: 'prop_door' }]);
    expect(telemetry.query({ action: 'portal_crossing' })[0]).toMatchObject({
      inputs: { outcome: 'landing_blocked', propId: 'prop_door', entityId: 'char_alpha' },
    });
  });
  it('spawns a direct character as a direct body and the rest as waypoint bodies', () => {
    const entities = coordinator(registryWithDirect(new Set(['char_alpha']))).getWorldState()
      .entities;
    expect(entities['char_alpha']?.locomotionMode).toBe('direct');
    expect('locomotionMode' in (entities['char_beta'] ?? {})).toBe(false);
    expect('locomotionMode' in (entities['char_gamma'] ?? {})).toBe(false);
  });

  it('refuses a waypoint request for a direct body without changing the world', () => {
    const subject = coordinator(registryWithDirect(new Set(['char_alpha'])));
    const before = subject.getWorldState();
    expect(subject.requestWaypointMove('char_alpha', 'wp_a2')).toBe('direct_body');
    expect(subject.getWorldState()).toBe(before);

    subject.setPaused(true);
    const paused = subject.getWorldState();
    expect(subject.requestWaypointMove('char_alpha', 'wp_a2')).toBe('paused');
    expect(subject.getWorldState()).toBe(paused);
  });

  it('still plans for a waypoint body', () => {
    const subject = coordinator(registryWithDirect(new Set(['char_alpha'])));
    expect(subject.requestWaypointMove('char_beta', 'wp_a1')).toBe('path');
  });

  it('stores a steer through the effect, and a save keeps it with an equal hash', () => {
    const repository = new InMemorySaveSlotRepository();
    const registry = registryWithDirect(new Set(['char_alpha', 'char_beta']));
    const writer = coordinator(registry, repository);
    const result = writer.dispatchEffects([
      { type: 'set_direct_steer', entityId: 'char_alpha', steer: [0.6, -0.8], turn: null },
      { type: 'set_direct_steer', entityId: 'char_beta', steer: null, turn: 'right' },
    ]);
    expect(result.rejectedEffects).toEqual([]);
    writer.saveToSlot('direct');

    const restored = coordinator(registry, repository).loadFromSlot('direct');
    expect(restored.entities['char_alpha']?.directSteer).toEqual([0.6, -0.8]);
    expect(restored.entities['char_beta']?.directTurn).toBe('right');
    expect(hashWorldState(restored)).toBe(hashWorldState(writer.getWorldState()));
  });

  it('takes each body mode from the registry when a save loads', () => {
    const repository = new InMemorySaveSlotRepository();
    const writer = coordinator(registryWithDirect(new Set(['char_alpha'])), repository);
    writer.dispatchEffects([
      { type: 'set_direct_steer', entityId: 'char_alpha', steer: [1, 0], turn: null },
    ]);
    expect(writer.requestWaypointMove('char_beta', 'wp_a1')).toBe('path');
    writer.saveToSlot('modes');

    const reader = coordinator(registryWithDirect(new Set(['char_beta'])), repository);
    const restored = reader.loadFromSlot('modes');
    const alpha = restored.entities['char_alpha'];
    const beta = restored.entities['char_beta'];
    for (const field of [
      'locomotionMode',
      'directSteer',
      'directTurn',
      'portalHopCooldownSeconds',
    ]) {
      expect(field in (alpha ?? {})).toBe(false);
    }
    expect(beta?.locomotionMode).toBe('direct');
    expect(beta?.activePath).toEqual([]);
    // Beta was walking a path when saved, so it loads idle instead of keeping a stale `moving`.
    expect(writer.getWorldState().entities['char_beta']?.cognitivePhase).toBe('moving');
    expect(beta?.cognitivePhase).toBe('idle');
    expect(reader.requestWaypointMove('char_beta', 'wp_a2')).toBe('direct_body');
    expect(reader.requestWaypointMove('char_alpha', 'wp_a2')).not.toBe('direct_body');
  });
});
