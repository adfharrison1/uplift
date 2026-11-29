import { describe, expect, it } from 'vitest';
import { SimulationCoordinator } from '../../src/application/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../src/infrastructure/index.js';
import { createClock } from '../unit/application/SimulationCoordinator/fixtures.js';
import {
  makePortalGoldenRegistry,
  readGoldenJson,
  runGoldenFixture,
  type GoldenExpectation,
  type GoldenFixture,
} from './support.js';

describe('golden portal truncation', () => {
  it('proving-slice portal move and mid-route bar digests match committed expectations', () => {
    const fixture = readGoldenJson<GoldenFixture>(
      'fixtures/proving-slice-portal-truncate.fixture.json',
    );
    const expectation = readGoldenJson<GoldenExpectation>(
      'expectations/proving-slice-portal-truncate.expectation.json',
    );

    expect(fixture.fixtureId).toBe(expectation.fixtureId);
    expect(fixture.digestSchemaVersion).toBe(expectation.digestSchemaVersion);

    const registry = makePortalGoldenRegistry();
    const result = runGoldenFixture(fixture, registry);

    const hopProbe = new SimulationCoordinator({
      epochId: fixture.epochId,
      registry,
      telemetry: new InMemorySessionTelemetry('golden_hop_probe', createClock()),
      saveRepository: new InMemorySaveSlotRepository(),
      clock: createClock(),
    });
    hopProbe.dispatchEffects([
      {
        type: 'move_entity_to_waypoint',
        entityId: 'char_walker',
        path: [
          { waypointId: 'wp_door', spaceId: 'space_yard', position: [4, 0, 0] },
          { waypointId: 'wp_inside', spaceId: 'space_room', position: [8, 0, 0] },
        ],
      },
    ]);
    const activePath = hopProbe.getWorldState().entities['char_walker']?.activePath ?? [];
    expect(activePath[0]?.hopMeters).toBeCloseTo(4, 5);
    expect(activePath[1]?.hopMeters).toBeCloseTo(4, 5);

    for (const [frameKey, expectedDigest] of Object.entries(expectation.checkpointDigests)) {
      const frameIndex = Number(frameKey);
      expect(result.checkpointDigests[frameIndex]).toBe(expectedDigest);
    }
    const lastCheckpoint = fixture.checkpoints[fixture.checkpoints.length - 1] ?? 0;
    expect(result.tickFrames).toBe(lastCheckpoint);
  });
});
