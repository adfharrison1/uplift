import { describe, expect, it } from 'vitest';
import {
  readGoldenJson,
  runGoldenFixture,
  type GoldenExpectation,
  type GoldenFixture,
} from './support.js';
import type { ScenarioScript } from '../../src/application/index.js';

interface SaveContinueFixture extends GoldenFixture {
  readonly referenceScript: ScenarioScript;
}

describe('golden save load continuation', () => {
  it('matches uninterrupted checkpoint digests after save, load, and post-reload ticks', () => {
    const fixture = readGoldenJson<SaveContinueFixture>(
      'fixtures/proving-slice-save-continue.fixture.json',
    );
    const expectation = readGoldenJson<GoldenExpectation>(
      'expectations/proving-slice-save-continue.expectation.json',
    );

    const uninterrupted = runGoldenFixture({ ...fixture, script: fixture.referenceScript });
    const withReload = runGoldenFixture(fixture);

    expect(withReload.checkpointDigests[6]).toBe(uninterrupted.checkpointDigests[6]);
    expect(withReload.checkpointDigests[6]).toBe(expectation.checkpointDigests['6']);
  });
});
