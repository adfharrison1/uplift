import { EventEmitter } from 'node:events';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInThisContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
type Ground = [number, number];
interface Sample {
  position: [number, number, number];
  seconds: number;
  spaceId: string;
  controlYawDegrees: number;
}
interface Result {
  exitCode: number;
  directory: string;
  report?: { rows: { pass: string; side: string; verdict: string; category: string }[] };
}
interface Probe {
  runProbe(host: Record<string, unknown>, argv: string[]): Promise<Result>;
  clickPoints(rect: { x: number; y: number; width: number; height: number }): Ground[];
  openingCentre(
    door: { position: readonly number[]; yawRadians: number },
    footprints: { center: Ground; yawRadians: number }[],
  ): Ground;
}
interface Core {
  firstContact(samples: Sample[], heading: Ground): number;
  legStop(samples: Sample[], direction: Ground, distance: number | null): string | null;
  contactClearance(
    position: Ground,
    footprint: { kind: 'rectangle'; center: Ground; yawRadians: number; halfExtents: Ground },
  ): number;
}
const probe = (await import(pathToFileURL(join(root, 'scripts/playtest/probe.mjs')).href)) as Probe;
const core = (await import(
  pathToFileURL(join(root, 'scripts/playtest/probe-core.mjs')).href
)) as Core;

interface FakeStyle {
  textContent: string;
  setAttribute(name: string, value: string): void;
  remove(): void;
}

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((path) => fs.rm(path, { recursive: true, force: true })));
});

const STATES = ['open', 'ajar', 'closed', 'barred'];
const SPEED = 1.4;
const STEP = 1 / 30;
const BODY = 0.22;
const DOOR_RECT = { x: 100, y: 50, width: 40, height: 80 };
const KEY_DIRECTIONS: Record<string, Ground> = {
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
};

/**
 * Two rooms joined by one door in the plane z = 0. Room A also holds a box. A fake page runs
 * the probe's real page-side source: its contract reads this world, each animation frame
 * advances one simulation step with the held keys, and clicks cycle the door. The body walks
 * at a fixed speed, stops exactly at body-radius clearance and changes room when it crosses
 * the doorway with the door open or ajar. Control yaw is 0, so keys move along world axes.
 */
function world() {
  const state = {
    spaceId: 'space_a',
    position: [0, 2] as Ground,
    seconds: 1,
    door: 'closed',
    failClick: false,
    /** An open leaf swings aside, so the rectangle's centre is the empty doorway. */
    missCentreWhenOpen: false,
    /** No click reaches the door at all. */
    clicksMiss: false,
    /** The walkable floor's +X edge; below 4.33 the box's +x start is off the floor. */
    floorMaxX: 8,
    /** Strays into the other room on this key press, as through a door left open. */
    strayOnPress: -1,
    /** Leaves the crate out, so the door is the only prop the probe visits. */
    noBox: false,
  };
  const leaf = {
    propId: 'door_1',
    partIndex: 0,
    kind: 'rectangle' as const,
    center: [0, 0] as Ground,
    yawRadians: 0,
    halfExtents: [0.6, 0.1] as Ground,
  };
  const box = {
    propId: 'box_1',
    partIndex: 0,
    kind: 'rectangle' as const,
    center: [3, 3] as Ground,
    yawRadians: 0,
    halfExtents: [0.53, 0.53] as Ground,
  };
  const blocking = () => state.door === 'closed' || state.door === 'barred';
  const footprints = () => (state.spaceId === 'space_a' && !state.noBox ? [box, leaf] : [leaf]);
  const blocked = (point: Ground) =>
    footprints().some(
      (footprint) =>
        (footprint !== leaf || blocking()) && core.contactClearance(point, footprint) < BODY,
    );
  /** Moves as far as the limits allow; crossing the doorway changes room. */
  const move = (direction: Ground, distance: number) => {
    let reach = distance;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const next: Ground = [
        state.position[0] + direction[0] * reach,
        state.position[1] + direction[1] * reach,
      ];
      if (!blocked(next)) {
        // As in the game, a portal crosses only when walked outward from the body's own room:
        // room A's interior is +z and room B's is -z, and each floor reaches past the doorway.
        const outward = state.spaceId === 'space_a' ? -1 : 1;
        if (
          Math.sign(next[1] - state.position[1]) === outward &&
          Math.sign(next[1]) === outward &&
          Math.sign(state.position[1]) !== outward &&
          Math.abs(next[0]) < 0.6
        )
          state.spaceId = state.spaceId === 'space_a' ? 'space_b' : 'space_a';
        state.position = next;
        return;
      }
      reach /= 2;
      if (reach < 1e-9) return;
    }
  };
  const held: string[] = [];
  const presses: string[][] = [];
  let pressCount = 0;
  let strayPending = false;
  /** One animation frame: one simulation step with the held keys. */
  const step = () => {
    if (strayPending) {
      strayPending = false;
      state.spaceId = 'space_b';
      state.position = [0.3, -0.6];
    } else if (held.length > 0) {
      const sum = held.reduce<Ground>(
        (total, key) => {
          const direction = KEY_DIRECTIONS[key] ?? [0, 0];
          return [total[0] + direction[0], total[1] + direction[1]];
        },
        [0, 0],
      );
      const length = Math.hypot(sum[0], sum[1]);
      if (length > 0) move([sum[0] / length, sum[1] / length], SPEED * STEP);
    }
    state.seconds += STEP;
  };
  const part = (footprint: typeof box) => ({
    partIndex: 0,
    heightRange: { min: 0, max: 1 },
    drawnTick: 0,
    drawnSeconds: state.seconds,
    drawnFootprintBounds: {
      center: footprint.center,
      yawRadians: footprint.yawRadians,
      minX: -(footprint.halfExtents[0] - 0.03),
      maxX: footprint.halfExtents[0] - 0.03,
      minZ: -(footprint.halfExtents[1] - 0.03),
      maxZ: footprint.halfExtents[1] - 0.03,
      maxRadius: 0.7,
    },
  });
  const props = () => {
    const door = {
      propId: 'door_1',
      semanticId: `${state.spaceId}.prop.door_1`,
      isPortal: true,
      position: [0, 0, 0],
      yawRadians: 0,
      screenRect: DOOR_RECT,
      parts: [part(leaf)],
    };
    const crate = {
      propId: 'box_1',
      semanticId: 'space_a.prop.box_1',
      isPortal: false,
      position: [3, 0, 3],
      yawRadians: 0,
      screenRect: { x: 10, y: 10, width: 5, height: 5 },
      parts: [part(box)],
    };
    return state.spaceId === 'space_a' && !state.noBox ? [crate, door] : [door];
  };
  const summary = () => ({
    state: 'drawing',
    labMode: false,
    paused: false,
    stageId: `stage_${state.spaceId}`,
    spaceId: state.spaceId,
    focusEntityId: 'char_operative',
    focusPosition: [state.position[0], 0, state.position[1]],
    controlYawDegrees: 0,
    tick: 0,
    simulationSeconds: state.seconds,
    bodyRadiusMeters: BODY,
    walkableFloor:
      state.spaceId === 'space_a'
        ? { minX: -8, maxX: state.floorMaxX, minZ: -2, maxZ: 8 }
        : { minX: -8, maxX: state.floorMaxX, minZ: -8, maxZ: 2 },
  });
  const whole = <T>(records: T[]) => ({ stageId: 'stage', generation: 1, records, cursor: null });
  const reads: { spaceId: string; cursor: string | null }[] = [];
  const contract = {
    summary,
    props: (request: { limit?: number; cursor?: string }) => {
      reads.push({ spaceId: state.spaceId, cursor: request.cursor ?? null });
      if (
        request.cursor !== undefined &&
        (request.cursor !== 'cursor_a' || state.spaceId !== 'space_a')
      )
        return { error: 'stale_cursor', cursor: request.cursor };
      const all = props();
      const records = all.slice(0, request.limit ?? 64);
      return { ...whole(records), cursor: records.length < all.length ? 'cursor_next' : null };
    },
    entities: () =>
      whole([
        {
          entityId: 'char_operative',
          position: summary().focusPosition,
          heightRange: { min: 0, max: 1.8 },
        },
      ]),
    footprints: () => whole(footprints()),
    doors: () =>
      whole([
        {
          propId: 'door_1',
          portalState: state.door,
          targetSpaceId: state.spaceId === 'space_a' ? 'space_b' : 'space_a',
        },
      ]),
  };
  const clicks: Ground[] = [];
  const covered: Ground[] = [];
  const menuLayer: Ground[] = [];
  const styles: FakeStyle[] = [];
  const page = {
    /** Runs a page function with this world as the contract and one step per frame. */
    evaluate: async (fn: (arg: unknown) => unknown, arg?: unknown): Promise<unknown> => {
      const names = ['__UPLIFT_AGENT_PLAYTEST__', 'document', 'requestAnimationFrame'];
      const saved = names.map(
        (name) => [name, Reflect.getOwnPropertyDescriptor(globalThis, name)] as const,
      );
      Reflect.set(globalThis, '__UPLIFT_AGENT_PLAYTEST__', contract);
      Reflect.set(globalThis, 'document', page.document);
      Reflect.set(globalThis, 'requestAnimationFrame', (callback: (time: number) => void) => {
        step();
        callback(0);
        return 0;
      });
      try {
        return structuredClone(await fn(arg));
      } finally {
        for (const [name, descriptor] of saved) {
          if (descriptor === undefined) Reflect.deleteProperty(globalThis, name);
          else Reflect.defineProperty(globalThis, name, descriptor);
        }
      }
    },
    keyboard: {
      down: async (key: string) => {
        if (held.length === 0) {
          pressCount += 1;
          presses.push([]);
          if (pressCount === state.strayOnPress) strayPending = true;
        }
        held.push(key);
        presses.at(-1)?.push(key);
      },
      up: async (key: string) => {
        held.splice(held.indexOf(key), 1);
      },
    },
    locator: () => ({ boundingBox: async () => ({ x: 0, y: 0, width: 1000, height: 700 }) }),
    /**
     * The canvas, except under the dev HUD at `covered` points while no pass-through style is
     * present, and under another layer at `menuLayer` points always.
     */
    document: {
      head: { append: (style: FakeStyle) => styles.push(style) },
      createElement: (): FakeStyle => {
        const style: FakeStyle = {
          textContent: '',
          setAttribute: () => undefined,
          remove: () => {
            styles.splice(styles.indexOf(style), 1);
          },
        };
        return style;
      },
      querySelectorAll: () => [...styles],
      elementFromPoint: (x: number, y: number) => {
        const at = (points: Ground[]) => points.some(([cx, cy]) => cx === x && cy === y);
        const layer = at(menuLayer)
          ? 'menu'
          : at(covered) && styles.length === 0
            ? 'dev-hud'
            : null;
        return {
          tagName: layer === null ? 'CANVAS' : 'DIV',
          closest: () => ({ getAttribute: () => layer }),
        };
      },
    },
    mouse: {
      click: async (x: number, y: number) => {
        if (state.failClick) throw new Error('injected click failure');
        clicks.push([x, y]);
        if (state.clicksMiss) return;
        if (state.missCentreWhenOpen && state.door === 'open' && x === 120 && y === 90) return;
        state.door = STATES[(STATES.indexOf(state.door) + 1) % STATES.length] ?? 'open';
      },
    },
  };
  /** Executes the probe's own `run-code` source against the fake page. */
  const runCode = async (source: string): Promise<unknown> => {
    const run = runInThisContext(`(${source})`) as (target: typeof page) => Promise<unknown>;
    return run(page);
  };
  return { state, runCode, reads, clicks, presses, covered, menuLayer, styles, held };
}

async function fixture() {
  const cwd = await fs.mkdtemp(join(tmpdir(), 'uplift-probe-'));
  dirs.push(cwd);
  const matrix = '.agents/skills/uplift-playtest/references/maintenance-matrix.yaml';
  await fs.mkdir(join(cwd, matrix, '..'), { recursive: true });
  await fs.copyFile(join(root, matrix), join(cwd, matrix));
  const game = world();
  const commands: string[][] = [];
  const output: string[] = [];
  const errors: string[] = [];
  const terminated: number[] = [];
  const sessions = new Set<string>();
  let tick = 0,
    viteStarted = false;
  const host = {
    cwd,
    fs,
    signals: new EventEmitter(),
    now: () => tick,
    id: () => 'run',
    out: (text: string) => output.push(text),
    err: (text: string) => errors.push(text),
    port: async () => viteStarted,
    startVite: () => {
      viteStarted = true;
      return { pid: 501, check: () => undefined };
    },
    terminate: async (pid: number) => {
      terminated.push(pid);
    },
    sleep: async (ms: number) => {
      tick += ms;
    },
    ownership: () => ({
      before: async () => undefined,
      capture: async () => undefined,
      stop: async () => undefined,
    }),
    browserLaunch: async () => ({ command: 'playwright', prefix: ['cli'], config: {} }),
    run: async (command: string, args: string[]) => {
      if (command !== 'playwright') throw new Error(`unexpected ${command}`);
      const rest = args.slice(2);
      commands.push(rest);
      const session = args[1]?.slice(3) ?? '';
      if (rest.includes('list'))
        return JSON.stringify({ browsers: [...sessions].map((name) => ({ name })) });
      if (rest.includes('open')) {
        sessions.add(session);
        return '{}';
      }
      if (rest.includes('close')) {
        sessions.delete(session);
        return '';
      }
      if (rest.includes('goto')) return '';
      if (rest.includes('eval')) {
        const expression = rest.at(-1) ?? '';
        return expression.includes('!!globalThis') ? 'true' : '1';
      }
      if (rest.includes('run-code')) {
        const source = rest.at(-1) ?? '';
        // Smoke's route guard targets the real browser context; only its order is checked here.
        if (!source.includes('/*probe:')) return '';
        return JSON.stringify(await game.runCode(source));
      }
      throw new Error(`unexpected cli ${rest.join(' ')}`);
    },
  };
  return {
    game,
    commands,
    output,
    errors,
    terminated,
    sessions,
    run: (argv: string[]) => probe.runProbe(host, argv),
  };
}

describe('PlaytestProbe', () => {
  it('clicks doors at their screen rectangle, restarts paging after crossings and reloads', async () => {
    const f = await fixture();
    const result = await f.run(['--cursor', 'cursor_a']);
    expect(result.exitCode, f.errors.join()).toBe(0);
    const rows = result.report?.rows ?? [];
    // Four clicks from closed: barred, open, ajar, closed.
    expect(f.game.clicks).toEqual(Array.from({ length: 4 }, () => [120, 90]));
    expect(rows.filter((row) => row.pass === 'door')).toEqual([
      expect.objectContaining({ side: 'barred', category: 'door', verdict: 'clean' }),
      expect.objectContaining({ side: 'open', category: 'door', verdict: 'clean' }),
      expect.objectContaining({ side: 'ajar', category: 'door', verdict: 'clean' }),
      expect.objectContaining({ side: 'closed', category: 'door', verdict: 'clean' }),
    ]);
    // Legs are continuous: few presses in all, some of them diagonal pairs.
    expect(f.game.presses.some((keys) => keys.length === 2)).toBe(true);
    expect(f.game.presses.length).toBeLessThan(60);
    // One page call per walk: four faces, reach and through for four door states, two walks back.
    expect(
      f.commands.filter((args) => args.some((arg) => arg.includes('probe:walkTo'))),
    ).toHaveLength(4 + 4 * 2 + 2);
    const walks = rows.filter((row) => row.pass === 'walk');
    expect(walks).toHaveLength(4);
    expect(walks).toEqual(
      walks.map(() => expect.objectContaining({ category: 'contact', verdict: 'clean' })),
    );
    // The page's own cursor starts the run; every read after a crossing pages afresh.
    expect(f.game.reads[0]?.cursor).toBe('cursor_a');
    const firstCrossing = f.game.reads.findIndex((read) => read.spaceId === 'space_b');
    expect(firstCrossing).toBeGreaterThan(0);
    expect(f.game.reads.slice(firstCrossing).every((read) => read.cursor === null)).toBe(true);
    expect(f.game.state.spaceId).toBe('space_a');
    expect(f.game.held).toEqual([]);
    const guard = f.commands.findIndex((args) =>
      args.some((arg) => arg.includes("context().route('**/*'")),
    );
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(f.commands.findIndex((args) => args.includes('goto')));
    const lastRunCode = f.commands.findLastIndex((args) => args.includes('run-code'));
    const lastGoto = f.commands.findLastIndex((args) => args.includes('goto'));
    expect(lastGoto).toBeGreaterThan(lastRunCode);
    expect(f.sessions.size).toBe(0);
    expect(f.terminated).toEqual([501]);
    const table = await fs.readFile(join(result.directory, 'table.md'), 'utf8');
    expect(table).toMatch(
      /\| walk \| box_1 \| 0 \| \+x \| 0\.220-0\.243 \| 0\.22\d \| contact \| clean \|/,
    );
    expect(f.output.join('')).not.toContain('Continue with');
  });

  it('records an accidental crossing as unassessed and walks back home through an open door', async () => {
    const f = await fixture();
    f.game.state.door = 'open';
    f.game.state.strayOnPress = 2;
    const result = await f.run([]);
    expect(result.exitCode, f.errors.join()).toBe(0);
    const walks = (result.report?.rows ?? []).filter((row) => row.pass === 'walk');
    expect(walks.filter((row) => row.category === 'crossed')).toEqual([
      expect.objectContaining({ verdict: 'unassessed' }),
    ]);
    expect(walks.filter((row) => row.category === 'contact')).toHaveLength(3);
    expect(f.game.state.spaceId).toBe('space_a');
  });

  it('tries further points when the centre misses an open door, and reports a door no click changes', async () => {
    const f = await fixture();
    f.game.state.missCentreWhenOpen = true;
    const result = await f.run([]);
    expect(result.exitCode, f.errors.join()).toBe(0);
    expect(
      (result.report?.rows ?? []).filter((row) => row.pass === 'door').map((row) => row.side),
    ).toEqual(['barred', 'open', 'ajar', 'closed']);
    expect(f.game.clicks.some(([x, y]) => x !== 120 || y !== 90)).toBe(true);
    // The dev HUD over the centre: clicks pass through it, and the page is restored after.
    const hud = await fixture();
    hud.game.covered.push([120, 90]);
    expect((await hud.run([])).exitCode, hud.errors.join()).toBe(0);
    expect(hud.game.clicks).toEqual(Array.from({ length: 4 }, () => [120, 90]));
    expect(hud.game.styles).toEqual([]);
    // Any other layer over a point: that point is skipped, never clicked.
    const menu = await fixture();
    menu.game.menuLayer.push([120, 90]);
    expect((await menu.run([])).exitCode, menu.errors.join()).toBe(0);
    expect(menu.game.clicks.some(([x, y]) => x === 120 && y === 90)).toBe(false);
    expect(menu.game.clicks).toHaveLength(4);
    const stuck = await fixture();
    stuck.game.state.clicksMiss = true;
    const refused = await stuck.run([]);
    expect(refused.exitCode, stuck.errors.join()).toBe(0);
    expect((refused.report?.rows ?? []).filter((row) => row.pass === 'door')).toEqual([
      expect.objectContaining({ category: 'click_no_effect', verdict: 'unassessed' }),
    ]);
    expect(stuck.game.clicks).toHaveLength(9);
    // Every point under another layer: nothing was clicked, so the row says covered.
    const hidden = await fixture();
    hidden.game.menuLayer.push(...probe.clickPoints(DOOR_RECT));
    const unclicked = await hidden.run([]);
    expect(unclicked.exitCode, hidden.errors.join()).toBe(0);
    expect(hidden.game.clicks).toEqual([]);
    expect((unclicked.report?.rows ?? []).filter((row) => row.pass === 'door')).toEqual([
      expect.objectContaining({ category: 'click_covered', verdict: 'unassessed' }),
    ]);
  });

  it('skips a face whose start no body can stand on, without walking', async () => {
    const f = await fixture();
    f.game.state.floorMaxX = 4;
    const result = await f.run([]);
    expect(result.exitCode, f.errors.join()).toBe(0);
    const walks = (result.report?.rows ?? []).filter((row) => row.pass === 'walk');
    expect(walks).toEqual([
      expect.objectContaining({ side: '+x', category: 'start_blocked', verdict: 'unassessed' }),
      expect.objectContaining({ side: '+z', category: 'contact', verdict: 'clean' }),
      expect.objectContaining({ side: '-x', category: 'contact', verdict: 'clean' }),
      expect.objectContaining({ side: '-z', category: 'contact', verdict: 'clean' }),
    ]);
    expect(
      f.commands.filter((args) => args.some((arg) => arg.includes('probe:walkTo'))),
    ).toHaveLength(3 + 4 * 2 + 2);
  });

  it('walks a door out from the room interior even when the body stands past the doorway', async () => {
    const f = await fixture();
    f.game.state.noBox = true;
    // Still in room A, but on the far side of the doorway plane, as after a jamb-face walk
    // through the open chambers door; walking back inward through it does not cross.
    f.game.state.door = 'open';
    f.game.state.position = [0, -1];
    const result = await f.run([]);
    expect(result.exitCode, f.errors.join()).toBe(0);
    expect((result.report?.rows ?? []).filter((row) => row.pass === 'door')).toEqual([
      expect.objectContaining({ side: 'ajar', verdict: 'clean' }),
      expect.objectContaining({ side: 'closed', verdict: 'clean' }),
      expect.objectContaining({ side: 'barred', verdict: 'clean' }),
      expect.objectContaining({ side: 'open', verdict: 'clean' }),
    ]);
    expect(f.game.state.spaceId).toBe('space_a');
  });

  it('prints the continuation cursor and the unreached props when the cap is hit', async () => {
    const f = await fixture();
    const result = await f.run(['--limit', '1']);
    expect(result.exitCode, f.errors.join()).toBe(0);
    const text = f.output.join('');
    expect(text).toContain('--cursor cursor_next');
    expect(text).toContain('Unreached: door_1');
    expect(f.game.clicks).toEqual([]);
  });

  it('tears down, reloads and reports a failure', async () => {
    const f = await fixture();
    f.game.state.failClick = true;
    const result = await f.run([]);
    expect(result.exitCode).toBe(1);
    expect(f.errors.join()).toContain('injected click failure');
    expect(f.game.held).toEqual([]);
    expect(f.game.styles).toEqual([]);
    // The rows measured before the failure are kept in a marked partial table.
    const partial = await fs.readFile(join(result.directory, 'table.md'), 'utf8');
    expect(partial).toContain('(incomplete: injected click failure)');
    expect(partial).toMatch(/\| walk \| box_1 \| 0 \| \+x \| .* \| contact \| clean \|/);
    const goto = f.commands.findLastIndex((args) => args.includes('goto'));
    expect(goto).toBeGreaterThan(f.commands.findLastIndex((args) => args.includes('run-code')));
    expect(f.commands.findLastIndex((args) => args.includes('close'))).toBeGreaterThan(goto);
    expect(f.sessions.size).toBe(0);
    expect(f.terminated).toEqual([501]);
  });

  it('finds the doorway from any of the door footprints, undoing the current hinge', () => {
    // Pivot at the hinge, authored yaw pi, leaf centred 0.6 m along local +X when closed.
    const door = { position: [6.6, 0, 1.6], yawRadians: Math.PI };
    const open = { center: [6.6, 2.2] as Ground, yawRadians: Math.PI * 1.5 };
    const frame = { center: [6, 1.6] as Ground, yawRadians: Math.PI };
    for (const parts of [[open], [frame, open]]) {
      const [x, z] = probe.openingCentre(door, parts);
      expect(x).toBeCloseTo(6, 9);
      expect(z).toBeCloseTo(1.6, 9);
    }
  });

  it('refuses unknown options without starting anything', async () => {
    const f = await fixture();
    expect((await f.run(['--fast'])).exitCode).toBe(1);
    expect(f.commands).toEqual([]);
    expect(f.terminated).toEqual([]);
  });
});
