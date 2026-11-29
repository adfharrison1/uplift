import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runScenario, type ScenarioScript } from '../../src/application/index.js';
import {
  DEFAULT_GAMEPLAY_PACING_CONFIG,
  FAST_EVAL_PACING_CONFIG,
  type EpochModuleRegistry,
  type SimulationPacingConfig,
} from '../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../src/infrastructure/index.js';
import { makeRegistry } from '../support/makeRegistry.js';
import { createClock } from '../unit/application/SimulationCoordinator/fixtures.js';

const goldenRoot = dirname(fileURLToPath(import.meta.url));

export interface GoldenFixture {
  readonly fixtureId: string;
  readonly digestSchemaVersion: number;
  readonly epochId: string;
  readonly seed: number;
  readonly pacingProfile: 'fast_eval' | 'gameplay';
  readonly checkpoints: readonly number[];
  readonly script: ScenarioScript;
}

export interface GoldenExpectation {
  readonly fixtureId: string;
  readonly digestSchemaVersion: number;
  readonly checkpointDigests: Readonly<Record<string, string>>;
}

export function readGoldenJson<T>(relativePath: string): T {
  const raw = readFileSync(join(goldenRoot, relativePath), 'utf8');
  return JSON.parse(raw) as T;
}

function pacingForProfile(profile: GoldenFixture['pacingProfile']): SimulationPacingConfig {
  return profile === 'fast_eval' ? FAST_EVAL_PACING_CONFIG : DEFAULT_GAMEPLAY_PACING_CONFIG;
}

export function runGoldenFixture(
  fixture: GoldenFixture,
  registry: EpochModuleRegistry = makeRegistry(),
) {
  return runScenario({
    epochId: fixture.epochId,
    registry,
    telemetry: new InMemorySessionTelemetry(`golden_${fixture.fixtureId}`, createClock()),
    saveRepository: new InMemorySaveSlotRepository(),
    clock: createClock(),
    seed: fixture.seed,
    pacingConfig: pacingForProfile(fixture.pacingProfile),
    checkpoints: fixture.checkpoints,
    script: fixture.script,
  });
}

export function makeRegistryReversedCharacters(): EpochModuleRegistry {
  const forward = makeRegistry();
  return makeRegistry({ characters: [...forward.getAllCharacters()].reverse() });
}
