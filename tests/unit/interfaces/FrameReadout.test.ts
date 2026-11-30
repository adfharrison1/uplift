import { describe, expect, it } from 'vitest';
import {
  countPrograms,
  createFrameReadout,
  FRAME_READOUT_PUBLISH_INTERVAL_MS,
  FRAME_READOUT_WINDOW_MS,
  formatFrameReadout,
  type ProgramCounts,
} from '../../../src/interfaces/composition/frameReadout.js';

const ONE_PROGRAM: ProgramCounts = { live: 1, created: 1 };
const programs = (counts: ProgramCounts) => (): ProgramCounts => counts;

describe('dev frame readout', () => {
  it('drops intervals older than the window and keeps the peak', () => {
    const readout = createFrameReadout();
    readout.record(0, 40);
    let now = 0;
    while (now <= FRAME_READOUT_WINDOW_MS) {
      now += 16;
      readout.record(now, 16);
    }
    expect(readout.windowMaxMs()).toBe(16);
    expect(readout.peakMs()).toBe(40);
  });

  it('clears the peak on reset', () => {
    const readout = createFrameReadout();
    readout.record(0, 40);
    readout.resetPeak();
    readout.record(16, 16);
    expect(readout.peakMs()).toBe(16);
    expect(readout.windowMaxMs()).toBe(40);
  });

  it('publishes text with intervals, program counts and the room change, at most four times a second', () => {
    const readout = createFrameReadout();
    const published: string[] = [];
    for (let now = 16; now <= 1000; now += 16) {
      readout.record(now, 16);
      const text = readout.publish(now, programs({ live: 1, created: 3 }));
      if (text !== null) {
        published.push(text);
      }
    }
    expect(published.length).toBeGreaterThan(0);
    expect(published.length).toBeLessThanOrEqual(4);
    expect(published[0]).toBe(
      'frame max 16.0 ms (5 s) · peak 16.0 ms\nprograms live 1 · created 3\nlast room change: none',
    );
  });

  it('throttles changed text, skips unchanged text and reads programs only when allowed', () => {
    const readout = createFrameReadout();
    let reads = 0;
    const counting = (counts: ProgramCounts) => (): ProgramCounts => {
      reads += 1;
      return counts;
    };
    readout.record(0, 16);
    expect(readout.publish(0, counting(ONE_PROGRAM))).toBe(
      formatFrameReadout(16, 16, ONE_PROGRAM, null),
    );
    readout.record(100, 50);
    expect(readout.publish(100, counting(ONE_PROGRAM))).toBeNull();
    expect(reads).toBe(1);
    expect(readout.publish(FRAME_READOUT_PUBLISH_INTERVAL_MS, counting(ONE_PROGRAM))).toBe(
      formatFrameReadout(50, 50, ONE_PROGRAM, null),
    );
    expect(
      readout.publish(FRAME_READOUT_PUBLISH_INTERVAL_MS * 3, counting(ONE_PROGRAM)),
    ).toBeNull();
    const two = { live: 1, created: 2 };
    expect(readout.publish(FRAME_READOUT_PUBLISH_INTERVAL_MS * 3 + 100, counting(two))).toBeNull();
    expect(readout.publish(FRAME_READOUT_PUBLISH_INTERVAL_MS * 4, counting(two))).toBe(
      formatFrameReadout(50, 50, two, null),
    );
    expect(reads).toBe(4);
  });

  it('ignores non-finite and negative intervals', () => {
    const readout = createFrameReadout();
    readout.record(0, 20);
    for (const interval of [Number.NaN, Number.POSITIVE_INFINITY, -5]) {
      readout.record(10, interval);
    }
    readout.record(Number.NaN, 90);
    expect(readout.windowMaxMs()).toBe(20);
    expect(readout.peakMs()).toBe(20);
  });

  it('skips the interval after the page was hidden', () => {
    const readout = createFrameReadout();
    readout.record(0, 16);
    readout.skipNext();
    readout.record(16_616, 16_616);
    readout.record(16_632, 16);
    expect(readout.peakMs()).toBe(16);
    expect(readout.windowMaxMs()).toBe(16);
  });

  it('times a room change from its frame work and the next recorded interval', () => {
    const readout = createFrameReadout();
    readout.recordRoomChange(12.25);
    expect(readout.lastRoomChange()).toEqual({ workMs: 12.25, nextIntervalMs: null });
    expect(formatFrameReadout(0, 0, ONE_PROGRAM, readout.lastRoomChange())).toContain(
      'last room change: work 12.3 ms · next frame …',
    );
    readout.record(5030, 30);
    readout.record(5046, 16);
    expect(readout.lastRoomChange()).toEqual({ workMs: 12.25, nextIntervalMs: 30 });
    readout.resetPeak();
    expect(readout.lastRoomChange()).toEqual({ workMs: 12.25, nextIntervalMs: 30 });
    readout.recordRoomChange(Number.NaN);
    expect(readout.lastRoomChange()).toEqual({ workMs: 12.25, nextIntervalMs: 30 });
  });

  it('marks the room change next frame unknown when that interval is skipped', () => {
    const readout = createFrameReadout();
    readout.recordRoomChange(8);
    readout.skipNext();
    readout.record(4000, 4000);
    readout.record(4016, 16);
    expect(readout.lastRoomChange()?.nextIntervalMs).toBeNaN();
    expect(formatFrameReadout(16, 16, ONE_PROGRAM, readout.lastRoomChange())).toContain(
      'last room change: work 8.0 ms · next frame n/a',
    );
    readout.recordRoomChange(9);
    readout.record(4032, 16);
    expect(readout.lastRoomChange()).toEqual({ workMs: 9, nextIntervalMs: 16 });
  });

  it('counts created programs from the highest id seen, including released ones', () => {
    expect(countPrograms(null, 0)).toEqual({ live: 0, created: 0 });
    const boot = countPrograms([{ id: 0 }], 0);
    expect(boot).toEqual({ live: 1, created: 1 });
    const recompiled = countPrograms([{ id: 1 }], boot.created);
    expect(recompiled).toEqual({ live: 1, created: 2 });
    expect(countPrograms([], recompiled.created)).toEqual({ live: 0, created: 2 });
    const readout = createFrameReadout();
    readout.record(0, 16);
    expect(readout.publish(0, () => recompiled)).toContain('programs live 1 · created 2');
  });
});
