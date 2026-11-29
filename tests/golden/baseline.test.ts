import { describe, expect, it } from 'vitest';
import {
  readGoldenJson,
  runGoldenFixture,
  type GoldenExpectation,
  type GoldenFixture,
} from './support.js';

describe('golden baseline', () => {
  it('proving-slice fixed-step checkpoint digests match committed expectations', () => {
    const fixture = readGoldenJson<GoldenFixture>('fixtures/proving-slice-baseline.fixture.json');
    const expectation = readGoldenJson<GoldenExpectation>(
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
