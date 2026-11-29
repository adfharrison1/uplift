import { describe, expect, it } from 'vitest';
import { FIXED_SIMULATION_STEP_SECONDS, runScenario } from '../../../src/application/index.js';
import { FAST_EVAL_PACING_CONFIG } from '../../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../../src/infrastructure/index.js';
import { makeRegistry } from '../../support/makeRegistry.js';
import { createClock } from './SimulationCoordinator/fixtures.js';

function harness(seed: number) {
  return {
    epochId: 'epoch_sim_test',
    registry: makeRegistry(),
    telemetry: new InMemorySessionTelemetry('run_scenario', createClock()),
    saveRepository: new InMemorySaveSlotRepository(),
    clock: createClock(),
    seed,
    pacingConfig: FAST_EVAL_PACING_CONFIG,
  };
}

describe('runScenario', () => {
  it('records checkpoint digests after scripted ticks', () => {
    const result = runScenario({
      ...harness(424242),
      checkpoints: [1, 2],
      script: {
        version: 1,
        steps: [
          { type: 'tick', dtSeconds: FIXED_SIMULATION_STEP_SECONDS },
          { type: 'tick', dtSeconds: FIXED_SIMULATION_STEP_SECONDS },
        ],
      },
    });

    expect(result.tickFrames).toBe(2);
    expect(Object.keys(result.checkpointDigests).toSorted()).toEqual(['1', '2']);
    expect(result.checkpointDigests[1]).toMatch(/^[0-9a-f]{16}$/);
    expect(result.checkpointDigests[1]).not.toBe(result.checkpointDigests[2]);
  });

  it('reproduces checkpoint digests for the same seed and script', () => {
    const script = {
      version: 1 as const,
      steps: [{ type: 'tick' as const, dtSeconds: FIXED_SIMULATION_STEP_SECONDS }],
    };
    const config = { ...harness(777), checkpoints: [1] as const, script };
    const first = runScenario(config);
    const second = runScenario(config);
    expect(second.checkpointDigests[1]).toBe(first.checkpointDigests[1]);
  });

  it('rejects non-finite tick dt', () => {
    expect(() =>
      runScenario({
        ...harness(1),
        script: {
          version: 1,
          steps: [{ type: 'tick', dtSeconds: Number.NaN }],
        },
      }),
    ).toThrow(RangeError);
  });

  it('runs dispatch, pause, save, and load steps', () => {
    const result = runScenario({
      ...harness(99),
      checkpoints: [1],
      script: {
        version: 1,
        steps: [
          { type: 'pause', paused: true },
          { type: 'tick', dtSeconds: FIXED_SIMULATION_STEP_SECONDS },
          { type: 'dispatch', effects: [{ type: 'set_paused', paused: false }] },
          { type: 'save', slotId: 'slot_a' },
          { type: 'load', slotId: 'slot_a' },
        ],
      },
    });

    expect(result.tickFrames).toBe(1);
    expect(result.checkpointDigests[1]).toMatch(/^[0-9a-f]{16}$/);
  });
});
