import type { StateSliceStore } from '../core/StateSliceRegistry.js';
import type { WorldState } from '../simulation/WorldState.js';
import { RngStateSchema } from './SaveSlotRepositoryPort.js';
import { encodeWorldState, type SerializedWorldStateSnapshot } from './WorldStateCodec.js';

/**
 * Quantisation step for floats in `hashWorldState`. Positions and angles that differ
 * by less than this value digest identically. Documented in `src/domain/README.md`.
 */
export const WORLD_STATE_HASH_QUANTIZE_EPSILON = 1e-5;

/**
 * Simulation-authoritative snapshot fields included in `hashWorldState`.
 * Render interpolation, coordinator pacing accumulators, RNG envelopes, and other
 * non-persisted coordinator state are intentionally absent from `WorldState`.
 */
export const WORLD_STATE_HASH_SURFACE = ['encodedWorldSnapshot', 'stateSlices'] as const;

function quantizeFloat(value: number, epsilon: number): number {
  if (!Number.isFinite(value)) {
    return value;
  }
  return Math.round(value / epsilon) * epsilon;
}

function quantizeJson(value: unknown, epsilon: number): unknown {
  if (typeof value === 'number') {
    return quantizeFloat(value, epsilon);
  }
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => quantizeJson(entry, epsilon));
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sortedKeys = Object.keys(record).sort();
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of sortedKeys) {
      out[key] = quantizeJson(record[key], epsilon);
    }
    return out;
  }
  return value;
}

function stableStringify(value: unknown): string {
  return JSON.stringify(value);
}

function fnv1a64Hex(text: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

function sliceSnapshot(store: StateSliceStore): Readonly<Record<string, unknown>> {
  return store.toSnapshot();
}

export interface HashWorldStateOptions {
  readonly quantizeEpsilon?: number;
}

/**
 * Canonical digest of simulation-authoritative `WorldState` for golden replay checks.
 * Uses `encodeWorldState`, slice `toSnapshot()` payloads, sorted JSON keys, and quantised floats.
 */
export function worldStateHashPayload(
  world: WorldState,
  options: HashWorldStateOptions = {},
): string {
  const epsilon = options.quantizeEpsilon ?? WORLD_STATE_HASH_QUANTIZE_EPSILON;
  const encoded: SerializedWorldStateSnapshot = encodeWorldState(world);
  const payload = quantizeJson(
    {
      encodedWorldSnapshot: encoded,
      stateSlices: sliceSnapshot(world.stateSlices),
    },
    epsilon,
  );
  return stableStringify(payload);
}

export function hashWorldState(world: WorldState, options: HashWorldStateOptions = {}): string {
  return fnv1a64Hex(worldStateHashPayload(world, options));
}

/**
 * Checkpoint digest combining world hash with persisted RNG state for golden save/load trails.
 */
export function hashScenarioCheckpoint(world: WorldState, rngState: number): string {
  const rng = RngStateSchema.parse(rngState);
  const payload = { rngState: rng, worldHash: hashWorldState(world) };
  return fnv1a64Hex(stableStringify(payload));
}
