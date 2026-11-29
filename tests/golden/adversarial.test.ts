import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { runScenario, ScenarioScriptSchema } from '../../src/application/index.js';
import { FAST_EVAL_PACING_CONFIG } from '../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../src/infrastructure/index.js';
import { makeRegistry } from '../support/makeRegistry.js';
import { createClock } from '../unit/application/SimulationCoordinator/fixtures.js';
import {
  makeRegistryReversedCharacters,
  readGoldenJson,
  runGoldenFixture,
  type GoldenExpectation,
  type GoldenFixture,
} from './support.js';

const baselineFixture = (): GoldenFixture =>
  readGoldenJson<GoldenFixture>('fixtures/proving-slice-baseline.fixture.json');
const baselineExpectation = (): GoldenExpectation =>
  readGoldenJson<GoldenExpectation>('expectations/proving-slice-baseline.expectation.json');

const walkDispatch = {
  type: 'dispatch' as const,
  effects: [
    {
      type: 'move_entity_to_waypoint' as const,
      entityId: 'char_alpha',
      path: [{ waypointId: 'wp_a2', spaceId: 'space_alpha', position: [1.4, 0, 0] as const }],
    },
  ],
};

function runHeadless(seed: number, script: ReturnType<typeof ScenarioScriptSchema.parse>) {
  return runScenario({
    epochId: 'epoch_sim_test',
    registry: makeRegistry(),
    telemetry: new InMemorySessionTelemetry('golden_adversarial', createClock()),
    saveRepository: new InMemorySaveSlotRepository(),
    clock: createClock(),
    seed,
    pacingConfig: FAST_EVAL_PACING_CONFIG,
    checkpoints: [1],
    script,
  });
}

describe('golden adversarial variants', () => {
  it('matches baseline digests when character spawn order is reversed in the pack', () => {
    const fixture = baselineFixture();
    const expectation = baselineExpectation();
    const baseline = runGoldenFixture(fixture);
    const shuffled = runGoldenFixture(fixture, makeRegistryReversedCharacters());

    expect(shuffled.checkpointDigests[3]).toBe(baseline.checkpointDigests[3]);
    expect(shuffled.checkpointDigests[6]).toBe(baseline.checkpointDigests[6]);
    expect(shuffled.checkpointDigests[6]).toBe(expectation.checkpointDigests['6']);
  });

  it('matches baseline digests while ambient randomness globals throw', () => {
    const expectation = baselineExpectation();
    const originalRandom = Math.random;
    const originalDateNow = Date.now;
    const originalPerformanceNow = performance.now.bind(performance);

    Math.random = () => {
      throw new Error('Math.random must not run');
    };
    Date.now = () => {
      throw new Error('Date.now must not run');
    };
    performance.now = () => {
      throw new Error('performance.now must not run');
    };

    try {
      const result = runGoldenFixture(baselineFixture());
      expect(result.checkpointDigests[6]).toBe(expectation.checkpointDigests['6']);
    } finally {
      Math.random = originalRandom;
      Date.now = originalDateNow;
      performance.now = originalPerformanceNow;
    }
  });

  it('matches final digest between capped catch-up splits and an equivalent combined tick', () => {
    const combined = runHeadless(5150, {
      version: 1,
      steps: [walkDispatch, { type: 'tick', dtSeconds: 2.5 }],
    });
    const split = runHeadless(5150, {
      version: 1,
      steps: [walkDispatch, { type: 'tick', dtSeconds: 2 }, { type: 'tick', dtSeconds: 0.5 }],
    });

    expect(split.checkpointDigests[1]).toBe(combined.checkpointDigests[1]);
  });

  it('rejects NaN tick dt with RangeError', () => {
    expect(() =>
      runHeadless(1, {
        version: 1,
        steps: [{ type: 'tick', dtSeconds: Number.NaN }],
      }),
    ).toThrow(RangeError);
  });

  it('rejects positive and negative infinity tick dt at script validation', () => {
    const infinityCases = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const dtSeconds of infinityCases) {
      expect(() =>
        ScenarioScriptSchema.parse({
          version: 1,
          steps: [{ type: 'tick', dtSeconds }],
        }),
      ).toThrow(ZodError);
    }
  });
});
