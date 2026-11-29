import { describe, expect, it } from 'vitest';
import { MAX_CATCHUP_STEPS_PER_FRAME } from '../../../src/application/index.js';
import {
  computeFrameDeltaSeconds,
  startCampaignFrameLoop,
} from '../../../src/interfaces/composition/browserMain.js';
import { doorSession } from '../application/PlaySessionFixtures.js';

describe('browserMain campaign frame loop', () => {
  it('passes a wall-clock hitch through startCampaignFrameLoop into capped tick substeps', () => {
    const { coordinator, session } = doorSession('open', 'gameplay');
    const tickCalls: number[] = [];
    const tick = coordinator.tick.bind(coordinator);
    coordinator.tick = (frameDtSeconds: number) => {
      tickCalls.push(frameDtSeconds);
      return tick(frameDtSeconds);
    };
    let previousMs = 0;
    let ticks = 0;
    const windowLike = {
      requestAnimationFrame(callback: (nowMs: number) => void): number {
        ticks += 1;
        if (ticks === 1) {
          callback(0);
        } else if (ticks === 2) {
          callback(2000);
        }
        return ticks;
      },
    };
    startCampaignFrameLoop(
      windowLike,
      (nowMs) => {
        const dtSeconds = computeFrameDeltaSeconds(previousMs, nowMs);
        previousMs = nowMs;
        session.frame(dtSeconds);
      },
      () => undefined,
    );
    expect(tickCalls).toEqual([0, 2]);
    expect(session.getLastTick()?.kinematicsSteps).toBe(MAX_CATCHUP_STEPS_PER_FRAME);
    expect(session.getLastTick()?.cognitivePulse).toBeDefined();
  });

  it('re-arms the loop and still caps substeps after a recoverable hitch tick error', () => {
    const { session } = doorSession('open', 'gameplay');
    let previousMs = 0;
    let invocations = 0;
    let scheduled = 0;
    startCampaignFrameLoop(
      {
        requestAnimationFrame(callback: (nowMs: number) => void): number {
          scheduled += 1;
          if (invocations < 3) {
            callback(invocations === 0 ? 0 : 2000);
          } else if (invocations === 3) {
            callback(4000);
          }
          return scheduled;
        },
      },
      (nowMs) => {
        const dtSeconds = computeFrameDeltaSeconds(previousMs, nowMs);
        previousMs = nowMs;
        invocations += 1;
        if (invocations === 2) {
          throw new Error('boom');
        }
        session.frame(dtSeconds);
      },
      (error) => {
        expect(error instanceof Error && error.message).toBe('boom');
      },
    );
    expect(scheduled).toBeGreaterThanOrEqual(3);
    expect(invocations).toBe(4);
    expect(session.getLastTick()?.kinematicsSteps).toBe(MAX_CATCHUP_STEPS_PER_FRAME);
    expect(session.getLastTick()?.cognitivePulse).toBeDefined();
  });
});
