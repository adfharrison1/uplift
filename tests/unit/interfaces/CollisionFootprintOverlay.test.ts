import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { DirectBlocker } from '../../../src/domain/index.js';
import {
  createCollisionFootprintOverlay,
  shouldShowCollisionFootprints,
} from '../../../src/interfaces/three/CollisionFootprintOverlay.js';
import { createStageResourceCache } from '../../../src/interfaces/three/StageResourceCache.js';

describe('collision footprint overlay', () => {
  it('shows footprints only while lab mode and its toggle are both active', () => {
    expect(shouldShowCollisionFootprints(false, false)).toBe(false);
    expect(shouldShowCollisionFootprints(false, true)).toBe(false);
    expect(shouldShowCollisionFootprints(true, false)).toBe(false);
    expect(shouldShowCollisionFootprints(true, true)).toBe(true);
  });

  it('draws the rotated box clearance at the same transformed offset as movement geometry', () => {
    const blocker: DirectBlocker = {
      propId: 'prop_crate',
      position: [12, 4],
      offset: [1, 0.5],
      yawRadians: Math.PI / 2,
      kind: 'rectangle',
      halfExtents: [1, 0.5],
    };
    const cache = createStageResourceCache();
    const overlay = createCollisionFootprintOverlay([blocker], [10, 0, 20], cache.lease());
    const line = overlay.group.children[0];
    expect(line).toBeDefined();
    if (!(line instanceof THREE.LineLoop)) {
      throw new Error('expected a line loop for the crate footprint');
    }
    const positions = line.geometry.getAttribute('position');
    expect(positions.count).toBe(4);
    expect(positions.getX(0)).toBeCloseTo(2, 9);
    expect(positions.getY(0)).toBeCloseTo(0.012, 9);
    expect(positions.getZ(0)).toBeCloseTo(-16, 9);
    expect(overlay.group.visible).toBe(false);
    overlay.setVisible(true);
    expect(overlay.group.visible).toBe(true);
    overlay.dispose();
    expect(overlay.group.parent).toBeNull();
    expect(cache.sweep()).toEqual({ disposedGeometries: 1, disposedMaterials: 1 });
  });

  it('draws radial collider bounds as a closed 32-segment loop', () => {
    const blocker: DirectBlocker = {
      propId: 'prop_barrel',
      position: [12, 4],
      offset: [1, 0],
      yawRadians: 0,
      kind: 'circle',
      radius: 0.48,
    };
    const cache = createStageResourceCache();
    const overlay = createCollisionFootprintOverlay([blocker], [10, 0, 20], cache.lease());
    const line = overlay.group.children[0];
    expect(line).toBeDefined();
    if (!(line instanceof THREE.LineLoop)) {
      throw new Error('expected a line loop for the barrel footprint');
    }
    expect(line.geometry.getAttribute('position').count).toBe(32);
    overlay.dispose();
    expect(cache.sweep()).toEqual({ disposedGeometries: 1, disposedMaterials: 1 });
  });

  it('rolls back a partially built overlay lease when a later footprint fails', () => {
    const blocker: DirectBlocker = {
      propId: 'prop_crate',
      position: [0, 0],
      offset: [0, 0],
      yawRadians: 0,
      kind: 'rectangle',
      halfExtents: [0.5, 0.5],
    };
    const cache = createStageResourceCache();
    const lease = cache.lease();
    const geometry = lease.geometry.bind(lease);
    let acquisitions = 0;
    lease.geometry = (key, build) => {
      acquisitions += 1;
      if (acquisitions === 2) {
        throw new Error('injected overlay geometry failure');
      }
      return geometry(key, build);
    };
    let rolledBack = false;
    const rollback = lease.rollback.bind(lease);
    lease.rollback = (): void => {
      rolledBack = true;
      rollback();
    };

    expect(() =>
      createCollisionFootprintOverlay(
        [blocker, { ...blocker, propId: 'prop_second' }],
        [0, 0, 0],
        lease,
      ),
    ).toThrow('injected overlay geometry failure');
    expect(rolledBack).toBe(true);
    expect(cache.size()).toEqual({ geometries: 0, materials: 0 });
  });
});
