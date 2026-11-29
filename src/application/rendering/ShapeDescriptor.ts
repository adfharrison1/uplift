/**
 * Stage prop shape contract (`src/application/rendering/ShapeDescriptor.ts`).
 *
 * A shape entry is a surface plus one or more primitive parts. Content owns the library data,
 * keyed by `kitbashId`; this module owns the schema, the tessellation constants and the single
 * prop-to-shape resolver, so the renderer and later footprint or audio consumers read one source.
 *
 * Contains zero Three.js or DOM imports.
 */
import { z } from 'zod';
import { type SurfaceMaterial, SurfaceMaterialSchema } from '../../domain/index.js';
import { IdentifierTokenSchema, type StageSceneBlueprint } from './SceneVisualBlueprints.js';

/** Radial segments for cylinder and cone parts; the renderer must draw with this value. */
export const SHAPE_RADIAL_SEGMENTS = 8;
/** Subdivision detail for icosahedron parts; the renderer must draw with this value. */
export const SHAPE_ICOSAHEDRON_DETAIL = 0;

export const SHAPE_MAX_DIMENSION_METERS = 200;
export const SHAPE_MAX_OFFSET_METERS = 200;
export const SHAPE_MAX_PARTS = 16;

const DimensionSchema = z.number().positive().max(SHAPE_MAX_DIMENSION_METERS);
const OffsetComponentSchema = z.number().min(-SHAPE_MAX_OFFSET_METERS).max(SHAPE_MAX_OFFSET_METERS);
const OffsetSchema = z
  .tuple([OffsetComponentSchema, OffsetComponentSchema, OffsetComponentSchema])
  .readonly();

const partCommon = {
  offset: OffsetSchema,
  surface: SurfaceMaterialSchema.optional(),
};

/** One primitive part; dimensions and offset are prop-local, before the prop's scale. */
export const ShapePartSchema = z.discriminatedUnion('primitive', [
  z.strictObject({
    primitive: z.literal('box'),
    width: DimensionSchema,
    height: DimensionSchema,
    depth: DimensionSchema,
    ...partCommon,
  }),
  z.strictObject({
    primitive: z.literal('cylinder'),
    radiusTop: DimensionSchema,
    radiusBottom: DimensionSchema,
    height: DimensionSchema,
    ...partCommon,
  }),
  z.strictObject({
    primitive: z.literal('cone'),
    radius: DimensionSchema,
    height: DimensionSchema,
    ...partCommon,
  }),
  z.strictObject({
    primitive: z.literal('icosahedron'),
    radius: DimensionSchema,
    ...partCommon,
  }),
]);
export type ShapePart = z.infer<typeof ShapePartSchema>;
export type ShapePrimitive = ShapePart['primitive'];

export const ShapeEntrySchema = z.strictObject({
  surface: SurfaceMaterialSchema,
  parts: z.array(ShapePartSchema).min(1).max(SHAPE_MAX_PARTS).readonly(),
});
export type ShapeEntry = z.infer<typeof ShapeEntrySchema>;

export type ShapeLibrary = Readonly<Record<string, ShapeEntry>>;

/** Keys are matched untrimmed so a padded key cannot silently merge with another. */
const ShapeKeySchema = z
  .string()
  .refine((key) => key === key.trim(), 'Shape key must not have surrounding whitespace')
  .pipe(IdentifierTokenSchema);

/**
 * Parsed libraries are copied into a null-prototype object so inherited names never resolve.
 * An own `__proto__` key is rejected here because the record parser would otherwise drop it.
 */
export const ShapeLibrarySchema = z
  .unknown()
  .superRefine((input, ctx) => {
    if (input !== null && typeof input === 'object' && Object.hasOwn(input, '__proto__')) {
      ctx.addIssue({ code: 'custom', path: ['__proto__'], message: 'Invalid shape key' });
    }
  })
  .pipe(z.record(ShapeKeySchema, ShapeEntrySchema))
  .transform((entries): ShapeLibrary => {
    const library = Object.create(null) as Record<string, ShapeEntry>;
    for (const [key, entry] of Object.entries(entries)) {
      library[key] = entry;
    }
    return library;
  });

export type ResolvedShapePart = ShapePart & { readonly surface: SurfaceMaterial };

export type PropShapeResolution =
  | {
      readonly ok: true;
      readonly entry: ShapeEntry;
      readonly surface: SurfaceMaterial;
      readonly parts: ReadonlyArray<ResolvedShapePart>;
    }
  | { readonly ok: false; readonly kitbashId: string };

export interface ShapedProp {
  readonly kitbashId: string;
  readonly surfaceMaterial?: SurfaceMaterial | undefined;
}

/**
 * Resolves a prop against a library. The prop surface is the prop's own surface when authored,
 * otherwise the entry's; each part's effective surface is its own, otherwise the prop surface.
 * Only own library properties count as entries. Neither input is mutated.
 */
export function resolvePropShape(prop: ShapedProp, library: ShapeLibrary): PropShapeResolution {
  if (!Object.hasOwn(library, prop.kitbashId)) {
    return { ok: false, kitbashId: prop.kitbashId };
  }
  const entry = library[prop.kitbashId];
  if (entry === undefined) {
    return { ok: false, kitbashId: prop.kitbashId };
  }
  const surface = prop.surfaceMaterial ?? entry.surface;
  const parts = entry.parts.map((part) => ({ ...part, surface: part.surface ?? surface }));
  return { ok: true, entry, surface, parts };
}

export interface StageShapeMiss {
  readonly stageId: string;
  readonly propId: string;
  readonly kitbashId: string;
}

/** Returns every stage prop whose `kitbashId` the library does not own, in stage then prop order. */
export function checkStageShapes(
  stages: ReadonlyArray<Pick<StageSceneBlueprint, 'stageId' | 'props'>>,
  library: ShapeLibrary,
): ReadonlyArray<StageShapeMiss> {
  const misses: StageShapeMiss[] = [];
  for (const stage of stages) {
    for (const prop of stage.props) {
      if (!Object.hasOwn(library, prop.kitbashId)) {
        misses.push({ stageId: stage.stageId, propId: prop.propId, kitbashId: prop.kitbashId });
      }
    }
  }
  return misses;
}
