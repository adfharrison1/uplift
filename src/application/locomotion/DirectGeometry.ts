import {
  DIRECT_BODY_RADIUS_METERS,
  type DirectBlocker,
  type DirectGeometry,
  type DirectGroundPoint,
  type DirectSpaceGeometry,
  type SpaceNodeBlueprint,
} from '../../domain/index.js';
import { portalHingeYawRadians } from '../rendering/RenderFrameBuilder.js';
import type { StageSceneBlueprint } from '../rendering/SceneVisualBlueprints.js';
import {
  resolvePropShape,
  type ShapeLibrary,
  type StageShapeMiss,
} from '../rendering/ShapeDescriptor.js';
import { spaceOrigin } from '../rendering/SpaceFrame.js';

export const FOOTPRINT_SLOP_METERS = 0.03;

export interface DirectPortalSide {
  readonly propId: string;
  readonly spaceId: string;
  readonly crossing: DirectGroundPoint;
}

export interface BuildDirectGeometryInput {
  readonly stages: ReadonlyMap<string, StageSceneBlueprint>;
  readonly shapes: ShapeLibrary;
  readonly spaces: ReadonlyArray<Pick<SpaceNodeBlueprint, 'id' | 'waypoints'>>;
}

export interface BuiltDirectGeometry {
  readonly spaces: DirectGeometry;
  readonly portalSides: ReadonlyArray<DirectPortalSide>;
  readonly warnings: ReadonlyArray<StageShapeMiss>;
}

/** Derives world-space collision data once at setup from the renderer's shape descriptors. */
export function buildDirectGeometry(input: BuildDirectGeometryInput): BuiltDirectGeometry {
  const registeredSpaces = new Map(input.spaces.map((space) => [space.id, space]));
  const spaces = new Map<string, DirectSpaceGeometry>();
  const portalSides: DirectPortalSide[] = [];
  const warnings: StageShapeMiss[] = [];
  const hingeYawByState = {
    open: portalHingeYawRadians('open'),
    ajar: portalHingeYawRadians('ajar'),
    closed: portalHingeYawRadians('closed'),
    barred: portalHingeYawRadians('barred'),
  } as const;

  for (const [spaceId, stage] of input.stages) {
    const space = registeredSpaces.get(spaceId);
    if (stage.spaceId !== spaceId || space === undefined) {
      throw new Error(`Stage '${stage.stageId}' requires matching registered space '${spaceId}'`);
    }
    const origin = spaceOrigin(space.waypoints.map((waypoint) => waypoint.position));
    const halfWidth = stage.footprint.widthMeters / 2 - DIRECT_BODY_RADIUS_METERS;
    const halfDepth = stage.footprint.depthMeters / 2 - DIRECT_BODY_RADIUS_METERS;
    const blockers: DirectBlocker[] = [];
    for (const prop of stage.props) {
      if (prop.isPortal) {
        portalSides.push({
          propId: prop.propId,
          spaceId,
          crossing: [-Math.sin(prop.yawRadians), -Math.cos(prop.yawRadians)],
        });
      }
      const shape = resolvePropShape(prop, input.shapes);
      if (!shape.ok) {
        warnings.push({ stageId: stage.stageId, propId: prop.propId, kitbashId: prop.kitbashId });
        continue;
      }
      for (const part of shape.parts) {
        const common = {
          propId: prop.propId,
          position: [prop.position[0], prop.position[2]] as const,
          offset: [part.offset[0] * prop.scale[0], part.offset[2] * prop.scale[2]] as const,
          yawRadians: prop.yawRadians,
          ...(prop.isPortal ? { hingeYawByState } : {}),
        };
        if (part.primitive === 'box') {
          blockers.push({
            ...common,
            kind: 'rectangle',
            halfExtents: [
              (part.width * prop.scale[0]) / 2 + FOOTPRINT_SLOP_METERS,
              (part.depth * prop.scale[2]) / 2 + FOOTPRINT_SLOP_METERS,
            ],
          });
        } else {
          const radius =
            part.primitive === 'cylinder'
              ? Math.max(part.radiusTop, part.radiusBottom)
              : part.radius;
          // Every radial/icosahedron vertex is within the descriptor radius, at any tessellation.
          blockers.push({
            ...common,
            kind: 'circle',
            radius: radius * Math.max(prop.scale[0], prop.scale[2]) + FOOTPRINT_SLOP_METERS,
          });
        }
      }
    }
    spaces.set(spaceId, {
      floor: {
        minX: origin[0] - halfWidth,
        maxX: origin[0] + halfWidth,
        minZ: origin[2] - halfDepth,
        maxZ: origin[2] + halfDepth,
      },
      blockers,
    });
  }
  return { spaces, portalSides, warnings };
}
