import { describe, expect, it } from 'vitest';
import { defineStateSlice, StateSliceStore } from '../../../src/domain/index.js';
import {
  hashWorldState,
  WORLD_STATE_HASH_QUANTIZE_EPSILON,
  WORLD_STATE_HASH_SURFACE,
} from '../../../src/domain/persistence/hashWorldState.js';
import type { EntitySimulationState } from '../../../src/domain/simulation/WorldState.js';
import { makeWorldEntity, makeWorldState } from '../../support/makeWorldState.js';

function entity(id: string, position: readonly [number, number, number]): EntitySimulationState {
  return makeWorldEntity(id, { position });
}

describe('hashWorldState', () => {
  it('is stable for the same world value', () => {
    const world = makeWorldState({
      entities: { npc_alpha: makeWorldEntity('npc_alpha') },
    });
    expect(hashWorldState(world)).toBe(hashWorldState(world));
  });

  it('ignores entity map insertion order', () => {
    const alpha = entity('npc_alpha', [0, 0, 0]);
    const beta = entity('npc_beta', [1, 0, 0]);
    const first = makeWorldState({ entities: { npc_alpha: alpha, npc_beta: beta } });
    const second = makeWorldState({ entities: { npc_beta: beta, npc_alpha: alpha } });
    expect(hashWorldState(first)).toBe(hashWorldState(second));
  });

  it('ignores prop map insertion order', () => {
    const door = {
      propId: 'door_a',
      spaceId: 'space_alpha',
      waypointId: 'wp_start',
      state: { locked: false },
    };
    const chest = {
      propId: 'chest_b',
      spaceId: 'space_alpha',
      waypointId: 'wp_start',
      state: { locked: true },
    };
    const first = makeWorldState({ props: { door_a: door, chest_b: chest } });
    const second = makeWorldState({ props: { chest_b: chest, door_a: door } });
    expect(hashWorldState(first)).toBe(hashWorldState(second));
  });

  it('quantises floats within epsilon to the same digest', () => {
    const epsilon = WORLD_STATE_HASH_QUANTIZE_EPSILON;
    const base = makeWorldState({
      entities: {
        npc_alpha: entity('npc_alpha', [0, 0, 0]),
      },
    });
    const near = makeWorldState({
      entities: {
        npc_alpha: entity('npc_alpha', [epsilon * 0.25, 0, 0]),
      },
    });
    expect(hashWorldState(base)).toBe(hashWorldState(near));
  });

  it('discriminates floats beyond quantisation epsilon', () => {
    const epsilon = WORLD_STATE_HASH_QUANTIZE_EPSILON;
    const base = makeWorldState({
      entities: {
        npc_alpha: entity('npc_alpha', [0, 0, 0]),
      },
    });
    const far = makeWorldState({
      entities: {
        npc_alpha: entity('npc_alpha', [epsilon * 4, 0, 0]),
      },
    });
    expect(hashWorldState(base)).not.toBe(hashWorldState(far));
  });

  it('includes registered state slice snapshots', () => {
    const marker = defineStateSlice<number>('test.marker', 0);
    const withSlice = makeWorldState({
      stateSlices: new StateSliceStore().withSlice(marker, 42),
    });
    const withoutSlice = makeWorldState();
    expect(hashWorldState(withSlice)).not.toBe(hashWorldState(withoutSlice));
  });

  it('limits the digest surface so render interpolation cannot influence the hash', () => {
    expect(WORLD_STATE_HASH_SURFACE).toEqual(['encodedWorldSnapshot', 'stateSlices']);
    const world = makeWorldState({
      entities: { npc_alpha: makeWorldEntity('npc_alpha') },
    });
    expect(hashWorldState(world)).toMatch(/^[0-9a-f]{16}$/);
  });
});
