import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runScenario, type ScenarioScript } from '../../src/application/index.js';
import {
  DEFAULT_GAMEPLAY_PACING_CONFIG,
  FAST_EVAL_PACING_CONFIG,
  type SimulationPacingConfig,
} from '../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../src/infrastructure/index.js';
import { makeRegistry } from '../support/makeRegistry.js';
import { createClock } from '../unit/application/SimulationCoordinator/fixtures.js';

const goldenRoot = dirname(fileURLToPath(import.meta.url));

interface GoldenFixture {
  readonly fixtureId: string;
  readonly digestSchemaVersion: number;
  readonly epochId: string;
  readonly seed: number;
  readonly pacingProfile: 'fast_eval' | 'gameplay';
  readonly checkpoints: readonly number[];
  readonly script: ScenarioScript;
}

interface GoldenExpectation {
  readonly fixtureId: string;
  readonly digestSchemaVersion: number;
  readonly checkpointDigests: Readonly<Record<string, string>>;
}

function readJson<T>(relativePath: string): T {
  const raw = readFileSync(join(goldenRoot, relativePath), 'utf8');
  return JSON.parse(raw) as T;
}

function pacingForProfile(profile: GoldenFixture['pacingProfile']): SimulationPacingConfig {
  return profile === 'fast_eval' ? FAST_EVAL_PACING_CONFIG : DEFAULT_GAMEPLAY_PACING_CONFIG;
}

function runGoldenFixture(fixture: GoldenFixture) {
  return runScenario({
    epochId: fixture.epochId,
    registry: makeRegistry(),
    telemetry: new InMemorySessionTelemetry(`golden_${fixture.fixtureId}`, createClock()),
    saveRepository: new InMemorySaveSlotRepository(),
    clock: createClock(),
    seed: fixture.seed,
    pacingConfig: pacingForProfile(fixture.pacingProfile),
    checkpoints: fixture.checkpoints,
    script: fixture.script,
  });
}

describe('golden baseline', () => {
  it('proving-slice fixed-step checkpoint digests match committed expectations', () => {
    const fixture = readJson<GoldenFixture>('fixtures/proving-slice-baseline.fixture.json');
    const expectation = readJson<GoldenExpectation>(
      'expectations/proving-slice-baseline.expectation.json',
    );

    expect(fixture.fixtureId).toBe(expectation.fixtureId);
    expect(fixture.digestSchemaVersion).toBe(expectation.digestSchemaVersion);

    const result = runGoldenFixture(fixture);

    for (const [frameKey, expectedDigest] of Object.entries(expectation.checkpointDigests)) {
      const frameIndex = Number(frameKey);
      expect(result.checkpointDigests[frameIndex]).toBe(expectedDigest);
    }
    expect(result.tickFrames).toBe(fixture.checkpoints[fixture.checkpoints.length - 1] ?? 0);
  });
});
