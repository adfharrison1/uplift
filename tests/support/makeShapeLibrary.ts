import { type ShapeLibrary, ShapeLibrarySchema } from '../../src/application/index.js';

/** Builds a parsed shape library with one unit wood box per synthetic `kitbashId`. */
export function makeShapeLibrary(...kitbashIds: readonly string[]): ShapeLibrary {
  const entries: Record<string, unknown> = {};
  for (const id of kitbashIds) {
    entries[id] = {
      surface: 'wood',
      parts: [{ primitive: 'box', width: 1, height: 1, depth: 1, offset: [0, 0.5, 0] }],
    };
  }
  return ShapeLibrarySchema.parse(entries);
}
