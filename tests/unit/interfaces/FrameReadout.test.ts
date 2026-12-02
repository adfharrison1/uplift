import { describe, expect, it } from 'vitest';
import {
  countPrograms,
  createFrameReadout,
  FRAME_READOUT_PUBLISH_INTERVAL_MS,
  FRAME_READOUT_WINDOW_MS,
  formatFrameReadout,
  type FrameWindowStats,
  type ProgramCounts,
} from '../../../src/interfaces/composition/frameReadout.js';

const ONE_PROGRAM: ProgramCounts = { live: 1, created: 1 };
/** A window whose samples all equal `ms`. */
const flat = (ms: number): FrameWindowStats => ({
  samples: 1,
  medianMs: ms,
  p95Ms: ms,
  maxMs: ms,
});
const EMPTY: FrameWindowStats = { samples: 0, medianMs: null, p95Ms: null, maxMs: null };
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
      'frame p50 16.0 · p95 16.0 · max 16.0 ms (5 s) · peak 16.0 ms\nprograms live 1 · created 3\nlast room change: none',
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
      formatFrameReadout(flat(16), 16, ONE_PROGRAM, null),
    );
    readout.record(100, 50);
    expect(readout.publish(100, counting(ONE_PROGRAM))).toBeNull();
    expect(reads).toBe(1);
    // The window holds 16 and 50: the lower-middle median is 16.
    const sixteenThenFifty: FrameWindowStats = { samples: 2, medianMs: 16, p95Ms: 50, maxMs: 50 };
    expect(readout.publish(FRAME_READOUT_PUBLISH_INTERVAL_MS, counting(ONE_PROGRAM))).toBe(
      formatFrameReadout(sixteenThenFifty, 50, ONE_PROGRAM, null),
    );
    expect(
      readout.publish(FRAME_READOUT_PUBLISH_INTERVAL_MS * 3, counting(ONE_PROGRAM)),
    ).toBeNull();
    const two = { live: 1, created: 2 };
    expect(readout.publish(FRAME_READOUT_PUBLISH_INTERVAL_MS * 3 + 100, counting(two))).toBeNull();
    expect(readout.publish(FRAME_READOUT_PUBLISH_INTERVAL_MS * 4, counting(two))).toBe(
      formatFrameReadout(sixteenThenFifty, 50, two, null),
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
    expect(formatFrameReadout(EMPTY, 0, ONE_PROGRAM, readout.lastRoomChange())).toContain(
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
    expect(formatFrameReadout(flat(16), 16, ONE_PROGRAM, readout.lastRoomChange())).toContain(
      'last room change: work 8.0 ms · next frame n/a',
    );
    readout.recordRoomChange(9);
    readout.record(4032, 16);
    expect(readout.lastRoomChange()).toEqual({ workMs: 9, nextIntervalMs: 16 });
  });

  it('reports the lower-middle median, nearest-rank p95 and max of a five-interval window', () => {
    const readout = createFrameReadout();
    [30, 10, 50, 20, 40].forEach((interval, index) => {
      readout.record(index * 16, interval);
    });
    expect(readout.windowStats()).toEqual({ samples: 5, medianMs: 30, p95Ms: 50, maxMs: 50 });
    expect(readout.windowMaxMs()).toBe(50);
  });

  it('uses only the live samples of an even window after a larger earlier one', () => {
    const readout = createFrameReadout();
    for (let index = 0; index < 20; index += 1) {
      readout.record(index * 16, 100 + index);
    }
    expect(readout.windowStats().samples).toBe(20);
    // A later sample evicts everything older than the window, leaving four live samples.
    const start = FRAME_READOUT_WINDOW_MS + 1000;
    [16, 8, 12, 4].forEach((interval, index) => {
      readout.record(start + index * 16, interval);
    });
    expect(readout.windowStats()).toEqual({ samples: 4, medianMs: 8, p95Ms: 16, maxMs: 16 });
  });

  it('matches the spec windows, including duplicate values', () => {
    const odd = createFrameReadout();
    [16, 16, 17, 17, 50].forEach((interval, index) => {
      odd.record(index * 16, interval);
    });
    expect(odd.windowStats()).toEqual({ samples: 5, medianMs: 17, p95Ms: 50, maxMs: 50 });
    const even = createFrameReadout();
    [16, 17, 18, 40].forEach((interval, index) => {
      even.record(index * 16, interval);
    });
    expect(even.windowStats()).toEqual({ samples: 4, medianMs: 17, p95Ms: 40, maxMs: 40 });
  });

  it('pins nearest-rank p95 and the lower median where near-miss formulas differ', () => {
    // n = 20: nearest rank gives the 19th value; floor(0.95 n) or ceil(0.95 (n - 1)) give the 20th.
    const twenty = createFrameReadout();
    [7, 19, 3, 12, 20, 1, 15, 9, 18, 5, 11, 2, 16, 8, 14, 4, 17, 10, 13, 6].forEach(
      (interval, index) => {
        twenty.record(index * 16, interval);
      },
    );
    expect(twenty.windowStats()).toEqual({ samples: 20, medianMs: 10, p95Ms: 19, maxMs: 20 });
    const two = createFrameReadout();
    two.record(0, 30);
    two.record(16, 10);
    expect(two.windowStats()).toEqual({ samples: 2, medianMs: 10, p95Ms: 30, maxMs: 30 });
    const one = createFrameReadout();
    one.record(0, 12);
    expect(one.windowStats()).toEqual({ samples: 1, medianMs: 12, p95Ms: 12, maxMs: 12 });
  });

  it('gives null statistics for an empty window and shows them as n/a', () => {
    const readout = createFrameReadout();
    expect(readout.windowStats()).toEqual(EMPTY);
    expect(formatFrameReadout(readout.windowStats(), 0, ONE_PROGRAM, null)).toContain(
      'frame p50 n/a · p95 n/a · max n/a ms (5 s)',
    );
  });

  it('excludes a skipped interval from the distribution', () => {
    const readout = createFrameReadout();
    readout.record(0, 16);
    readout.skipNext();
    readout.record(100, 900);
    readout.record(116, 20);
    expect(readout.windowStats()).toEqual({ samples: 2, medianMs: 16, p95Ms: 20, maxMs: 20 });
  });

  it('reads a wrapped ring in full without reordering it', () => {
    const readout = createFrameReadout();
    // 2100 records 1 ms apart stay inside the window, so the 2048-entry ring wraps.
    for (let index = 0; index < 2100; index += 1) {
      readout.record(index, index % 100);
    }
    const stats = readout.windowStats();
    expect(stats.samples).toBe(2048);
    expect(stats.maxMs).toBe(99);
    // The live samples are indexes 52..2099; computed independently: lower median 51, p95 95.
    expect(stats.medianMs).toBe(51);
    expect(stats.p95Ms).toBe(95);
    readout.record(2100, 5);
    expect(readout.windowStats().samples).toBe(2048);
    expect(readout.windowMaxMs()).toBe(99);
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
