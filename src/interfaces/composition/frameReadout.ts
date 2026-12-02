/**
 * Dev frame readout (`src/interfaces/composition/frameReadout.ts`).
 *
 * Tracks animation-frame intervals for the dev HUD: the median, 95th percentile
 * and longest interval in a rolling window, a peak since the last reset, the
 * renderer's live and created program counts, and the cost of the last room
 * change (that frame's work and the next interval). Pure and headless-testable;
 * the page owns the DOM element, the clock and the renderer.
 */

export const FRAME_READOUT_WINDOW_MS = 5000;
export const FRAME_READOUT_PUBLISH_INTERVAL_MS = 250;
/** Ring capacity; covers the window at refresh rates up to about 400 Hz. */
const FRAME_READOUT_CAPACITY = 2048;

export interface ProgramCounts {
  readonly live: number;
  readonly created: number;
}

export interface RoomChangeTiming {
  readonly workMs: number;
  /**
   * `null` until the frame after the change has been recorded; `NaN` when that
   * interval was skipped (e.g. the page was hidden), so its cost is unknown.
   */
  readonly nextIntervalMs: number | null;
}

/**
 * Interval distribution of the current window. The median is the lower middle sample,
 * element `floor((n - 1) / 2)`; the 95th percentile is element `ceil(0.95 n) - 1`.
 * Intervals expose missed frames only, not GPU cost.
 */
export interface FrameWindowStats {
  readonly samples: number;
  readonly medianMs: number | null;
  readonly p95Ms: number | null;
  readonly maxMs: number | null;
}

export interface FrameReadout {
  /** Records one frame interval ending at `nowMs`. Non-finite or negative values are ignored. */
  record(nowMs: number, intervalMs: number): void;
  /** Ignores the next recorded interval, e.g. the gap after the page was hidden. */
  skipNext(): void;
  /** Records the work time of a frame that swapped stages; the next interval completes it. */
  recordRoomChange(workMs: number): void;
  windowMaxMs(): number;
  /** Sorts a copy of the window into a reused buffer; the ring itself is not reordered. */
  windowStats(): FrameWindowStats;
  peakMs(): number;
  lastRoomChange(): RoomChangeTiming | null;
  resetPeak(): void;
  /**
   * Returns new text when the throttle allows and the text changed, otherwise `null`.
   * `readPrograms` runs only when the throttle allows.
   */
  publish(nowMs: number, readPrograms: () => ProgramCounts): string | null;
}

export function createFrameReadout(): FrameReadout {
  const times = new Float64Array(FRAME_READOUT_CAPACITY);
  const intervals = new Float64Array(FRAME_READOUT_CAPACITY);
  const sorted = new Float64Array(FRAME_READOUT_CAPACITY);
  let head = 0;
  let count = 0;
  let latestMs = Number.NEGATIVE_INFINITY;
  let peak = 0;
  let skipping = false;
  let roomChange: RoomChangeTiming | null = null;
  let lastPublishMs = Number.NEGATIVE_INFINITY;
  let lastText = '';

  const evictBefore = (nowMs: number): void => {
    const cutoff = nowMs - FRAME_READOUT_WINDOW_MS;
    while (count > 0 && (times[head] ?? 0) <= cutoff) {
      head = (head + 1) % FRAME_READOUT_CAPACITY;
      count -= 1;
    }
  };

  const windowMax = (): number => {
    let max = 0;
    for (let offset = 0; offset < count; offset += 1) {
      const value = intervals[(head + offset) % FRAME_READOUT_CAPACITY] ?? 0;
      if (value > max) {
        max = value;
      }
    }
    return max;
  };

  const windowStats = (): FrameWindowStats => {
    if (count === 0) {
      return { samples: 0, medianMs: null, p95Ms: null, maxMs: null };
    }
    for (let offset = 0; offset < count; offset += 1) {
      sorted[offset] = intervals[(head + offset) % FRAME_READOUT_CAPACITY] ?? 0;
    }
    const ordered = sorted.subarray(0, count);
    ordered.sort();
    return {
      samples: count,
      medianMs: ordered[Math.floor((count - 1) / 2)] ?? null,
      p95Ms: ordered[Math.ceil(0.95 * count) - 1] ?? null,
      maxMs: ordered[count - 1] ?? null,
    };
  };

  return {
    record(nowMs: number, intervalMs: number): void {
      if (!Number.isFinite(nowMs) || !Number.isFinite(intervalMs) || intervalMs < 0) {
        return;
      }
      if (skipping) {
        skipping = false;
        if (roomChange !== null && roomChange.nextIntervalMs === null) {
          roomChange = { workMs: roomChange.workMs, nextIntervalMs: Number.NaN };
        }
        return;
      }
      if (count === FRAME_READOUT_CAPACITY) {
        head = (head + 1) % FRAME_READOUT_CAPACITY;
        count -= 1;
      }
      const tail = (head + count) % FRAME_READOUT_CAPACITY;
      times[tail] = nowMs;
      intervals[tail] = intervalMs;
      count += 1;
      latestMs = Math.max(latestMs, nowMs);
      evictBefore(latestMs);
      if (intervalMs > peak) {
        peak = intervalMs;
      }
      if (roomChange !== null && roomChange.nextIntervalMs === null) {
        roomChange = { workMs: roomChange.workMs, nextIntervalMs: intervalMs };
      }
    },
    skipNext(): void {
      skipping = true;
    },
    recordRoomChange(workMs: number): void {
      if (Number.isFinite(workMs) && workMs >= 0) {
        roomChange = { workMs, nextIntervalMs: null };
      }
    },
    windowMaxMs: windowMax,
    windowStats,
    peakMs: () => peak,
    lastRoomChange: () => roomChange,
    resetPeak(): void {
      peak = 0;
    },
    publish(nowMs: number, readPrograms: () => ProgramCounts): string | null {
      if (nowMs - lastPublishMs < FRAME_READOUT_PUBLISH_INTERVAL_MS) {
        return null;
      }
      // Advance on every pass so the window scan also runs at most once per interval.
      lastPublishMs = nowMs;
      const text = formatFrameReadout(windowStats(), peak, readPrograms(), roomChange);
      if (text === lastText) {
        return null;
      }
      lastText = text;
      return text;
    },
  };
}

/**
 * Live programs are the renderer's current list. Three.js gives each program an
 * increasing id, so the highest id seen plus one counts every program created,
 * including ones released and recompiled between readings.
 */
export function countPrograms(
  programs: ReadonlyArray<{ readonly id: number }> | null | undefined,
  previousCreated: number,
): ProgramCounts {
  let created = previousCreated;
  for (const program of programs ?? []) {
    if (program.id + 1 > created) {
      created = program.id + 1;
    }
  }
  return { live: programs?.length ?? 0, created };
}

const formatMs = (value: number | null): string => (value === null ? 'n/a' : value.toFixed(1));

export function formatFrameReadout(
  stats: FrameWindowStats,
  peakMs: number,
  programs: ProgramCounts,
  roomChange: RoomChangeTiming | null,
): string {
  const frames = `frame p50 ${formatMs(stats.medianMs)} · p95 ${formatMs(stats.p95Ms)} · max ${formatMs(
    stats.maxMs,
  )} ms (5 s) · peak ${peakMs.toFixed(1)} ms`;
  const counts = `programs live ${programs.live} · created ${programs.created}`;
  const change =
    roomChange === null
      ? 'last room change: none'
      : `last room change: work ${roomChange.workMs.toFixed(1)} ms · next frame ${
          roomChange.nextIntervalMs === null
            ? '…'
            : Number.isNaN(roomChange.nextIntervalMs)
              ? 'n/a'
              : `${roomChange.nextIntervalMs.toFixed(1)} ms`
        }`;
  return `${frames}\n${counts}\n${change}`;
}
