import { describe, expect, it } from 'vitest';
import type {
  PlayFrameResult,
  RenderFrame,
  StageSceneBlueprint,
} from '../../../src/application/index.js';
import {
  createStageResidency,
  createStageStatus,
  drawableGraph,
  STAGE_WARM_HOLD_MS,
  type StageStatusCode,
  stepCampaignFrame,
} from '../../../src/interfaces/composition/stageResidency.js';

interface FakeGraph {
  readonly stageId: string;
  released: boolean;
}

interface Deferred {
  resolve: () => void;
  reject: (error: Error) => void;
}

const stage = (stageId: string): StageSceneBlueprint => ({ stageId }) as StageSceneBlueprint;
const FRAME = { tag: 'frame' } as unknown as RenderFrame;

/** Residency over fake ports that record every call and hold each warm-up open. */
function harness(
  options: {
    readonly failBuild?: ReadonlySet<string>;
    readonly warmThrows?: boolean;
    readonly releaseThrows?: boolean;
  } = {},
) {
  const built: FakeGraph[] = [];
  const calls: string[] = [];
  const warmUps: Deferred[] = [];
  const reports: StageStatusCode[] = [];
  let clears = 0;
  let sweeps = 0;
  let buildAttempts = 0;
  const residency = createStageResidency<FakeGraph>({
    build: (next) => {
      buildAttempts += 1;
      calls.push(`build ${next.stageId}`);
      if (options.failBuild?.has(next.stageId) === true) {
        throw new Error(`cannot build ${next.stageId}`);
      }
      const graph = { stageId: next.stageId, released: false };
      built.push(graph);
      return graph;
    },
    release: (graph) => {
      graph.released = true;
      calls.push(`release ${graph.stageId}`);
      if (options.releaseThrows === true) {
        throw new Error('release failed');
      }
    },
    warm: () => {
      if (options.warmThrows === true) {
        throw new Error('no compile');
      }
      return new Promise<void>((resolve, reject) => {
        warmUps.push({ resolve, reject });
      });
    },
    sweep: () => {
      sweeps += 1;
    },
    report: (code) => {
      if (code === null) {
        clears += 1;
      } else {
        reports.push(code);
      }
    },
  });
  return {
    residency,
    built,
    calls,
    warmUps,
    reports,
    clears: () => clears,
    sweeps: () => sweeps,
    buildAttempts: () => buildAttempts,
  };
}

/** A fake session whose resident stage the test sets, counting ticks. */
function fakeSession(initial: StageSceneBlueprint) {
  let resident: StageSceneBlueprint | null = initial;
  let released: string | null = null;
  let ticks = 0;
  return {
    session: {
      frame(): PlayFrameResult {
        ticks += 1;
        const result = {
          renderFrame: FRAME,
          status: 'ready',
          releasedStageId: released,
          residentStage: resident,
        } as PlayFrameResult;
        released = null;
        return result;
      },
    },
    moveTo(next: StageSceneBlueprint): void {
      released = resident?.stageId ?? null;
      resident = next;
    },
    ticks: () => ticks,
  };
}

/** Drains the microtask queue far enough for a resolved warm-up's settle callback to run. */
const flush = async (): Promise<void> => {
  for (let tick = 0; tick < 5; tick += 1) {
    await Promise.resolve();
  }
};

describe('stage residency', () => {
  it('holds the boot stage while it warms, ticking and applying once per frame without drawing', () => {
    const h = harness();
    const play = fakeSession(stage('stage_a'));
    h.residency.swap(stage('stage_a'));
    const applied: unknown[] = [];
    let renders = 0;
    for (let i = 0; i < 3; i += 1) {
      const outcome = stepCampaignFrame({
        session: play.session,
        residency: h.residency,
        dtSeconds: 1 / 60,
        apply: (graph, frame) => applied.push([graph, frame]),
        render: () => {
          renders += 1;
        },
      });
      expect(outcome.swapped).toBe(false);
      expect(outcome.drew).toBe(false);
    }
    expect(h.residency.state()).toBe('holding');
    expect(play.ticks()).toBe(3);
    expect(applied).toHaveLength(3);
    expect(renders).toBe(0);
    expect(h.sweeps()).toBe(0);
  });

  it('draws and sweeps once the warm-up resolves', async () => {
    const h = harness();
    h.residency.swap(stage('stage_a'));
    h.warmUps[0]?.resolve();
    await flush();
    expect(h.residency.canDraw()).toBe(true);
    expect(h.sweeps()).toBe(1);
    expect(h.reports).toEqual([]);
  });

  it('draws with one report after a rejected warm-up', async () => {
    const h = harness();
    h.residency.swap(stage('stage_a'));
    h.warmUps[0]?.reject(new Error('lost'));
    await flush();
    expect(h.residency.canDraw()).toBe(true);
    expect(h.sweeps()).toBe(1);
    expect(h.reports).toEqual(['stage_warmup_failed']);
  });

  it('draws with one report after a warm-up that throws synchronously', () => {
    const h = harness({ warmThrows: true });
    h.residency.swap(stage('stage_a'));
    expect(h.residency.canDraw()).toBe(true);
    expect(h.sweeps()).toBe(1);
    expect(h.reports).toEqual(['stage_warmup_failed']);
  });

  it('draws after the hold limit with one sweep and one report, and ignores the late settlement', async () => {
    const h = harness();
    h.residency.swap(stage('stage_a'));
    h.residency.advance(10_000);
    expect(h.residency.state()).toBe('holding');
    h.residency.advance(STAGE_WARM_HOLD_MS - 1);
    expect(h.residency.canDraw()).toBe(false);
    h.residency.advance(1);
    h.residency.advance(500);
    expect(h.residency.canDraw()).toBe(true);
    expect(h.sweeps()).toBe(1);
    expect(h.reports).toEqual(['stage_warmup_timeout']);
    h.warmUps[0]?.reject(new Error('late'));
    await flush();
    expect(h.sweeps()).toBe(1);
    expect(h.reports).toEqual(['stage_warmup_timeout']);
  });

  it('advances the generation on every swap, including empty and A to B to A, but not on a warm timeout', async () => {
    const h = harness();
    expect(h.residency.generation()).toBe(0);
    h.residency.swap(null);
    expect(h.residency.generation()).toBe(1);
    h.residency.swap(stage('stage_a'));
    expect(h.residency.generation()).toBe(2);
    h.residency.advance(0);
    h.residency.advance(STAGE_WARM_HOLD_MS);
    expect(h.reports).toEqual(['stage_warmup_timeout']);
    expect(h.residency.generation()).toBe(2);
    h.warmUps[0]?.resolve();
    await flush();
    expect(h.residency.generation()).toBe(2);
    h.residency.swap(stage('stage_b'));
    h.residency.swap(stage('stage_a'));
    expect(h.residency.stageId()).toBe('stage_a');
    expect(h.residency.generation()).toBe(4);
    h.residency.swap(null);
    expect(h.residency.generation()).toBe(5);
  });

  it('holds the generation when a swap to the same failed stage does nothing', () => {
    const h = harness({ failBuild: new Set(['stage_bad']) });
    h.residency.swap(stage('stage_bad'));
    expect(h.residency.generation()).toBe(1);
    h.residency.swap(stage('stage_bad'));
    expect(h.residency.generation()).toBe(1);
  });

  it('draws through the frame step once the warm-up settles, applying before rendering', async () => {
    const h = harness();
    const play = fakeSession(stage('stage_a'));
    h.residency.swap(stage('stage_a'));
    h.warmUps[0]?.resolve();
    await flush();
    const log: string[] = [];
    const outcome = stepCampaignFrame({
      session: play.session,
      residency: h.residency,
      dtSeconds: 1 / 60,
      apply: (graph) => log.push(`apply ${graph.stageId}`),
      render: (graph) => log.push(`render ${graph.stageId}`),
    });
    expect(outcome.drew).toBe(true);
    expect(log).toEqual(['apply stage_a', 'render stage_a']);
  });

  it('clears the canvas instead of leaving the old room drawn after a failed build', () => {
    const h = harness({ failBuild: new Set(['stage_bad']) });
    const play = fakeSession(stage('stage_a'));
    h.residency.swap(stage('stage_a'));
    play.moveTo(stage('stage_bad'));
    let clears = 0;
    let renders = 0;
    const outcome = stepCampaignFrame({
      session: play.session,
      residency: h.residency,
      dtSeconds: 1 / 60,
      apply: () => undefined,
      render: () => {
        renders += 1;
      },
      clear: () => {
        clears += 1;
      },
    });
    expect(outcome.drew).toBe(false);
    expect(h.residency.state()).toBe('failed');
    expect(clears).toBe(1);
    expect(renders).toBe(0);
  });

  it('releases the old graph before building the next', () => {
    const h = harness();
    h.residency.swap(stage('stage_a'));
    h.residency.swap(stage('stage_b'));
    expect(h.calls).toEqual(['build stage_a', 'release stage_a', 'build stage_b']);
  });

  it('ignores a superseded warm-up and sweeps only when the current one settles', async () => {
    const h = harness();
    h.residency.swap(stage('stage_a'));
    h.residency.swap(stage('stage_b'));
    expect(h.built[0]?.released).toBe(true);
    h.warmUps[0]?.resolve();
    await flush();
    expect(h.residency.canDraw()).toBe(false);
    expect(h.sweeps()).toBe(0);
    h.warmUps[1]?.resolve();
    await flush();
    expect(h.residency.canDraw()).toBe(true);
    expect(h.residency.current()?.stageId).toBe('stage_b');
    expect(h.sweeps()).toBe(1);
  });

  it('leaves no graph after a build throw, reports once, and retries only a different stage', () => {
    const h = harness({ failBuild: new Set(['stage_bad']) });
    h.residency.swap(stage('stage_a'));
    h.residency.swap(stage('stage_bad'));
    expect(h.built[0]?.released).toBe(true);
    expect(h.residency.state()).toBe('failed');
    expect(h.residency.current()).toBeNull();
    expect(h.residency.canDraw()).toBe(false);
    expect(h.reports).toEqual(['stage_build_failed']);
    h.residency.swap(stage('stage_bad'));
    expect(h.buildAttempts()).toBe(2);
    expect(h.reports).toEqual(['stage_build_failed']);
    h.residency.swap(stage('stage_c'));
    expect(h.buildAttempts()).toBe(3);
    expect(h.residency.state()).toBe('holding');
  });

  it('swaps on a room change in the frame step and keeps the failed stage latched', () => {
    const h = harness({ failBuild: new Set(['stage_bad']) });
    const play = fakeSession(stage('stage_a'));
    h.residency.swap(stage('stage_a'));
    let clock = 0;
    const step = () =>
      stepCampaignFrame({
        session: play.session,
        residency: h.residency,
        dtSeconds: 1 / 60,
        apply: () => undefined,
        render: () => undefined,
        now: () => {
          clock += 5;
          return clock;
        },
      });
    play.moveTo(stage('stage_bad'));
    const changed = step();
    expect(changed.swapped).toBe(true);
    expect(changed.roomChangeWorkMs).toBe(5);
    expect(step().swapped).toBe(false);
    expect(h.buildAttempts()).toBe(2);
    expect(h.reports).toEqual(['stage_build_failed']);
  });

  it('keeps raycasts inert while holding by exposing no drawable graph', async () => {
    const h = harness();
    h.residency.swap(stage('stage_a'));
    expect(h.residency.current()).not.toBeNull();
    expect(drawableGraph(h.residency)).toBeNull();
    h.warmUps[0]?.resolve();
    await flush();
    expect(drawableGraph(h.residency)?.stageId).toBe('stage_a');
  });

  it('never charges the interval before a swap to the hold, in the frame step or after a focus swap', () => {
    const h = harness();
    const play = fakeSession(stage('stage_a'));
    h.residency.swap(stage('stage_a'));
    const step = (dtSeconds: number) =>
      stepCampaignFrame({
        session: play.session,
        residency: h.residency,
        dtSeconds,
        apply: () => undefined,
        render: () => undefined,
      });
    step(2);
    expect(h.residency.state()).toBe('holding');
    play.moveTo(stage('stage_b'));
    const swapFrame = step(2);
    expect(swapFrame.swapped).toBe(true);
    expect(swapFrame.roomChangeWorkMs).toBeNull();
    expect(h.residency.state()).toBe('holding');
    expect(h.reports).toEqual([]);
    step(STAGE_WARM_HOLD_MS / 1000);
    expect(h.reports).toEqual(['stage_warmup_timeout']);
  });

  it('drops the graph even when release throws', () => {
    const h = harness({ releaseThrows: true });
    h.residency.swap(stage('stage_a'));
    expect(() => {
      h.residency.swap(stage('stage_b'));
    }).toThrow('release failed');
    expect(h.built[0]?.released).toBe(true);
    expect(h.residency.current()).toBeNull();
  });

  it('clears the stage status when a new swap starts', () => {
    const h = harness({ warmThrows: true });
    h.residency.swap(stage('stage_a'));
    expect(h.reports).toEqual(['stage_warmup_failed']);
    const clearsBefore = h.clears();
    h.residency.swap(stage('stage_b'));
    expect(h.clears()).toBe(clearsBefore + 1);
  });

  it('writes stage status to its own live region, apart from play status', () => {
    interface Node {
      readonly dataset: Record<string, string>;
      readonly attributes: Record<string, string>;
      readonly children: Node[];
      textContent: string;
      readonly ownerDocument: { createElement: () => Node };
      setAttribute(name: string, value: string): void;
      append(...nodes: Node[]): void;
    }
    const doc = { createElement: (): Node => node() };
    const node = (): Node => {
      const created: Node = {
        dataset: {},
        attributes: {},
        children: [],
        textContent: '',
        ownerDocument: doc,
        setAttribute: (name, value) => {
          created.attributes[name] = value;
        },
        append: (...nodes) => {
          created.children.push(...nodes);
        },
      };
      return created;
    };
    const panel = node();
    const playStatus = node();
    playStatus.dataset['playStatus'] = 'status';
    playStatus.textContent = 'idle';
    panel.append(playStatus);

    const report = createStageStatus(panel as unknown as HTMLElement);
    report('stage_warmup_timeout');
    const stageStatus = panel.children.find((child) => child.dataset['stageStatus'] !== undefined);
    expect(stageStatus).not.toBe(playStatus);
    expect(stageStatus?.attributes).toEqual({
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'true',
    });
    expect(stageStatus?.textContent).toBe('stage_warmup_timeout');
    expect(playStatus.textContent).toBe('idle');
  });
});
