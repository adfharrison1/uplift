import { describe, expect, it } from 'vitest';
import {
  checkStageShapes,
  resolvePropShape,
  SHAPE_ICOSAHEDRON_DETAIL,
  SHAPE_RADIAL_SEGMENTS,
  ShapeEntrySchema,
  type ShapeLibrary,
  ShapeLibrarySchema,
  ShapePartSchema,
} from '../../../src/application/index.js';

const ORIGIN = [0, 0, 0] as const;

function issuePaths(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return (result.error?.issues ?? []).map((issue) => issue.path.map(String).join('.'));
}

function box(width = 1, overrides: Record<string, unknown> = {}) {
  return { primitive: 'box', width, height: 1, depth: 1, offset: ORIGIN, ...overrides };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

const CRATE_LIBRARY: ShapeLibrary = ShapeLibrarySchema.parse({
  crate_prop: {
    surface: 'wood',
    parts: [{ primitive: 'box', width: 0.9, height: 0.9, depth: 0.9, offset: [0, 0.45, 0] }],
  },
});

describe('shape vocabulary', () => {
  it('parses each primitive with its own dimensions, offset and surface', () => {
    const authored = [
      {
        primitive: 'box',
        width: 1.2,
        height: 2.2,
        depth: 0.14,
        offset: [0, 1.1, 0],
        surface: 'wood',
      },
      {
        primitive: 'cylinder',
        radiusTop: 0.2,
        radiusBottom: 0.3,
        height: 1,
        offset: [1, 0.5, -1],
        surface: 'stone',
      },
      { primitive: 'cone', radius: 0.4, height: 0.8, offset: [0, 0.4, 0], surface: 'metal' },
      { primitive: 'icosahedron', radius: 0.5, offset: [-2, 0.5, 2], surface: 'earth' },
    ];
    for (const part of authored) {
      expect(ShapePartSchema.parse(part)).toEqual(part);
    }
  });

  it('rejects an unknown primitive on the primitive field', () => {
    const result = ShapePartSchema.safeParse({ primitive: 'torus', radius: 1, offset: ORIGIN });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain('primitive');
  });

  it('rejects non-positive and non-finite dimensions', () => {
    expect(ShapePartSchema.safeParse(box(1, { depth: 0 })).success).toBe(false);
    expect(ShapePartSchema.safeParse(box(-1)).success).toBe(false);
    expect(
      ShapePartSchema.safeParse({
        primitive: 'cylinder',
        radiusTop: 1,
        radiusBottom: 1,
        height: Number.NaN,
        offset: ORIGIN,
      }).success,
    ).toBe(false);
    expect(
      ShapePartSchema.safeParse({
        primitive: 'icosahedron',
        radius: Number.POSITIVE_INFINITY,
        offset: ORIGIN,
      }).success,
    ).toBe(false);
  });

  it('keeps the 200 m dimension ceiling inclusive', () => {
    expect(ShapePartSchema.safeParse(box(200)).success).toBe(true);
    expect(ShapePartSchema.safeParse(box(200.001)).success).toBe(false);
    const ico = (radius: number) => ({ primitive: 'icosahedron', radius, offset: ORIGIN });
    expect(ShapePartSchema.safeParse(ico(200)).success).toBe(true);
    expect(ShapePartSchema.safeParse(ico(200.001)).success).toBe(false);
  });

  it('bounds offsets to finite three-component vectors in [-200, 200]', () => {
    expect(ShapePartSchema.safeParse(box(1, { offset: [200, 0, 0] })).success).toBe(true);
    expect(ShapePartSchema.safeParse(box(1, { offset: [0, 0, -200] })).success).toBe(true);
    expect(ShapePartSchema.safeParse(box(1, { offset: [-200.001, 0, 0] })).success).toBe(false);
    expect(
      ShapePartSchema.safeParse(box(1, { offset: [Number.POSITIVE_INFINITY, 0, 0] })).success,
    ).toBe(false);
    expect(ShapePartSchema.safeParse(box(1, { offset: [0, Number.NaN, 0] })).success).toBe(false);
    expect(ShapePartSchema.safeParse(box(1, { offset: [0, 0] })).success).toBe(false);
  });

  it('rejects dimensions that belong to a different primitive', () => {
    const result = ShapePartSchema.safeParse({
      primitive: 'icosahedron',
      width: 1,
      height: 1,
      depth: 1,
      offset: ORIGIN,
    });
    expect(result.success).toBe(false);
  });

  it('rejects a surface outside the vocabulary on the surface field', () => {
    const result = ShapePartSchema.safeParse(box(1, { surface: 'glass' }));
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain('surface');
  });

  it('exports fixed tessellation for radial and icosahedron parts', () => {
    expect(SHAPE_RADIAL_SEGMENTS).toBe(8);
    expect(SHAPE_ICOSAHEDRON_DETAIL).toBe(0);
  });
});

describe('shape entries', () => {
  const leg = (x: number) => ({
    primitive: 'cylinder',
    radiusTop: 0.05,
    radiusBottom: 0.05,
    height: 0.7,
    offset: [x, 0.35, 0],
  });

  it('parses a multi-part entry in authored order', () => {
    const top = box(1.4, { height: 0.08, depth: 0.8, offset: [0, 0.74, 0] });
    const entry = ShapeEntrySchema.parse({ surface: 'wood', parts: [top, leg(-0.6), leg(0.6)] });
    expect(entry.surface).toBe('wood');
    expect(entry.parts).toEqual([top, leg(-0.6), leg(0.6)]);
  });

  it('rejects an entry without parts on the parts field', () => {
    const result = ShapeEntrySchema.safeParse({ surface: 'wood', parts: [] });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain('parts');
  });

  it('keeps the 16-part cap inclusive', () => {
    const parts = (count: number) => Array.from({ length: count }, () => box());
    expect(ShapeEntrySchema.safeParse({ surface: 'stone', parts: parts(16) }).success).toBe(true);
    expect(ShapeEntrySchema.safeParse({ surface: 'stone', parts: parts(17) }).success).toBe(false);
  });

  it('rejects an entry without a surface on the surface field', () => {
    const result = ShapeEntrySchema.safeParse({ parts: [box()] });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain('surface');
  });

  it('rejects unknown entry fields so later additions are explicit', () => {
    const result = ShapeEntrySchema.safeParse({ surface: 'wood', parts: [box()], variants: {} });
    expect(result.success).toBe(false);
  });
});

describe('shape library', () => {
  it('rejects an invalid key and names it', () => {
    const result = ShapeLibrarySchema.safeParse({
      'Oak Door': { surface: 'wood', parts: [box()] },
    });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain('Oak Door');
  });

  it('rejects padded keys instead of merging them', () => {
    const entry = { surface: 'wood', parts: [box()] };
    const result = ShapeLibrarySchema.safeParse({ ' crate_prop ': entry, crate_prop: entry });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain(' crate_prop ');
  });

  it('rejects an own __proto__ key instead of dropping it', () => {
    const raw: unknown = JSON.parse('{"__proto__":{"surface":"wood","parts":[]}}');
    const result = ShapeLibrarySchema.safeParse(raw);
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain('__proto__');
  });

  it('copies parsed entries into a null-prototype object', () => {
    expect(Object.getPrototypeOf(CRATE_LIBRARY)).toBeNull();
    expect(Object.keys(CRATE_LIBRARY)).toEqual(['crate_prop']);
  });
});

describe('resolvePropShape', () => {
  it('gives a prop without its own surface the entry surface', () => {
    const resolved = resolvePropShape({ kitbashId: 'crate_prop' }, CRATE_LIBRARY);
    expect(resolved).toEqual({
      ok: true,
      entry: CRATE_LIBRARY['crate_prop'],
      surface: 'wood',
      parts: [
        {
          primitive: 'box',
          width: 0.9,
          height: 0.9,
          depth: 0.9,
          offset: [0, 0.45, 0],
          surface: 'wood',
        },
      ],
    });
  });

  it("lets the prop's own surface win without changing the entry", () => {
    const before = structuredClone(CRATE_LIBRARY['crate_prop']);
    const resolved = resolvePropShape(
      { kitbashId: 'crate_prop', surfaceMaterial: 'metal' },
      CRATE_LIBRARY,
    );
    if (!resolved.ok) throw new Error('expected a resolved shape');
    expect(resolved.surface).toBe('metal');
    expect(resolved.parts.map((part) => part.surface)).toEqual(['metal']);
    expect(resolved.entry).toEqual(before);
    expect(resolved.entry.surface).toBe('wood');
  });

  it("lets a part's own surface win for that part only", () => {
    const library = ShapeLibrarySchema.parse({
      banded_chest: { surface: 'stone', parts: [box(1, { surface: 'metal' }), box(0.5)] },
    });
    const resolved = resolvePropShape(
      { kitbashId: 'banded_chest', surfaceMaterial: 'wood' },
      library,
    );
    if (!resolved.ok) throw new Error('expected a resolved shape');
    expect(resolved.surface).toBe('wood');
    expect(resolved.parts.map((part) => part.surface)).toEqual(['metal', 'wood']);
  });

  it('returns a typed miss for an unknown kitbash id', () => {
    expect(resolvePropShape({ kitbashId: 'missing_shape' }, CRATE_LIBRARY)).toEqual({
      ok: false,
      kitbashId: 'missing_shape',
    });
  });

  it('treats inherited property names as misses', () => {
    const plainLibrary: ShapeLibrary = {
      crate_prop: ShapeEntrySchema.parse({ surface: 'wood', parts: [box()] }),
    };
    for (const library of [CRATE_LIBRARY, plainLibrary]) {
      for (const kitbashId of ['constructor', 'toString', '__proto__']) {
        expect(resolvePropShape({ kitbashId }, library)).toEqual({ ok: false, kitbashId });
      }
    }
  });

  it('does not mutate the prop or the library', () => {
    const library = deepFreeze(
      ShapeLibrarySchema.parse({
        banded_chest: { surface: 'stone', parts: [box(1, { surface: 'metal' }), box(0.5)] },
      }),
    );
    const prop = deepFreeze({ kitbashId: 'banded_chest', surfaceMaterial: 'wood' as const });
    const libraryBefore = structuredClone({ ...library });
    expect(() => resolvePropShape(prop, library)).not.toThrow();
    expect({ ...library }).toEqual(libraryBefore);
    expect(prop).toEqual({ kitbashId: 'banded_chest', surfaceMaterial: 'wood' });
  });
});

describe('checkStageShapes', () => {
  it('collects every miss with stage, prop and kitbash ids', () => {
    const stages = [
      {
        stageId: 'stage_a',
        props: [
          { propId: 'crate_01', kitbashId: 'crate_prop' },
          { propId: 'door_01', kitbashId: 'missing_a' },
        ],
      },
      { stageId: 'stage_b', props: [{ propId: 'idol_01', kitbashId: 'missing_b' }] },
      { stageId: 'stage_c', props: [{ propId: 'odd_01', kitbashId: 'constructor' }] },
    ] as unknown as Parameters<typeof checkStageShapes>[0];
    const plainLibrary: ShapeLibrary = { ...CRATE_LIBRARY };
    for (const library of [CRATE_LIBRARY, plainLibrary]) {
      expect(checkStageShapes(stages, library)).toEqual([
        { stageId: 'stage_a', propId: 'door_01', kitbashId: 'missing_a' },
        { stageId: 'stage_b', propId: 'idol_01', kitbashId: 'missing_b' },
        { stageId: 'stage_c', propId: 'odd_01', kitbashId: 'constructor' },
      ]);
    }
  });
});
