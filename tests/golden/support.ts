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

/** Two-space pack with an open portal for portal truncation golden scripts. */
export function makePortalGoldenRegistry(): EpochModuleRegistry {
  return makeRegistry({
    spaces: [
      {
        id: 'space_yard',
        name: 'Yard',
        kind: 'outdoor_area',
        earshotRadiusMeters: 12,
        surfaceMaterial: 'mud',
        acousticClass: 'open_court',
        ambientMaskLoudness: 0.2,
        connectedSpaceIds: ['space_room'],
        waypoints: [
          { id: 'wp_lane', position: [0, 0, 0] },
          { id: 'wp_door', position: [4, 0, 0] },
        ],
      },
      {
        id: 'space_room',
        name: 'Room',
        kind: 'indoor_room',
        earshotRadiusMeters: 6,
        surfaceMaterial: 'stone',
        acousticClass: 'tight_interior',
        ambientMaskLoudness: 0.1,
        connectedSpaceIds: ['space_yard'],
        waypoints: [{ id: 'wp_inside', position: [8, 0, 0] }],
      },
    ],
    props: [
      {
        id: 'prop_door',
        name: 'Door',
        spaceId: 'space_yard',
        waypointId: 'wp_door',
        tier: 'interactive',
        initialState: {},
        portalState: 'open',
        portalTargetSpaceId: 'space_room',
        portalTargetWaypointId: 'wp_inside',
      },
    ],
    characters: [
      {
        id: 'char_walker',
        name: 'Walker',
        lineageId: 'lineage_walker',
        tier: 'role_routine',
        startingSpaceId: 'space_yard',
        startingWaypointId: 'wp_lane',
        walkSpeedMetersPerSec: 1.4,
        yawSpeedRadiansPerSec: 6,
        listenerThreshold: 0.2,
        drives: { duty: 0.4 },
        emergencyVice: 'duty',
        inertiaPillars: [],
      },
    ],
  });
}
