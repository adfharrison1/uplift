/**
 * Counted stage resource cache (`src/interfaces/three/StageResourceCache.ts`).
 *
 * Stage graphs borrow geometries and materials through one lease each. A lease holds at most one
 * reference per entry however often it acquires it, and `releaseAll` is idempotent. `sweep`
 * disposes only entries no lease holds, so releasing one stage never destroys a resource another
 * live stage still uses. Highlight variants are separate entries keyed by their base.
 */
import * as THREE from 'three';
import { getSharedChiaroscuroGradientMap } from './StageKitbashBuilders.js';

export type HighlightKind = 'selected' | 'hover';

const HIGHLIGHT_EMISSIVE: Readonly<
  Record<HighlightKind, { readonly hex: string; readonly intensity: number }>
> = {
  selected: { hex: '#4fd2ff', intensity: 0.35 },
  hover: { hex: '#c4a574', intensity: 0.2 },
};

export interface StageResourceLease {
  /** Returns the cached geometry for `key`, building it on the first acquire. */
  geometry<T extends THREE.BufferGeometry>(key: string, build: () => T): T;
  /** Returns the cached material for `key`, building it on the first acquire. */
  material<T extends THREE.Material>(key: string, build: () => T): T;
  /**
   * Returns a toon material copy of `base` showing the highlight emissive. A base the cache did
   * not build is returned unchanged.
   */
  highlightVariant(base: THREE.Material, kind: HighlightKind): THREE.Material;
  /** Materials this lease holds, including highlight variants. */
  materials(): IterableIterator<THREE.Material>;
  /**
   * Drops this lease's references; later calls do nothing. A released lease acquires nothing:
   * `geometry` and `material` throw, and `highlightVariant` returns its base.
   */
  releaseAll(): void;
  /**
   * Undoes a failed build: drops this lease's references and disposes the entries it created
   * that no other lease holds, so the cache's entries and counts are as before the lease.
   */
  rollback(): void;
}

export interface StageResourceCacheSize {
  readonly geometries: number;
  readonly materials: number;
}

export interface StageResourceSweep {
  readonly disposedGeometries: number;
  readonly disposedMaterials: number;
}

export interface StageResourceCache {
  lease(): StageResourceLease;
  /** Disposes every entry no lease holds and returns the disposed counts. */
  sweep(): StageResourceSweep;
  /** Live materials, including highlight variants. */
  materials(): IterableIterator<THREE.Material>;
  size(): StageResourceCacheSize;
  /** The desaturation `material` was last coloured at, or `undefined` if never recorded. */
  colouredAt(material: THREE.Material): number | undefined;
  /** Records the desaturation `material` now shows and advances `colourVersion`. */
  markColoured(material: THREE.Material, desaturation: number): void;
  /** Advances whenever a material is created or recoloured, so graphs know to re-check colour. */
  colourVersion(): number;
}

/** Every geometry and material any cache has built; plain-root disposal never destroys them. */
const cacheResources = new WeakSet<object>();

/** True when a stage resource cache owns `resource`, so only its sweep may dispose it. */
export function isStageCacheResource(resource: object): boolean {
  return cacheResources.has(resource);
}

interface Entry<T> {
  readonly resource: T;
  refs: number;
}

export function createStageResourceCache(): StageResourceCache {
  const geometries = new Map<string, Entry<THREE.BufferGeometry>>();
  const materials = new Map<string, Entry<THREE.Material>>();
  const materialKeys = new WeakMap<THREE.Material, string>();
  const colouredAt = new WeakMap<THREE.Material, number>();
  let colourVersion = 0;

  const acquire = <R, T extends R>(
    entries: Map<string, Entry<R>>,
    held: Set<string>,
    created: Set<string>,
    key: string,
    build: () => T,
  ): T => {
    let entry = entries.get(key);
    if (entry === undefined) {
      const resource = build();
      cacheResources.add(resource as object);
      entry = { resource, refs: 0 };
      entries.set(key, entry);
      created.add(key);
      colourVersion += 1;
    }
    if (!held.has(key)) {
      held.add(key);
      entry.refs += 1;
    }
    return entry.resource as T;
  };

  const release = <R>(entries: Map<string, Entry<R>>, held: Set<string>): void => {
    for (const key of held) {
      const entry = entries.get(key);
      if (entry !== undefined) {
        entry.refs -= 1;
      }
    }
    held.clear();
  };

  const disposeMaterial = (material: THREE.Material): void => {
    const sharedRamp = getSharedChiaroscuroGradientMap();
    if (
      material instanceof THREE.MeshToonMaterial &&
      material.gradientMap !== null &&
      material.gradientMap !== sharedRamp
    ) {
      material.gradientMap.dispose();
    }
    material.dispose();
  };

  const sweepEntries = <R>(
    entries: Map<string, Entry<R>>,
    keys: Iterable<string>,
    dispose: (resource: R) => void,
  ): number => {
    let disposed = 0;
    for (const key of keys) {
      const entry = entries.get(key);
      if (entry !== undefined && entry.refs <= 0) {
        dispose(entry.resource);
        entries.delete(key);
        disposed += 1;
      }
    }
    return disposed;
  };

  const disposeGeometry = (geometry: THREE.BufferGeometry): void => {
    geometry.dispose();
  };

  return {
    lease(): StageResourceLease {
      const heldGeometries = new Set<string>();
      const heldMaterials = new Set<string>();
      const createdGeometries = new Set<string>();
      const createdMaterials = new Set<string>();
      let released = false;
      const assertLive = (): void => {
        if (released) {
          throw new Error('Stage resource lease is released');
        }
      };
      const releaseAll = (): void => {
        released = true;
        release(geometries, heldGeometries);
        release(materials, heldMaterials);
      };
      const acquireMaterial = <T extends THREE.Material>(key: string, build: () => T): T => {
        assertLive();
        return acquire(materials, heldMaterials, createdMaterials, key, () => {
          const material = build();
          materialKeys.set(material, key);
          return material;
        });
      };
      return {
        geometry: (key, build) => {
          assertLive();
          return acquire(geometries, heldGeometries, createdGeometries, key, build);
        },
        material: acquireMaterial,
        highlightVariant(base, kind) {
          const baseKey = materialKeys.get(base);
          if (released || baseKey === undefined || !(base instanceof THREE.MeshToonMaterial)) {
            return base;
          }
          return acquireMaterial(`${baseKey}|${kind}`, () => {
            const variant = base.clone();
            variant.emissive.set(HIGHLIGHT_EMISSIVE[kind].hex);
            variant.emissiveIntensity = HIGHLIGHT_EMISSIVE[kind].intensity;
            return variant;
          });
        },
        *materials() {
          for (const key of heldMaterials) {
            const entry = materials.get(key);
            if (entry !== undefined) {
              yield entry.resource;
            }
          }
        },
        releaseAll,
        rollback(): void {
          releaseAll();
          sweepEntries(geometries, createdGeometries, disposeGeometry);
          sweepEntries(materials, createdMaterials, disposeMaterial);
          createdGeometries.clear();
          createdMaterials.clear();
        },
      };
    },
    sweep: () => ({
      disposedGeometries: sweepEntries(geometries, [...geometries.keys()], disposeGeometry),
      disposedMaterials: sweepEntries(materials, [...materials.keys()], disposeMaterial),
    }),
    *materials() {
      for (const entry of materials.values()) {
        yield entry.resource;
      }
    },
    size: () => ({ geometries: geometries.size, materials: materials.size }),
    colouredAt: (material) => colouredAt.get(material),
    markColoured(material, desaturation): void {
      colouredAt.set(material, desaturation);
      colourVersion += 1;
    },
    colourVersion: () => colourVersion,
  };
}
