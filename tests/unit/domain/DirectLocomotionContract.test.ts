import { describe, expect, it } from 'vitest';
import {
  decodeWorldStateSnapshot,
  encodeWorldState,
} from '../../../src/domain/persistence/WorldStateCodec.js';
import { hashWorldState } from '../../../src/domain/persistence/hashWorldState.js';
import { CharacterBlueprintSchema } from '../../../src/domain/registries/EpochBlueprints.js';
import { applyWorldEffects } from '../../../src/domain/simulation/WorldEffectReducer.js';
import {
  type EntitySimulationState,
  isValidDirectSteer,
  PORTAL_CROSSING_LOCKOUT_SECONDS,
  type WorldState,
} from '../../../src/domain/simulation/WorldState.js';
import { makeWorldEntity, makeWorldState } from '../../support/makeWorldState.js';

const CHARACTER = {
  id: 'char_alpha',
  name: 'Alpha',
  lineageId: 'lineage_alpha',
  tier: 'role_routine',
  startingSpaceId: 'space_alpha',
  startingWaypointId: 'wp_start',
  drives: { duty: 0.5 },
  emergencyVice: 'duty',
  inertiaPillars: [],
} as const;

const WAYPOINT_ENTITY_KEYS = Object.keys(makeWorldEntity('npc_alpha')).sort();

function worldWith(entity: EntitySimulationState): WorldState {
  return makeWorldState({ entities: { [entity.entityId]: entity } });
}

function roundTrip(world: WorldState): ReturnType<typeof encodeWorldState> {
  const snapshot = encodeWorldState(world);
  return decodeWorldStateSnapshot(JSON.parse(JSON.stringify(snapshot)), world);
}

function directEntity(overrides: Partial<EntitySimulationState> = {}): EntitySimulationState {
  return makeWorldEntity('npc_alpha', { locomotionMode: 'direct', ...overrides });
}

describe('locomotion mode on the character blueprint', () => {
  it('parses an absent mode without adding the field', () => {
    const parsed = CharacterBlueprintSchema.parse(CHARACTER);
    expect('locomotionMode' in parsed).toBe(false);
  });

  it('parses waypoint and direct', () => {
    expect(
      CharacterBlueprintSchema.parse({ ...CHARACTER, locomotionMode: 'direct' }),
    ).toMatchObject({ locomotionMode: 'direct' });
    expect(
      CharacterBlueprintSchema.parse({ ...CHARACTER, locomotionMode: 'waypoint' }).locomotionMode,
    ).toBe('waypoint');
  });

  it('rejects an unknown mode on its field', () => {
    const result = CharacterBlueprintSchema.safeParse({ ...CHARACTER, locomotionMode: 'flying' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['locomotionMode']);
  });
});

describe('direct steer validity', () => {
  it('accepts lengths in (0, 1] within tolerance and rejects the rest', () => {
    expect(isValidDirectSteer([1, 0])).toBe(true);
    expect(isValidDirectSteer([Math.SQRT1_2, -Math.SQRT1_2])).toBe(true);
    expect(isValidDirectSteer([0.5, 0])).toBe(true);
    expect(isValidDirectSteer([1 + 1e-7, 0])).toBe(true);
    expect(isValidDirectSteer([0, 0])).toBe(false);
    expect(isValidDirectSteer([1.01, 0])).toBe(false);
    expect(isValidDirectSteer([Number.NaN, 0])).toBe(false);
    expect(isValidDirectSteer([0, Number.POSITIVE_INFINITY])).toBe(false);
  });
});

describe('direct entity fields in the world snapshot', () => {
  it('round-trips a direct body with steer and lockout, and with a turn, with equal hashes', () => {
    const steering = worldWith(
      directEntity({ directSteer: [0.6, -0.8], portalHopCooldownSeconds: 0.25 }),
    );
    const turning = worldWith(directEntity({ directTurn: 'left' }));
    for (const world of [steering, turning]) {
      const decoded = roundTrip(world);
      expect(decoded).toEqual(encodeWorldState(world));
      const entity = decoded.entities['npc_alpha'];
      const original = world.entities['npc_alpha'];
      expect(entity?.locomotionMode).toBe('direct');
      expect(entity?.directSteer).toEqual(original?.directSteer);
      expect(entity?.directTurn).toEqual(original?.directTurn);
      expect(entity?.portalHopCooldownSeconds).toEqual(original?.portalHopCooldownSeconds);
      if (entity === undefined) throw new Error('missing decoded entity');
      // Rebuilt from the decoded entity alone, so a dropped field would change the hash.
      const rebuilt: WorldState = { ...world, entities: { npc_alpha: entity } };
      expect(hashWorldState(rebuilt)).toBe(hashWorldState(world));
    }
  });

  it('gives each direct field its own hash', () => {
    const hashes = [
      worldWith(makeWorldEntity('npc_alpha')),
      worldWith(directEntity()),
      worldWith(directEntity({ directSteer: [1, 0] })),
      worldWith(directEntity({ directSteer: [0.5, 0] })),
      worldWith(directEntity({ directTurn: 'left' })),
      worldWith(directEntity({ directTurn: 'right' })),
      worldWith(directEntity({ portalHopCooldownSeconds: 0.2 })),
    ].map((world) => hashWorldState(world));
    expect(new Set(hashes).size).toBe(hashes.length);
  });

  it('accepts the steer and lockout boundaries', () => {
    for (const overrides of [
      { directSteer: [1 + 1e-6, 0] },
      { directSteer: [-0, 1] },
      { portalHopCooldownSeconds: PORTAL_CROSSING_LOCKOUT_SECONDS },
    ] as const) {
      expect(() => encodeWorldState(worldWith(directEntity(overrides)))).not.toThrow();
    }
  });

  it('round-trips a half-length steer', () => {
    const decoded = roundTrip(worldWith(directEntity({ directSteer: [0.5, 0] })));
    expect(decoded.entities['npc_alpha']?.directSteer).toEqual([0.5, 0]);
  });

  it('adds no keys to a waypoint body, so existing snapshots and hashes are unchanged', () => {
    const world = worldWith(makeWorldEntity('npc_alpha'));
    const encoded = encodeWorldState(world).entities['npc_alpha'];
    expect(Object.keys(encoded ?? {}).sort()).toEqual(WAYPOINT_ENTITY_KEYS);
    expect(roundTrip(world)).toEqual(encodeWorldState(world));
  });

  it.each([
    ['a non-finite steer', { directSteer: [Number.NaN, 0] }],
    ['a zero steer', { directSteer: [0, 0] }],
    ['an over-unit steer', { directSteer: [1 + 2e-6, 0] }],
    ['a negative lockout', { portalHopCooldownSeconds: -0.1 }],
    ['a zero lockout, which must be omitted', { portalHopCooldownSeconds: 0 }],
    ['an over-limit lockout', { portalHopCooldownSeconds: PORTAL_CROSSING_LOCKOUT_SECONDS + 1e-9 }],
  ] as const)('rejects %s on a direct body', (_label, overrides) => {
    expect(() => encodeWorldState(worldWith(directEntity(overrides)))).toThrow();
  });

  it('names the field for an invalid steer and for a steer with a turn', () => {
    expect(() => encodeWorldState(worldWith(directEntity({ directSteer: [1.2, 0] })))).toThrow(
      /directSteer must be finite with a length in \(0, 1\]/,
    );
    expect(() =>
      encodeWorldState(worldWith(directEntity({ directSteer: [1, 0], directTurn: 'right' }))),
    ).toThrow(/directSteer and directTurn cannot both be set/);
  });

  it.each([
    ['a steer', { directSteer: [1, 0] }],
    ['a turn', { directTurn: 'left' }],
    ['a lockout', { portalHopCooldownSeconds: 0.2 }],
  ] as const)('rejects %s without the direct mode', (_label, overrides) => {
    expect(() => encodeWorldState(worldWith(makeWorldEntity('npc_alpha', overrides)))).toThrow(
      /requires locomotionMode 'direct'/,
    );
  });

  it('rejects an unknown mode in a loaded snapshot', () => {
    const snapshot = JSON.parse(JSON.stringify(encodeWorldState(worldWith(directEntity())))) as {
      entities: Record<string, Record<string, unknown>>;
    };
    const entity = snapshot.entities['npc_alpha'];
    if (entity === undefined) throw new Error('missing entity');
    // A waypoint body is stored by omitting the mode, so 'waypoint' is not a stored value.
    entity['locomotionMode'] = 'waypoint';
    expect(() =>
      decodeWorldStateSnapshot(snapshot, { epochId: 'epoch_test', worldTick: 0 }),
    ).toThrow();
  });
});

describe('set_direct_steer and the waypoint refusal', () => {
  const path = [{ waypointId: 'wp_end', spaceId: 'space_alpha', position: [3, 0, 0] }] as const;

  function steer(
    world: WorldState,
    value: readonly [number, number] | null,
    turn: 'left' | 'right' | null = null,
    entityId = 'npc_alpha',
  ): ReturnType<typeof applyWorldEffects> {
    return applyWorldEffects(world, [
      { type: 'set_direct_steer', entityId, steer: value === null ? null : [...value], turn },
    ]);
  }

  it('stores the steer, clears the path, and leaves position and yaw alone', () => {
    const world = worldWith(
      directEntity({ activePath: [...path], position: [1, 0, 2], yawRadians: 0.5 }),
    );
    const { state, rejectedEffects } = steer(world, [1, 0]);
    expect(rejectedEffects).toEqual([]);
    const entity = state.entities['npc_alpha'];
    expect(entity?.directSteer).toEqual([1, 0]);
    expect('directTurn' in (entity ?? {})).toBe(false);
    expect(entity?.activePath).toEqual([]);
    expect(entity?.position).toEqual([1, 0, 2]);
    expect(entity?.yawRadians).toBe(0.5);
    expect(world.entities['npc_alpha']?.activePath).toHaveLength(1);
  });

  it('turns a moving phase idle', () => {
    const world = worldWith(directEntity({ cognitivePhase: 'moving', activePath: [...path] }));
    expect(steer(world, [0, -1]).state.entities['npc_alpha']?.cognitivePhase).toBe('idle');
  });

  it('stores a turn, and clears both by leaving the fields out', () => {
    const turning = steer(worldWith(directEntity({ directSteer: [1, 0] })), null, 'left').state;
    expect(turning.entities['npc_alpha']?.directTurn).toBe('left');
    expect('directSteer' in (turning.entities['npc_alpha'] ?? {})).toBe(false);
    const cleared = steer(turning, null).state;
    const entity = cleared.entities['npc_alpha'];
    expect('directSteer' in (entity ?? {})).toBe(false);
    expect('directTurn' in (entity ?? {})).toBe(false);
    expect(() => encodeWorldState(cleared)).not.toThrow();
  });

  it.each([
    [
      'a waypoint body',
      'npc_alpha',
      worldWith(makeWorldEntity('npc_alpha')),
      [1, 0],
      null,
      'not_direct_body',
    ],
    ['an unknown entity', 'npc_ghost', worldWith(directEntity()), [1, 0], null, 'unknown_entity'],
    [
      'a non-finite steer',
      'npc_alpha',
      worldWith(directEntity()),
      [Number.NaN, 0],
      null,
      'invalid_steer',
    ],
    ['a zero steer', 'npc_alpha', worldWith(directEntity()), [0, 0], null, 'invalid_steer'],
    ['an over-unit steer', 'npc_alpha', worldWith(directEntity()), [1.5, 0], null, 'invalid_steer'],
    [
      'a steer with a turn',
      'npc_alpha',
      worldWith(directEntity()),
      [1, 0],
      'left',
      'invalid_steer',
    ],
  ] as const)('rejects %s', (_label, entityId, world, value, turn, reasonCode) => {
    const result = steer(world, value, turn, entityId);
    expect(result.rejectedEffects.map((rejected) => rejected.reasonCode)).toEqual([reasonCode]);
    expect(result.state).toBe(world);
  });

  it('leaves a timed phase running', () => {
    const world = worldWith(
      directEntity({ cognitivePhase: 'deliberating', phaseRemainingSeconds: 2 }),
    );
    const entity = steer(world, [1, 0]).state.entities['npc_alpha'];
    expect(entity?.cognitivePhase).toBe('deliberating');
    expect(entity?.phaseRemainingSeconds).toBe(2);
  });

  it('rejects a waypoint path for a direct body with direct_body', () => {
    const world = worldWith(directEntity());
    const result = applyWorldEffects(world, [
      { type: 'move_entity_to_waypoint', entityId: 'npc_alpha', path: [...path] },
    ]);
    expect(result.rejectedEffects.map((rejected) => rejected.reasonCode)).toEqual(['direct_body']);
    expect(result.state.entities['npc_alpha']?.activePath).toEqual([]);
  });
});
