import * as THREE from 'three';
import type { DirectBlocker, DirectGroundPoint } from '../../domain/index.js';
import type { StageResourceLease } from './StageResourceCache.js';

const RADIAL_POINTS = 32;
const OVERLAY_Y = 0.012;

export interface CollisionFootprintOverlay {
  readonly group: THREE.Group;
  setVisible(visible: boolean): void;
  dispose(): void;
}

/** The diagnostic lines are visible only while lab mode and its toggle are both active. */
export function shouldShowCollisionFootprints(labMode: boolean, enabled: boolean): boolean {
  return labMode && enabled;
}

/** Draws the exact static prop footprints used by direct locomotion, in the stage's local frame. */
export function createCollisionFootprintOverlay(
  blockers: ReadonlyArray<DirectBlocker>,
  spaceOrigin: readonly [number, number, number],
  lease: StageResourceLease,
): CollisionFootprintOverlay {
  try {
    return buildCollisionFootprintOverlay(blockers, spaceOrigin, lease);
  } catch (error: unknown) {
    lease.rollback();
    throw error;
  }
}

function buildCollisionFootprintOverlay(
  blockers: ReadonlyArray<DirectBlocker>,
  spaceOrigin: readonly [number, number, number],
  lease: StageResourceLease,
): CollisionFootprintOverlay {
  const group = new THREE.Group();
  group.name = 'debug_collision_footprints';
  group.userData.semanticId = 'debug_collision_footprints';
  group.visible = false;
  const material = lease.material(
    'debug-collision-footprints|b8ff4a|depth-tested',
    () =>
      new THREE.LineBasicMaterial({
        color: '#b8ff4a',
        depthTest: true,
        transparent: true,
        opacity: 0.95,
      }),
  );

  blockers.forEach((blocker, index) => {
    const center = blockerCenter(blocker);
    const points =
      blocker.kind === 'rectangle'
        ? rectanglePoints(blocker, center, spaceOrigin)
        : circlePoints(blocker, center, spaceOrigin);
    const geometry = lease.geometry(
      `debug-collision-footprint|${index}|${blocker.propId}|${points
        .map((point) => `${point.x},${point.y},${point.z}`)
        .join(';')}`,
      () => new THREE.BufferGeometry().setFromPoints(points),
    );
    const line = new THREE.LineLoop(geometry, material);
    line.name = `collision_${blocker.propId}`;
    line.userData.semanticId = `debug_collision_footprint_${index}_${blocker.propId}`;
    line.renderOrder = 10;
    group.add(line);
  });

  return {
    group,
    setVisible(visible): void {
      group.visible = visible;
    },
    dispose(): void {
      group.removeFromParent();
      lease.releaseAll();
    },
  };
}

function blockerCenter(blocker: DirectBlocker): DirectGroundPoint {
  const cos = Math.cos(blocker.yawRadians);
  const sin = Math.sin(blocker.yawRadians);
  return [
    blocker.position[0] + blocker.offset[0] * cos + blocker.offset[1] * sin,
    blocker.position[1] - blocker.offset[0] * sin + blocker.offset[1] * cos,
  ];
}

function rectanglePoints(
  blocker: Extract<DirectBlocker, { readonly kind: 'rectangle' }>,
  center: DirectGroundPoint,
  origin: readonly [number, number, number],
): THREE.Vector3[] {
  const corners: ReadonlyArray<DirectGroundPoint> = [
    [-blocker.halfExtents[0], -blocker.halfExtents[1]],
    [blocker.halfExtents[0], -blocker.halfExtents[1]],
    [blocker.halfExtents[0], blocker.halfExtents[1]],
    [-blocker.halfExtents[0], blocker.halfExtents[1]],
  ];
  const cos = Math.cos(blocker.yawRadians);
  const sin = Math.sin(blocker.yawRadians);
  return corners.map(
    ([x, z]) =>
      new THREE.Vector3(
        center[0] + x * cos + z * sin - origin[0],
        OVERLAY_Y,
        center[1] - x * sin + z * cos - origin[2],
      ),
  );
}

function circlePoints(
  blocker: Extract<DirectBlocker, { readonly kind: 'circle' }>,
  center: DirectGroundPoint,
  origin: readonly [number, number, number],
): THREE.Vector3[] {
  return Array.from({ length: RADIAL_POINTS }, (_, index) => {
    const angle = (index / RADIAL_POINTS) * Math.PI * 2;
    return new THREE.Vector3(
      center[0] + Math.cos(angle) * blocker.radius - origin[0],
      OVERLAY_Y,
      center[1] + Math.sin(angle) * blocker.radius - origin[2],
    );
  });
}
