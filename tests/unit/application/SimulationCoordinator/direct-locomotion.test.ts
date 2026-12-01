import { describe, expect, it } from 'vitest';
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

  // Nothing can set a crossing lockout through the coordinator until portal crossing lands, so
  // this save covers the steer and turn; the codec suite round-trips a stored lockout.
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
