/**
 * Stage residency and the campaign frame step (`src/interfaces/composition/stageResidency.ts`).
 *
 * A room change releases the old graph, builds the new one, warms it asynchronously and only
 * then sweeps resources no graph holds. Drawing waits for the warm-up for at most `maxHoldMs`;
 * the session keeps ticking and frames keep applying meanwhile. Headless: the page supplies the
 * build, warm, release and sweep ports, and tests drive it with fakes.
 */
import type {
  PlayFrameInput,
  PlayFrameResult,
  RenderFrame,
  StageSceneBlueprint,
} from '../../application/index.js';

export const STAGE_WARM_HOLD_MS = 400;

export type StageStatusCode = 'stage_build_failed' | 'stage_warmup_failed' | 'stage_warmup_timeout';

export type StageResidencyState = 'empty' | 'holding' | 'ready' | 'failed';

/**
 * Ports. `build` and `warm` may fail and are contained here; `release`, `sweep` and `report` must
 * not throw (a throw escapes to the page's recoverable frame-error path).
 */
export interface StageResidencyOptions<G> {
  readonly build: (stage: StageSceneBlueprint) => G;
  readonly release: (graph: G) => void;
  /** Starts the warm-up; a synchronous throw or a rejection is a warm-up failure. */
  readonly warm: (graph: G) => unknown;
  /** Disposes resources no graph holds. */
  readonly sweep: () => void;
  /** Shows a status code; `null` clears it when a new swap starts. */
  readonly report: (code: StageStatusCode | null) => void;
  readonly maxHoldMs?: number | undefined;
}

export interface StageResidency<G> {
  /**
   * Releases the current graph and builds `stage`, then holds drawing while it warms. `null`
   * only releases. Swapping again to a stage whose build failed does nothing.
   */
  swap(stage: StageSceneBlueprint | null): void;
  /**
   * Accumulates hold time; at the hold limit the stage draws without its warm-up. The first call
   * after a swap is ignored, since its interval was measured before the swap began.
   */
  advance(dtMs: number): void;
  canDraw(): boolean;
  current(): G | null;
  state(): StageResidencyState;
  /** The stage last swapped to, resident or failed; `null` when empty. */
  stageId(): string | null;
  /**
   * Counts every effective `swap`, including `swap(null)` (even when already empty), the first
   * swap from empty and a swap back to an earlier stage. Only the no-op swap to an already failed
   * stage, a warm-up timeout and a settlement leave it unchanged. Agent paging cursors use it to
   * detect a replaced stage, so a spurious increment only restarts paging.
   */
  generation(): number;
}

export function createStageResidency<G>(options: StageResidencyOptions<G>): StageResidency<G> {
  const maxHoldMs = options.maxHoldMs ?? STAGE_WARM_HOLD_MS;
  let state: StageResidencyState = 'empty';
  let graph: G | null = null;
  let stageId: string | null = null;
  let token = 0;
  let generation = 0;
  let heldMs = 0;
  let skipNextAdvance = false;

  const settle = (settledToken: number, failed: boolean): void => {
    if (settledToken !== token || state !== 'holding') {
      return;
    }
    state = 'ready';
    if (failed) {
      options.report('stage_warmup_failed');
    }
    options.sweep();
  };

  return {
    swap(stage): void {
      if (state === 'failed' && stage !== null && stage.stageId === stageId) {
        return;
      }
      token += 1;
      generation += 1;
      if (stage !== null) {
        options.report(null);
      }
      const previous = graph;
      graph = null;
      if (previous !== null) {
        options.release(previous);
      }
      if (stage === null) {
        state = 'empty';
        stageId = null;
        options.sweep();
        return;
      }
      stageId = stage.stageId;
      try {
        graph = options.build(stage);
      } catch {
        state = 'failed';
        options.sweep();
        options.report('stage_build_failed');
        return;
      }
      state = 'holding';
      heldMs = 0;
      skipNextAdvance = true;
      const warmToken = token;
      let warming: Promise<unknown>;
      try {
        warming = Promise.resolve(options.warm(graph));
      } catch {
        settle(warmToken, true);
        return;
      }
      warming.then(
        () => {
          settle(warmToken, false);
        },
        () => {
          settle(warmToken, true);
        },
      );
    },
    advance(dtMs): void {
      if (state !== 'holding' || !Number.isFinite(dtMs) || dtMs < 0) {
        return;
      }
      if (skipNextAdvance) {
        skipNextAdvance = false;
        return;
      }
      heldMs += dtMs;
      if (heldMs >= maxHoldMs) {
        token += 1;
        state = 'ready';
        options.sweep();
        options.report('stage_warmup_timeout');
      }
    },
    canDraw: () => state === 'ready',
    current: () => graph,
    state: () => state,
    stageId: () => stageId,
    generation: () => generation,
  };
}

export interface CampaignFrameStep<G> {
  readonly session: {
    frame(dtSeconds: number, input?: PlayFrameInput): PlayFrameResult;
  };
  readonly residency: StageResidency<G>;
  readonly apply: (graph: G, frame: RenderFrame) => void;
  readonly render: (graph: G) => void;
  /** Clears the canvas while no graph is resident (empty or failed), so no stale room stays drawn. */
  readonly clear?: (() => void) | undefined;
  readonly dtSeconds: number;
  readonly input?: PlayFrameInput | undefined;
  /** Clock for `roomChangeWorkMs`; without one the work is not timed. */
  readonly now?: (() => number) | undefined;
}

export interface CampaignFrameOutcome {
  readonly result: PlayFrameResult;
  /** True when this frame released or changed the resident stage. */
  readonly swapped: boolean;
  readonly drew: boolean;
  /** Swap, apply and draw time of a frame that swapped (the tick excluded), else `null`. */
  readonly roomChangeWorkMs: number | null;
}

/**
 * One page frame: tick the session once, swap on a released or changed resident stage, advance
 * the hold, apply the render frame to the resident graph, and draw only when residency allows.
 */
export function stepCampaignFrame<G>(step: CampaignFrameStep<G>): CampaignFrameOutcome {
  const { residency } = step;
  const result = step.session.frame(step.dtSeconds, step.input);
  const residentId = result.residentStage?.stageId ?? null;
  const swapped =
    result.releasedStageId !== null || (residentId !== null && residentId !== residency.stageId());
  const swapStartMs = swapped && step.now !== undefined ? step.now() : null;
  if (swapped) {
    residency.swap(result.residentStage);
  }
  residency.advance(step.dtSeconds * 1000);
  const graph = residency.current();
  if (graph !== null && result.renderFrame !== null) {
    step.apply(graph, result.renderFrame);
  }
  const drew = graph !== null && residency.canDraw();
  if (drew) {
    step.render(graph);
  } else if (graph === null) {
    step.clear?.();
  }
  const roomChangeWorkMs =
    swapStartMs !== null && step.now !== undefined ? step.now() - swapStartMs : null;
  return { result, swapped, drew, roomChangeWorkMs };
}

/** The resident graph only once it may draw; pointer raycasts use this so they are inert while warming. */
export function drawableGraph<G>(residency: StageResidency<G>): G | null {
  return residency.canDraw() ? residency.current() : null;
}

/** A dedicated live region for stage status, separate from `data-play-status`. */
export function createStageStatus(panel: HTMLElement): (code: StageStatusCode | null) => void {
  const status = panel.ownerDocument.createElement('p');
  status.dataset['stageStatus'] = '';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  panel.append(status);
  return (code): void => {
    status.textContent = code ?? '';
  };
}
