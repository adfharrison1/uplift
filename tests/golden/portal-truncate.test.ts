import { describe, expect, it } from 'vitest';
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

    const result = runGoldenFixture(fixture, makePortalGoldenRegistry());

    for (const [frameKey, expectedDigest] of Object.entries(expectation.checkpointDigests)) {
      const frameIndex = Number(frameKey);
      expect(result.checkpointDigests[frameIndex]).toBe(expectedDigest);
    }
    const lastCheckpoint = fixture.checkpoints[fixture.checkpoints.length - 1] ?? 0;
    expect(result.tickFrames).toBe(lastCheckpoint);
  });
});
