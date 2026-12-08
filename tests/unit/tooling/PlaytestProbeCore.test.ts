import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FOOTPRINT_SLOP_METERS } from '../../../src/application/index.js';
import {
  DIRECT_BODY_RADIUS_METERS,
  DIRECT_MAX_SUBSTEP_SECONDS,
} from '../../../src/domain/index.js';
import { DEFAULT_ACTION_TABLE } from '../../../src/interfaces/composition/inputState.js';

const root = resolve(import.meta.dirname, '../../..');
type Ground = readonly [number, number];
interface Footprint {
  propId: string;
  partIndex: number;
  kind: 'rectangle' | 'circle';
  center: Ground;
  yawRadians: number;
  halfExtents?: Ground;
  radius?: number;
}
interface Bounds {
  center: Ground;
  yawRadians: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxRadius: number;
}
interface Part {
  partIndex: number;
  drawnFootprintBounds: Bounds | null;
  heightRange: { min: number; max: number } | null;
  drawnTick: number | null;
  drawnSeconds: number | null;
}
interface Row {
  side: string;
  expected: number;
  measured: number;
  category: string;
  verdict: string;
}
type Comparison = { status: 'retry'; reason: string } | { status: 'compared'; rows: Row[] };
interface Face {
  side: string;
  point: Ground;
  normal: Ground;
}
interface Plan {
  start: Ground;
  heading: Ground;
}
interface Sample {
  position: readonly [number, number, number];
  seconds: number;
  spaceId?: string;
}
interface Candidate {
  kind: string;
  propId?: string;
  partIndex?: number;
  entityId?: string;
  clearance: number;
}
type Keys = Record<'forward' | 'back' | 'left' | 'right', string>;
interface Core {
  FOOTPRINT_SLOP_METERS: number;
  MAX_SUBSTEP_SECONDS: number;
  compareFootprintToMesh(input: {
    propId: string;
    footprint: Footprint | undefined;
    part: Part;
    summary: { tick: number; simulationSeconds: number };
    bodyHeight: number | null;
  }): Comparison;
  facesFor(footprint: Footprint): Face[];
  planApproach(face: Face): Plan;
  startError(position: Ground, plan: Plan): { along: number; lateral: number };
  atStart(position: Ground, plan: Plan): boolean;
  chooseKeys(
    heading: Ground,
    controlYawDegrees: number | null,
    keys: Keys,
    avoid?: string[],
  ): { keys: string[]; label: string; direction: Ground } | null;
  nextCorrection(
    position: Ground,
    plan: Plan,
    controlYawDegrees: number | null,
    keys: Keys,
    avoid?: string[],
  ):
    | { done: true }
    | { retry: string }
    | { keys: string[]; label: string; direction: Ground; distance: number };
  legStop(samples: Sample[], direction: Ground, distance: number | null): string | null;
  firstContact(samples: Sample[], heading: Ground): number;
  measureWalkSpeed(samples: Sample[]): number;
  contactClearance(position: Ground, footprint: Footprint): number;
  classifyClearance(
    clearance: number,
    bodyRadius: number,
    walkSpeed: number,
  ): { verdict: string; expectedMin: number; expectedMax: number };
  limitCandidates(
    position: Ground,
    environment: {
      footprints: Footprint[];
      bodies: { entityId: string; position: Ground }[];
      floor: { minX: number; maxX: number; minZ: number; maxZ: number } | null;
      bodyRadius: number;
    },
  ): Candidate[];
  limitedByTarget(candidates: Candidate[], target: { propId: string; partIndex: number }): boolean;
  classifyDoor(state: string | null, crossed: boolean): { expected: string; verdict: string };
  renderTable(rows: Record<string, unknown>[]): string;
}
const core = (await import(
  pathToFileURL(join(root, 'scripts/playtest/probe-core.mjs')).href
)) as Core;

const KEYS: Keys = { forward: 'w', back: 's', left: 'a', right: 'd' };
const SUMMARY = { tick: 4, simulationSeconds: 12.5 };
const SLOP = FOOTPRINT_SLOP_METERS;

function rectangle(half: Ground, yawRadians = 0, center: Ground = [2, -1]): Footprint {
  return {
    propId: 'prop_box',
    partIndex: 0,
    kind: 'rectangle',
    center,
    yawRadians,
    halfExtents: half,
  };
}
function circle(radius: number, center: Ground = [0, 0]): Footprint {
  return { propId: 'prop_round', partIndex: 0, kind: 'circle', center, yawRadians: 0, radius };
}
/** A drawn part whose actual vertices reach the given local extents in the footprint frame. */
function part(footprint: Footprint, local: Partial<Bounds>, height = { min: 0, max: 1 }): Part {
  return {
    partIndex: 0,
    heightRange: height,
    drawnTick: SUMMARY.tick,
    drawnSeconds: SUMMARY.simulationSeconds,
    drawnFootprintBounds: {
      center: footprint.center,
      yawRadians: footprint.yawRadians,
      minX: -1,
      maxX: 1,
      minZ: -1,
      maxZ: 1,
      maxRadius: 1,
      ...local,
    },
  };
}
function compare(footprint: Footprint, drawn: Part, bodyHeight: number | null = 1.8): Comparison {
  return core.compareFootprintToMesh({
    propId: footprint.propId,
    footprint,
    part: drawn,
    summary: SUMMARY,
    bodyHeight,
  });
}
function rows(result: Comparison): Row[] {
  if (result.status !== 'compared') throw new Error(`expected a comparison, got ${result.reason}`);
  return result.rows;
}
/** Exact local readings for a box with the given true half-extents. */
function exact(half: Ground): Partial<Bounds> {
  return { minX: -half[0], maxX: half[0], minZ: -half[1], maxZ: half[1] };
}

describe('PlaytestProbeCore numeric pass', () => {
  it('binds its constants to the source exports', () => {
    expect(core.FOOTPRINT_SLOP_METERS).toBe(FOOTPRINT_SLOP_METERS);
    expect(core.MAX_SUBSTEP_SECONDS).toBe(DIRECT_MAX_SUBSTEP_SECONDS);
  });

  it('finds a rectangle under-size by 0.04 m and names the side', () => {
    const footprint = rectangle([0.5 + SLOP, 0.4 + SLOP]);
    const result = rows(compare(footprint, part(footprint, { ...exact([0.5, 0.4]), maxZ: 0.44 })));
    const findings = result.filter((row) => row.verdict === 'finding');
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ side: '+z', category: 'undersize' });
    expect((findings[0]?.measured ?? 0) - (findings[0]?.expected ?? 0)).toBeCloseTo(0.04, 9);
  });

  it('keeps an exact rectangle (extent plus slop) clean', () => {
    const footprint = rectangle([0.5 + SLOP, 0.4 + SLOP]);
    const result = rows(compare(footprint, part(footprint, exact([0.5, 0.4]))));
    expect(result.map((row) => row.verdict)).toEqual(['clean', 'clean', 'clean', 'clean']);
    expect(result.every((row) => row.category === 'exact')).toBe(true);
  });

  it('keeps a 45 degree rectangle with half-extents 1 and 0.5 clean from actual-vertex readings', () => {
    const footprint = rectangle([1 + SLOP, 0.5 + SLOP], Math.PI / 4);
    const result = rows(compare(footprint, part(footprint, exact([1, 0.5]))));
    expect(result.every((row) => row.verdict === 'clean')).toBe(true);
    // Rotating the world box's corners back would invent 1.5 m on both axes: a false finding.
    const inflated = rows(compare(footprint, part(footprint, exact([1.5, 1.5]))));
    expect(inflated.filter((row) => row.verdict === 'finding')).toHaveLength(4);
  });

  it('reports an icosahedron circle with spare radius as descriptive only', () => {
    const footprint = circle(0.5 + SLOP);
    const [row] = rows(compare(footprint, part(footprint, { maxRadius: 0.45 })));
    expect(row).toMatchObject({ category: 'conservative', verdict: 'descriptive' });
    expect((row?.expected ?? 0) - (row?.measured ?? 0)).toBeCloseTo(0.05, 9);
  });

  it('keeps a unit-radius radial part clean and finds a genuine radius failure', () => {
    const footprint = circle(1 + SLOP);
    expect(rows(compare(footprint, part(footprint, { maxRadius: 1 })))[0]?.verdict).toBe(
      'descriptive',
    );
    // A world-box corner radius of sqrt(2) would be a false finding; an actual 1.05 m is a real one.
    expect(rows(compare(footprint, part(footprint, { maxRadius: 1.05 })))[0]).toMatchObject({
      category: 'undersize',
      verdict: 'finding',
    });
  });

  it('classifies a part starting above the operative as known overhead blocking', () => {
    const footprint = rectangle([0.5 + SLOP, 0.5 + SLOP]);
    const result = rows(
      compare(footprint, part(footprint, { maxX: 3 }, { min: 2.1, max: 2.4 }), 1.8),
    );
    expect(result).toEqual([
      expect.objectContaining({ category: 'overhead', verdict: 'known', measured: 2.1 }),
    ]);
  });

  it('retries a part with null readings, another basis, or a different drawn tick or time', () => {
    const footprint = rectangle([0.5 + SLOP, 0.5 + SLOP]);
    const fresh = part(footprint, exact([0.5, 0.5]));
    const bounds = fresh.drawnFootprintBounds;
    if (bounds === null) throw new Error('fixture');
    const cases: [Part, Footprint | undefined, string][] = [
      [{ ...fresh, drawnFootprintBounds: null }, footprint, 'unread'],
      [{ ...fresh, heightRange: null }, footprint, 'unread'],
      [fresh, undefined, 'footprint'],
      [{ ...fresh, drawnFootprintBounds: { ...bounds, yawRadians: 0.2 } }, footprint, 'basis'],
      [{ ...fresh, drawnFootprintBounds: { ...bounds, center: [2.1, -1] } }, footprint, 'basis'],
      [{ ...fresh, drawnTick: SUMMARY.tick - 1 }, footprint, 'stale'],
      [{ ...fresh, drawnSeconds: SUMMARY.simulationSeconds - 1 / 60 }, footprint, 'stale'],
    ];
    for (const [drawn, placed, reason] of cases) {
      expect(
        core.compareFootprintToMesh({
          propId: 'prop_box',
          footprint: placed,
          part: drawn,
          summary: SUMMARY,
          bodyHeight: 1.8,
        }),
      ).toEqual({ status: 'retry', reason });
    }
  });
});

describe('PlaytestProbeCore walk pass', () => {
  const walkSpeed = 1.4;
  const substep = walkSpeed * DIRECT_MAX_SUBSTEP_SECONDS;

  it('accepts body radius plus half a sub-step and flags 0.30 m', () => {
    const r = DIRECT_BODY_RADIUS_METERS;
    expect(core.classifyClearance(r + substep / 2, r, walkSpeed).verdict).toBe('clean');
    expect(core.classifyClearance(0.3, r, walkSpeed).verdict).toBe('finding');
    expect(core.classifyClearance(r - 0.01, r, walkSpeed).verdict).toBe('finding');
  });

  it('measures clearance as the signed rectangle distance, and a circle as distance less radius', () => {
    const box = rectangle([1, 0.5], Math.PI / 4, [0, 0]);
    const face = core.facesFor(box).find((candidate) => candidate.side === '+x');
    if (face === undefined) throw new Error('fixture');
    const outside: Ground = [
      face.point[0] + face.normal[0] * 0.25,
      face.point[1] + face.normal[1] * 0.25,
    ];
    expect(core.contactClearance(outside, box)).toBeCloseTo(0.25, 9);
    expect(core.contactClearance([0, 0], box)).toBeCloseTo(-0.5, 9);
    expect(core.contactClearance([0, 2], circle(0.5))).toBeCloseTo(1.5, 9);
  });

  it('names another body as the nearest limit, making the approach obstructed', () => {
    const target = rectangle([0.5, 0.5], 0, [0, 0]);
    const position: Ground = [0, 0.9];
    const environment = {
      footprints: [target],
      bodies: [{ entityId: 'char_walker', position: [0.2, 1.3] as Ground }],
      floor: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
      bodyRadius: DIRECT_BODY_RADIUS_METERS,
    };
    const candidates = core.limitCandidates(position, environment);
    expect(candidates.reduce((a, b) => (b.clearance < a.clearance ? b : a))).toMatchObject({
      kind: 'body',
      entityId: 'char_walker',
    });
    expect(core.limitedByTarget(candidates, target)).toBe(false);
    expect(
      core.limitedByTarget(core.limitCandidates(position, { ...environment, bodies: [] }), target),
    ).toBe(true);
    const floorBound = core.limitCandidates([4.99, 0.9], { ...environment, bodies: [] });
    expect(core.limitedByTarget(floorBound, target)).toBe(false);
  });

  it('chooses camera-relative keys at four observed control yaws through the validated matrix', () => {
    const matrix = readFileSync(
      join(root, '.agents/skills/uplift-playtest/references/maintenance-matrix.yaml'),
      'utf8',
    );
    for (const [action, key] of Object.entries(KEYS)) {
      expect(matrix).toContain(`'${action}': '${key}'`);
      expect(DEFAULT_ACTION_TABLE[`Key${key.toUpperCase()}`]).toBe(action);
    }
    // World -Z is the heading; forward is -Z at yaw 0, right at 90, back at 180 and left at -90.
    const expected: [number, string][] = [
      [0, 'w'],
      [90, 'd'],
      [180, 's'],
      [-90, 'a'],
    ];
    for (const [yaw, key] of expected)
      expect(core.chooseKeys([0, -1], yaw, KEYS)?.keys).toEqual([key]);
    expect(core.chooseKeys([0, -1], null, KEYS)).toBeNull();
  });

  it('holds a diagonal key pair for a heading between two keys, and can avoid one', () => {
    // At yaw 0, forward is -Z and right is +X; their normalised sum heads (+X, -Z).
    const heading: Ground = [Math.SQRT1_2, -Math.SQRT1_2];
    const diagonal = core.chooseKeys(heading, 0, KEYS);
    expect(diagonal).toMatchObject({ keys: ['w', 'd'], label: 'forward+right' });
    expect(diagonal?.direction[0]).toBeCloseTo(Math.SQRT1_2, 9);
    expect(diagonal?.direction[1]).toBeCloseTo(-Math.SQRT1_2, 9);
    // At yaw 90 the same world heading is back+right.
    expect(core.chooseKeys(heading, 90, KEYS)?.label).toBe('back+right');
    expect(core.chooseKeys(heading, 0, KEYS, ['forward+right'])?.keys).toHaveLength(1);
  });

  it('retries without control yaw and plans each leg as one continuous walk', () => {
    const plan = core.planApproach({ side: '+x', point: [0, 0], normal: [1, 0] });
    expect(core.nextCorrection([3, 0], plan, null, KEYS)).toEqual({
      retry: 'control_yaw_unavailable',
    });
    // The whole remaining 2.2 m in one leg, not a capped burst.
    expect(core.nextCorrection([3, 0], plan, 0, KEYS)).toMatchObject({
      keys: ['a'],
      label: 'left',
      distance: expect.closeTo(2.2, 9),
    });
    expect(core.nextCorrection([2, 1], plan, 0, KEYS)).toMatchObject({ label: 'forward+left' });
    // A blocked movement is avoided; only a movement away from the start gives a sidestep.
    expect(
      core.nextCorrection([3, 0], plan, 0, KEYS, ['left', 'forward+left', 'back+left']),
    ).toMatchObject({ distance: 0.4 });
    expect(core.nextCorrection([0.85, 0.05], plan, 0, KEYS)).toEqual({ done: true });
  });

  it('ends a leg one sample before reaching its distance, or when it is blocked', () => {
    const step = 1 / 30;
    const walk = (count: number, stopAt: number): Sample[] =>
      Array.from({ length: count }, (_, index) => ({
        position: [Math.min(index, stopAt) * 0.05, 0, 0],
        seconds: index * step,
      }));
    expect(core.legStop(walk(4, 9), [1, 0], 0.5)).toBeNull();
    // At 0.45 m with 0.05 m per sample, the next sample reaches 0.5 m.
    expect(core.legStop(walk(10, 9), [1, 0], 0.5)).toBe('arrived');
    expect(core.legStop(walk(8, 4), [1, 0], 2)).toBe('blocked');
    expect(core.legStop(walk(8, 4), [1, 0], null)).toBe('blocked');
    // Never moving at all is blocked too, once a fifth of a second has passed.
    expect(core.legStop(walk(6, 0), [1, 0], 2)).toBe(null);
    expect(core.legStop(walk(8, 0), [1, 0], 2)).toBe('blocked');
  });

  it('plans a start 0.8 m out through the face centre and accepts it only within 0.1 m laterally', () => {
    const box = rectangle([1, 0.5], Math.PI / 4, [3, 2]);
    for (const face of core.facesFor(box)) {
      const plan = core.planApproach(face);
      expect(Math.hypot(plan.start[0] - face.point[0], plan.start[1] - face.point[1])).toBeCloseTo(
        0.8,
        9,
      );
      expect(core.startError(plan.start, plan)).toEqual({
        along: expect.closeTo(0, 9),
        lateral: expect.closeTo(0, 9),
      });
      const across: Ground = [-plan.heading[1], plan.heading[0]];
      const near: Ground = [plan.start[0] + across[0] * 0.09, plan.start[1] + across[1] * 0.09];
      const far: Ground = [plan.start[0] + across[0] * 0.11, plan.start[1] + across[1] * 0.11];
      expect(core.atStart(near, plan)).toBe(true);
      expect(core.atStart(far, plan)).toBe(false);
      // Walking the heading from the start meets the face centre.
      expect(core.contactClearance(plan.start, box)).toBeCloseTo(0.8, 9);
    }
  });

  it('finds first contact by approach speed and measures walk speed from moving samples', () => {
    const step = 1 / 30;
    const samples: Sample[] = [0, 1, 2, 3, 4, 5].map((index) => ({
      position: [0, 0, -Math.min(index, 3) * 1.4 * step],
      seconds: index * step,
    }));
    expect(core.firstContact(samples, [0, -1])).toBe(4);
    expect(core.measureWalkSpeed(samples)).toBeCloseTo(1.4, 9);
    // A crossing lands the body far away in another room; that jump is not walking.
    const crossing: Sample[] = [
      ...samples.slice(0, 3).map((sample) => ({ ...sample, spaceId: 'space_a' })),
      { position: [40, 0, 40], seconds: 3 * step, spaceId: 'space_b' },
    ];
    expect(core.measureWalkSpeed(crossing)).toBeCloseTo(1.4, 9);
    // Sliding along the face keeps ground speed but not approach speed.
    const sliding: Sample[] = [0, 1, 2, 3].map((index) => ({
      position: [index > 1 ? (index - 1) * 1.4 * step : 0, 0, -Math.min(index, 1) * 1.4 * step],
      seconds: index * step,
    }));
    expect(core.firstContact(sliding, [0, -1])).toBe(2);
    expect(core.firstContact(samples.slice(0, 3), [0, -1])).toBe(-1);
  });

  it('expects open and ajar to cross and closed and barred to block', () => {
    expect(core.classifyDoor('open', true).verdict).toBe('clean');
    expect(core.classifyDoor('ajar', false).verdict).toBe('finding');
    expect(core.classifyDoor('closed', false)).toEqual({ expected: 'block', verdict: 'clean' });
    expect(core.classifyDoor('barred', true).verdict).toBe('finding');
    expect(core.classifyDoor(null, false).verdict).toBe('finding');
  });

  it('renders the output table with whole part indices', () => {
    expect(
      core.renderTable([
        {
          pass: 'numeric',
          propId: 'p',
          partIndex: 1,
          side: '+x',
          expected: 0.5,
          measured: 0.25,
          category: 'exact',
          verdict: 'clean',
        },
      ]),
    ).toContain('| numeric | p | 1 | +x | 0.500 | 0.250 | exact | clean |');
  });
});
