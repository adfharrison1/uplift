import type { PortalState, SpaceKind } from '../registries/EpochBlueprints.js';
import type { EntitySimulationState, WorldState } from './WorldState.js';
import { PORTAL_CROSSING_LOCKOUT_SECONDS } from './WorldState.js';

export const DIRECT_BODY_RADIUS_METERS = 0.22;
export const DIRECT_MAX_SUBSTEP_SECONDS = 1 / 60;
export const DIRECT_MAX_INTEGRATION_SECONDS = 1;
export const PORTAL_CROSSING_RADIUS_METERS = 0.5;
export const PORTAL_CROSSING_MIN_COS = 0.5;
export const PORTAL_LANDING_FALLBACK_METERS = [0.25, 0.5] as const;

const DIRECT_CLEARANCE_EPSILON_METERS = 1e-9;
const DIRECT_ZERO_VECTOR_EPSILON = 1e-12;

export type DirectGroundPoint = readonly [number, number];

export interface DirectFloorBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

interface DirectBlockerBase {
  readonly propId: string;
  /** World-space prop pivot on XZ. */
  readonly position: DirectGroundPoint;
  /** Part centre relative to the pivot before yaw and hinge rotation. */
  readonly offset: DirectGroundPoint;
  readonly yawRadians: number;
  readonly hingeYawByState?: Readonly<Partial<Record<PortalState, number>>> | undefined;
}

export interface DirectRectangleBlocker extends DirectBlockerBase {
  readonly kind: 'rectangle';
  readonly halfExtents: DirectGroundPoint;
}

export interface DirectCircleBlocker extends DirectBlockerBase {
  readonly kind: 'circle';
  readonly radius: number;
}

export type DirectBlocker = DirectRectangleBlocker | DirectCircleBlocker;

export interface PlacedRectangleFootprint {
  readonly kind: 'rectangle';
  /** World XZ part centre after offset, yaw and the current hinge rotation. */
  readonly center: DirectGroundPoint;
  /** Stored blocker half-extents; footprint slop is already included, body radius is not. */
  readonly halfExtents: DirectGroundPoint;
  readonly yawRadians: number;
}

export interface PlacedCircleFootprint {
  readonly kind: 'circle';
  readonly center: DirectGroundPoint;
  /** Stored blocker radius; footprint slop is already included, body radius is not. */
  readonly radius: number;
  readonly yawRadians: number;
}

/** A blocker placed in the world as the movement step sees it, before body-radius inflation. */
export type PlacedCollisionFootprint = PlacedRectangleFootprint | PlacedCircleFootprint;

export interface DirectSpaceGeometry {
  /** Already inset by `DIRECT_BODY_RADIUS_METERS`. */
  readonly floor: DirectFloorBounds;
  readonly blockers: ReadonlyArray<DirectBlocker>;
}

export type DirectGeometry = ReadonlyMap<string, DirectSpaceGeometry>;

export interface DirectStepEvent {
  readonly entityId: string;
  readonly spaceId: string;
  readonly distanceMeters: number;
}

export interface DirectLocomotionResult {
  readonly entities: WorldState['entities'];
  readonly directSteps: ReadonlyArray<DirectStepEvent>;
  readonly portalCrossings: ReadonlyArray<PortalCrossingEvent>;
  readonly portalCrossingRefusals: ReadonlyArray<PortalCrossingRefusal>;
}

export interface PortalLinkSide {
  readonly spaceId: string;
  readonly waypointId: string;
  readonly position: readonly [number, number, number];
  readonly crossing?: DirectGroundPoint;
}

export interface PortalLink {
  readonly propId: string;
  readonly sides: readonly [PortalLinkSide, PortalLinkSide];
}

export interface PortalCrossingRefusal {
  readonly entityId: string;
  readonly propId: string;
}

export interface PortalCrossingEvent extends PortalCrossingRefusal {
  readonly fromSpaceId: string;
  readonly toSpaceId: string;
}

function stepPortalCooldown(entity: EntitySimulationState, dt: number): EntitySimulationState {
  if (entity.portalHopCooldownSeconds === undefined) return entity;
  const { portalHopCooldownSeconds, ...rest } = entity;
  const remaining = portalHopCooldownSeconds - dt;
  return remaining > DIRECT_CLEARANCE_EPSILON_METERS
    ? { ...rest, portalHopCooldownSeconds: remaining }
    : rest;
}

function tryPortalCrossing(
  entity: EntitySimulationState,
  entities: WorldState['entities'],
  sortedEntityIds: ReadonlyArray<string>,
  state: WorldState,
  geometry: DirectGeometry,
  links: ReadonlyArray<PortalLink>,
  crossings: PortalCrossingEvent[],
  refusals: PortalCrossingRefusal[],
  spaceKinds?: ReadonlyMap<string, SpaceKind>,
): EntitySimulationState {
  const steer = entity.directSteer;
  if (steer === undefined || entity.portalHopCooldownSeconds !== undefined) return entity;
  const length = Math.hypot(...steer);
  for (const link of links) {
    const portalState = state.props[link.propId]?.portalState;
    if (portalState !== 'open' && portalState !== 'ajar') continue;
    const [first, second] = link.sides;
    const near = first.spaceId === entity.spaceId ? first : second;
    const far = near === first ? second : first;
    if (
      near.spaceId !== entity.spaceId ||
      near.spaceId === far.spaceId ||
      near.crossing === undefined ||
      Math.hypot(entity.position[0] - near.position[0], entity.position[2] - near.position[2]) >
        PORTAL_CROSSING_RADIUS_METERS ||
      (steer[0] * near.crossing[0] + steer[1] * near.crossing[1]) / length < PORTAL_CROSSING_MIN_COS
    )
      continue;
    const destination = geometry.get(far.spaceId);
    if (destination !== undefined) {
      const landed = { ...entity, spaceId: far.spaceId };
      const limits = movementLimits(
        landed,
        entities,
        sortedEntityIds,
        state.props,
        destination,
        spaceKinds,
      );
      for (const offset of far.crossing === undefined
        ? [0]
        : [0, ...PORTAL_LANDING_FALLBACK_METERS]) {
        const point: DirectGroundPoint = [
          far.position[0] - (far.crossing?.[0] ?? 0) * offset,
          far.position[2] - (far.crossing?.[1] ?? 0) * offset,
        ];
        // Landings require a clear point: the movement escape allowance does not apply.
        if (!limits.every((limit) => limitClearance(limit, point) >= 0)) continue;
        for (let index = refusals.length - 1; index >= 0; index -= 1) {
          const refusal = refusals[index];
          if (refusal?.entityId === entity.entityId && refusal.propId === link.propId)
            refusals.splice(index, 1);
        }
        crossings.push({
          entityId: entity.entityId,
          propId: link.propId,
          fromSpaceId: near.spaceId,
          toSpaceId: far.spaceId,
        });
        return {
          ...landed,
          waypointId: far.waypointId,
          position: [point[0], far.position[1], point[1]],
          portalHopCooldownSeconds: PORTAL_CROSSING_LOCKOUT_SECONDS,
        };
      }
    }
    if (
      !refusals.some((event) => event.entityId === entity.entityId && event.propId === link.propId)
    ) {
      refusals.push({ entityId: entity.entityId, propId: link.propId });
    }
    return entity;
  }
  return entity;
}

interface GroundVector {
  readonly x: number;
  readonly z: number;
}

interface FloorLimit {
  readonly kind: 'floor';
  readonly bounds: DirectFloorBounds;
}

interface DiscLimit {
  readonly kind: 'disc';
  readonly center: DirectGroundPoint;
  readonly radius: number;
}

type RectangleLimit = PlacedRectangleFootprint;

interface CircleLimit {
  readonly kind: 'circle';
  readonly center: DirectGroundPoint;
  readonly radius: number;
}

type DirectLimit = FloorLimit | DiscLimit | RectangleLimit | CircleLimit;

interface DirectBodyStep {
  readonly entity: EntitySimulationState;
  readonly distanceMeters: number;
}

interface ClippedMove {
  readonly position: DirectGroundPoint;
  readonly blocked: boolean;
}

export function normalizeAngleRadians(angle: number): number {
  if (!Number.isFinite(angle)) {
    throw new RangeError(`angle must be finite, received: ${String(angle)}`);
  }
  if (angle > -Math.PI && angle <= Math.PI) {
    return angle;
  }
  let normalized = Math.atan2(Math.sin(angle), Math.cos(angle));
  if (normalized <= -Math.PI) normalized = Math.PI;
  return normalized;
}

function angleForTurn(angle: number): number {
  if (!Number.isFinite(angle)) {
    throw new RangeError(`angle must be finite, received: ${String(angle)}`);
  }
  if (angle >= -Math.PI && angle <= Math.PI) {
    return angle;
  }
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function stepYawTowards(currentYaw: number, targetYaw: number, maxDeltaYaw: number): number {
  const turnCurrent = angleForTurn(currentYaw);
  const turnTarget = angleForTurn(targetYaw);
  const diff = Math.atan2(Math.sin(turnTarget - turnCurrent), Math.cos(turnTarget - turnCurrent));
  if (Math.abs(diff) <= maxDeltaYaw) {
    return normalizeAngleRadians(turnTarget);
  }
  return normalizeAngleRadians(turnCurrent + Math.sign(diff) * maxDeltaYaw);
}

function stepDirectYawTowards(currentYaw: number, targetYaw: number, maxDeltaYaw: number): number {
  const turnCurrent = angleForTurn(currentYaw);
  const turnTarget = angleForTurn(targetYaw);
  const diff = Math.atan2(Math.sin(turnTarget - turnCurrent), Math.cos(turnTarget - turnCurrent));
  if (Math.abs(diff) <= maxDeltaYaw) {
    return normalizeAngleRadians(turnTarget);
  }
  const direction =
    Math.abs(Math.abs(diff) - Math.PI) <= DIRECT_ZERO_VECTOR_EPSILON ? 1 : Math.sign(diff);
  return normalizeAngleRadians(turnCurrent + direction * maxDeltaYaw);
}

function rotateGround(vector: DirectGroundPoint, yawRadians: number): DirectGroundPoint {
  const cosYaw = Math.cos(yawRadians);
  const sinYaw = Math.sin(yawRadians);
  return [cosYaw * vector[0] + sinYaw * vector[1], -sinYaw * vector[0] + cosYaw * vector[1]];
}

function toLocalGround(
  point: DirectGroundPoint,
  center: DirectGroundPoint,
  yawRadians: number,
): DirectGroundPoint {
  const dx = point[0] - center[0];
  const dz = point[1] - center[1];
  const cosYaw = Math.cos(yawRadians);
  const sinYaw = Math.sin(yawRadians);
  return [cosYaw * dx - sinYaw * dz, sinYaw * dx + cosYaw * dz];
}

function portalHingeYaw(blocker: DirectBlocker, props: WorldState['props']): number {
  const portalState = props[blocker.propId]?.portalState;
  if (portalState === undefined) {
    return 0;
  }
  return blocker.hingeYawByState?.[portalState] ?? 0;
}

/**
 * Places a blocker with its offset, yaw and current hinge rotation. Movement and diagnostics
 * share this placement so a reported footprint is exactly the one that blocks.
 */
export function placeCollisionFootprint(
  blocker: DirectBlocker,
  props: WorldState['props'],
): PlacedCollisionFootprint {
  const yawRadians = blocker.yawRadians + portalHingeYaw(blocker, props);
  const rotatedOffset = rotateGround(blocker.offset, yawRadians);
  const center: DirectGroundPoint = [
    blocker.position[0] + rotatedOffset[0],
    blocker.position[1] + rotatedOffset[1],
  ];
  if (blocker.kind === 'rectangle') {
    return { kind: 'rectangle', center, halfExtents: blocker.halfExtents, yawRadians };
  }
  return { kind: 'circle', center, radius: blocker.radius, yawRadians };
}

function blockerLimit(
  blocker: DirectBlocker,
  props: WorldState['props'],
): RectangleLimit | CircleLimit {
  const placed = placeCollisionFootprint(blocker, props);
  if (placed.kind === 'rectangle') {
    return placed;
  }
  return {
    kind: 'circle',
    center: placed.center,
    radius: placed.radius + DIRECT_BODY_RADIUS_METERS,
  };
}

function rectangleSignedDistance(point: DirectGroundPoint, limit: RectangleLimit): number {
  const local = toLocalGround(point, limit.center, limit.yawRadians);
  const qx = Math.abs(local[0]) - limit.halfExtents[0];
  const qz = Math.abs(local[1]) - limit.halfExtents[1];
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
  return outside + Math.min(Math.max(qx, qz), 0);
}

function limitClearance(limit: DirectLimit, point: DirectGroundPoint): number {
  if (limit.kind === 'floor') {
    return Math.min(
      point[0] - limit.bounds.minX,
      limit.bounds.maxX - point[0],
      point[1] - limit.bounds.minZ,
      limit.bounds.maxZ - point[1],
    );
  }
  if (limit.kind === 'disc' || limit.kind === 'circle') {
    return Math.hypot(point[0] - limit.center[0], point[1] - limit.center[1]) - limit.radius;
  }
  return rectangleSignedDistance(point, limit) - DIRECT_BODY_RADIUS_METERS;
}

function pointToSegmentDistance(
  point: DirectGroundPoint,
  start: DirectGroundPoint,
  end: DirectGroundPoint,
): number {
  const dx = end[0] - start[0];
  const dz = end[1] - start[1];
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared === 0) {
    return Math.hypot(point[0] - start[0], point[1] - start[1]);
  }
  const projection = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dz) / lengthSquared;
  const t = Math.max(0, Math.min(1, projection));
  return Math.hypot(point[0] - (start[0] + dx * t), point[1] - (start[1] + dz * t));
}

function pointToAxisAlignedRectangleDistance(
  point: DirectGroundPoint,
  halfExtents: DirectGroundPoint,
): number {
  const outsideX = Math.max(Math.abs(point[0]) - halfExtents[0], 0);
  const outsideZ = Math.max(Math.abs(point[1]) - halfExtents[1], 0);
  return Math.hypot(outsideX, outsideZ);
}

function segmentIntersectsAxisAlignedRectangle(
  start: DirectGroundPoint,
  end: DirectGroundPoint,
  halfExtents: DirectGroundPoint,
): boolean {
  let minTime = 0;
  let maxTime = 1;
  const axes = [
    [start[0], end[0] - start[0], -halfExtents[0], halfExtents[0]],
    [start[1], end[1] - start[1], -halfExtents[1], halfExtents[1]],
  ] as const;
  for (const [origin, delta, minimum, maximum] of axes) {
    if (delta === 0) {
      if (origin < minimum || origin > maximum) {
        return false;
      }
      continue;
    }
    const first = (minimum - origin) / delta;
    const second = (maximum - origin) / delta;
    const entry = Math.min(first, second);
    const exit = Math.max(first, second);
    minTime = Math.max(minTime, entry);
    maxTime = Math.min(maxTime, exit);
    if (minTime > maxTime) {
      return false;
    }
  }
  return true;
}

function segmentToAxisAlignedRectangleDistance(
  start: DirectGroundPoint,
  end: DirectGroundPoint,
  halfExtents: DirectGroundPoint,
): number {
  if (segmentIntersectsAxisAlignedRectangle(start, end, halfExtents)) {
    return 0;
  }
  let distance = Math.min(
    pointToAxisAlignedRectangleDistance(start, halfExtents),
    pointToAxisAlignedRectangleDistance(end, halfExtents),
  );
  const corners = [
    [-halfExtents[0], -halfExtents[1]],
    [-halfExtents[0], halfExtents[1]],
    [halfExtents[0], -halfExtents[1]],
    [halfExtents[0], halfExtents[1]],
  ] as const;
  for (const corner of corners) {
    distance = Math.min(distance, pointToSegmentDistance(corner, start, end));
  }
  return distance;
}

function minimumSegmentClearance(
  limit: DirectLimit,
  start: DirectGroundPoint,
  end: DirectGroundPoint,
): number {
  if (limit.kind === 'floor') {
    return Math.min(limitClearance(limit, start), limitClearance(limit, end));
  }
  if (limit.kind === 'disc' || limit.kind === 'circle') {
    return pointToSegmentDistance(limit.center, start, end) - limit.radius;
  }
  const localStart = toLocalGround(start, limit.center, limit.yawRadians);
  const localEnd = toLocalGround(end, limit.center, limit.yawRadians);
  return (
    segmentToAxisAlignedRectangleDistance(localStart, localEnd, limit.halfExtents) -
    DIRECT_BODY_RADIUS_METERS
  );
}

function floorNormal(limit: FloorLimit, point: DirectGroundPoint): GroundVector {
  const clearances = [
    point[0] - limit.bounds.minX,
    limit.bounds.maxX - point[0],
    point[1] - limit.bounds.minZ,
    limit.bounds.maxZ - point[1],
  ] as const;
  let lowestIndex = 0;
  let lowestClearance = clearances[0];
  for (let index = 1; index < clearances.length; index += 1) {
    const clearance = clearances[index];
    if (clearance !== undefined && clearance < lowestClearance) {
      lowestIndex = index;
      lowestClearance = clearance;
    }
  }
  if (lowestIndex === 0) return { x: -1, z: 0 };
  if (lowestIndex === 1) return { x: 1, z: 0 };
  if (lowestIndex === 2) return { x: 0, z: -1 };
  return { x: 0, z: 1 };
}

function radialNormal(center: DirectGroundPoint, point: DirectGroundPoint): GroundVector {
  const dx = point[0] - center[0];
  const dz = point[1] - center[1];
  const length = Math.hypot(dx, dz);
  if (length <= DIRECT_ZERO_VECTOR_EPSILON) {
    return { x: 1, z: 0 };
  }
  return { x: dx / length, z: dz / length };
}

function rectangleNormal(limit: RectangleLimit, point: DirectGroundPoint): GroundVector {
  const local = toLocalGround(point, limit.center, limit.yawRadians);
  const nearestX = Math.max(-limit.halfExtents[0], Math.min(limit.halfExtents[0], local[0]));
  const nearestZ = Math.max(-limit.halfExtents[1], Math.min(limit.halfExtents[1], local[1]));
  let localNormalX = local[0] - nearestX;
  let localNormalZ = local[1] - nearestZ;
  const outsideLength = Math.hypot(localNormalX, localNormalZ);
  if (outsideLength > DIRECT_ZERO_VECTOR_EPSILON) {
    localNormalX /= outsideLength;
    localNormalZ /= outsideLength;
  } else {
    const depthX = limit.halfExtents[0] - Math.abs(local[0]);
    const depthZ = limit.halfExtents[1] - Math.abs(local[1]);
    if (depthX <= depthZ) {
      localNormalX = local[0] < 0 ? -1 : 1;
      localNormalZ = 0;
    } else {
      localNormalX = 0;
      localNormalZ = local[1] < 0 ? -1 : 1;
    }
  }
  const world = rotateGround([localNormalX, localNormalZ], limit.yawRadians);
  return { x: world[0], z: world[1] };
}

function limitNormal(limit: DirectLimit, point: DirectGroundPoint): GroundVector {
  if (limit.kind === 'floor') {
    return floorNormal(limit, point);
  }
  if (limit.kind === 'rectangle') {
    return rectangleNormal(limit, point);
  }
  return radialNormal(limit.center, point);
}

function candidateIsLegal(
  limits: ReadonlyArray<DirectLimit>,
  before: DirectGroundPoint,
  after: DirectGroundPoint,
): boolean {
  for (const limit of limits) {
    const beforeClearance = limitClearance(limit, before);
    const afterClearance = limitClearance(limit, after);
    if (
      beforeClearance >= -DIRECT_CLEARANCE_EPSILON_METERS &&
      afterClearance >= -DIRECT_CLEARANCE_EPSILON_METERS &&
      minimumSegmentClearance(limit, before, after) >= -DIRECT_CLEARANCE_EPSILON_METERS
    ) {
      continue;
    }
    if (beforeClearance < 0 && afterClearance >= beforeClearance) {
      const normal = limitNormal(limit, before);
      const movementAlongNormal =
        (after[0] - before[0]) * normal.x + (after[1] - before[1]) * normal.z;
      const isOutward =
        limit.kind === 'floor'
          ? movementAlongNormal <= DIRECT_CLEARANCE_EPSILON_METERS
          : movementAlongNormal >= -DIRECT_CLEARANCE_EPSILON_METERS;
      if (isOutward) {
        continue;
      }
    }
    return false;
  }

  return true;
}

function clipMoveToLegal(
  origin: DirectGroundPoint,
  target: DirectGroundPoint,
  limits: ReadonlyArray<DirectLimit>,
): ClippedMove {
  if (candidateIsLegal(limits, origin, target)) {
    return { position: target, blocked: false };
  }
  let lower = 0;
  let upper = 1;
  for (let iteration = 0; iteration < 48; iteration += 1) {
    const middle = (lower + upper) / 2;
    const candidate: DirectGroundPoint = [
      origin[0] + (target[0] - origin[0]) * middle,
      origin[1] + (target[1] - origin[1]) * middle,
    ];
    if (candidateIsLegal(limits, origin, candidate)) {
      lower = middle;
    } else {
      upper = middle;
    }
  }
  const clipped: DirectGroundPoint = [
    origin[0] + (target[0] - origin[0]) * lower,
    origin[1] + (target[1] - origin[1]) * lower,
  ];
  return {
    position:
      Math.hypot(clipped[0] - origin[0], clipped[1] - origin[1]) <= DIRECT_CLEARANCE_EPSILON_METERS
        ? origin
        : clipped,
    blocked: true,
  };
}

function movementLimits(
  entity: EntitySimulationState,
  entities: WorldState['entities'],
  sortedEntityIds: ReadonlyArray<string>,
  props: WorldState['props'],
  geometry: DirectSpaceGeometry,
  spaceKinds?: ReadonlyMap<string, SpaceKind> | undefined,
): ReadonlyArray<DirectLimit> {
  const limits: DirectLimit[] = [{ kind: 'floor', bounds: geometry.floor }];
  for (const blocker of geometry.blockers) {
    limits.push(blockerLimit(blocker, props));
  }
  for (const otherId of sortedEntityIds) {
    if (otherId === entity.entityId) {
      continue;
    }
    const other = entities[otherId];
    if (
      other === undefined ||
      other.spaceId !== entity.spaceId ||
      spaceKinds?.get(other.spaceId) === 'off_stage_region'
    ) {
      continue;
    }
    limits.push({
      kind: 'disc',
      center: [other.position[0], other.position[2]],
      radius: DIRECT_BODY_RADIUS_METERS * 2,
    });
  }
  return limits;
}

function tryMove(
  origin: DirectGroundPoint,
  delta: DirectGroundPoint,
  limits: ReadonlyArray<DirectLimit>,
): DirectGroundPoint {
  const xTarget: DirectGroundPoint = [origin[0] + delta[0], origin[1]];
  const xMove = clipMoveToLegal(origin, xTarget, limits);
  const xPosition = xMove.position;
  const zTarget: DirectGroundPoint = [xPosition[0], xPosition[1] + delta[1]];
  const zMove = clipMoveToLegal(xPosition, zTarget, limits);
  const zPosition = zMove.position;
  const movedX = xPosition[0] !== origin[0];
  const movedZ = zPosition[1] !== xPosition[1];
  if (movedX || movedZ) {
    return zPosition;
  }

  const attempted: DirectGroundPoint = [origin[0] + delta[0], origin[1] + delta[1]];
  let limiting = limits[0];
  if (limiting === undefined) {
    return origin;
  }
  let lowestClearance = limitClearance(limiting, attempted);
  for (let index = 1; index < limits.length; index += 1) {
    const candidate = limits[index];
    if (candidate === undefined) {
      continue;
    }
    const clearance = limitClearance(candidate, attempted);
    if (clearance < lowestClearance) {
      limiting = candidate;
      lowestClearance = clearance;
    }
  }
  const normal = limitNormal(limiting, origin);
  const alongNormal = delta[0] * normal.x + delta[1] * normal.z;
  const tangent: DirectGroundPoint = [
    delta[0] - normal.x * alongNormal,
    delta[1] - normal.z * alongNormal,
  ];
  const tangentPosition: DirectGroundPoint = [origin[0] + tangent[0], origin[1] + tangent[1]];
  return clipMoveToLegal(origin, tangentPosition, limits).position;
}

function stepDirectBody(
  entity: EntitySimulationState,
  entitiesAtSubstepStart: WorldState['entities'],
  sortedEntityIds: ReadonlyArray<string>,
  props: WorldState['props'],
  dtSeconds: number,
  directGeometry: DirectGeometry,
  spaceKinds?: ReadonlyMap<string, SpaceKind> | undefined,
): DirectBodyStep {
  const steer = entity.directSteer;
  let yawRadians = entity.yawRadians;
  if (steer !== undefined) {
    yawRadians = stepDirectYawTowards(
      yawRadians,
      Math.atan2(steer[0], steer[1]),
      entity.yawSpeedRadiansPerSec * dtSeconds,
    );
  }

  if (steer === undefined || !(entity.walkSpeedMetersPerSec > 0)) {
    return {
      entity: yawRadians === entity.yawRadians ? entity : { ...entity, yawRadians },
      distanceMeters: 0,
    };
  }

  const geometry = directGeometry.get(entity.spaceId);
  if (geometry === undefined) {
    return {
      entity: yawRadians === entity.yawRadians ? entity : { ...entity, yawRadians },
      distanceMeters: 0,
    };
  }

  const origin: DirectGroundPoint = [entity.position[0], entity.position[2]];
  const distanceScale = entity.walkSpeedMetersPerSec * dtSeconds;
  const delta: DirectGroundPoint = [steer[0] * distanceScale, steer[1] * distanceScale];
  const limits = movementLimits(
    entity,
    entitiesAtSubstepStart,
    sortedEntityIds,
    props,
    geometry,
    spaceKinds,
  );
  const position = tryMove(origin, delta, limits);
  const distanceMeters = Math.hypot(position[0] - origin[0], position[1] - origin[1]);
  if (distanceMeters === 0 && yawRadians === entity.yawRadians) {
    return { entity, distanceMeters: 0 };
  }
  return {
    entity: {
      ...entity,
      position: [position[0], entity.position[1], position[1]],
      yawRadians,
    },
    distanceMeters,
  };
}

/** Integrates direct bodies in deterministic, fixed-size sub-steps. */
export function stepDirectLocomotion(
  state: WorldState,
  dtSeconds: number,
  directGeometry: DirectGeometry,
  spaceKinds?: ReadonlyMap<string, SpaceKind> | undefined,
  portalLinks: ReadonlyArray<PortalLink> = [],
): DirectLocomotionResult {
  let entities = state.entities;
  const distances = new Map<string, number>();
  const portalCrossings: PortalCrossingEvent[] = [];
  const portalCrossingRefusals: PortalCrossingRefusal[] = [];
  let remainingSeconds = dtSeconds;
  const sortedEntityIds = Object.keys(entities).sort();
  const directEntityIds = sortedEntityIds.filter((entityId) => {
    const entity = entities[entityId];
    return (
      entity?.locomotionMode === 'direct' &&
      (entity.directSteer !== undefined || entity.portalHopCooldownSeconds !== undefined)
    );
  });
  if (directEntityIds.length === 0) {
    return { entities, directSteps: [], portalCrossings, portalCrossingRefusals };
  }
  if (dtSeconds > DIRECT_MAX_INTEGRATION_SECONDS) {
    throw new RangeError(
      `Direct locomotion supports at most ${DIRECT_MAX_INTEGRATION_SECONDS} seconds per step`,
    );
  }

  while (remainingSeconds > 0) {
    const substepSeconds = Math.min(remainingSeconds, DIRECT_MAX_SUBSTEP_SECONDS);
    const entitiesAtSubstepStart = entities;
    const nextEntities: Record<string, EntitySimulationState> = { ...entitiesAtSubstepStart };
    const proposals = new Map<string, DirectBodyStep>();
    for (const entityId of directEntityIds) {
      const entity = entitiesAtSubstepStart[entityId];
      if (entity?.locomotionMode !== 'direct') {
        continue;
      }
      const stepped = stepDirectBody(
        entity,
        entitiesAtSubstepStart,
        sortedEntityIds,
        state.props,
        substepSeconds,
        directGeometry,
        spaceKinds,
      );
      proposals.set(entityId, stepped);
    }

    const conflictedEntityIds = new Set<string>();
    for (let leftIndex = 0; leftIndex < directEntityIds.length; leftIndex += 1) {
      const leftId = directEntityIds[leftIndex];
      if (leftId === undefined) {
        continue;
      }
      const leftBefore = entitiesAtSubstepStart[leftId];
      const leftAfter = proposals.get(leftId)?.entity;
      if (leftBefore === undefined || leftAfter === undefined) {
        continue;
      }
      for (let rightIndex = leftIndex + 1; rightIndex < directEntityIds.length; rightIndex += 1) {
        const rightId = directEntityIds[rightIndex];
        if (rightId === undefined) {
          continue;
        }
        const rightBefore = entitiesAtSubstepStart[rightId];
        const rightAfter = proposals.get(rightId)?.entity;
        if (
          rightBefore === undefined ||
          rightAfter === undefined ||
          leftBefore.spaceId !== rightBefore.spaceId ||
          spaceKinds?.get(leftBefore.spaceId) === 'off_stage_region'
        ) {
          continue;
        }
        const separationBefore = Math.hypot(
          leftBefore.position[0] - rightBefore.position[0],
          leftBefore.position[2] - rightBefore.position[2],
        );
        const relativeBefore: DirectGroundPoint = [
          leftBefore.position[0] - rightBefore.position[0],
          leftBefore.position[2] - rightBefore.position[2],
        ];
        const relativeAfter: DirectGroundPoint = [
          leftAfter.position[0] - rightAfter.position[0],
          leftAfter.position[2] - rightAfter.position[2],
        ];
        const minimumSeparation = pointToSegmentDistance([0, 0], relativeBefore, relativeAfter);
        const requiredSeparation =
          separationBefore >= DIRECT_BODY_RADIUS_METERS * 2
            ? DIRECT_BODY_RADIUS_METERS * 2
            : separationBefore - DIRECT_CLEARANCE_EPSILON_METERS;
        if (minimumSeparation < requiredSeparation) {
          conflictedEntityIds.add(leftId);
          conflictedEntityIds.add(rightId);
        }
      }
    }

    for (const entityId of directEntityIds) {
      const before = entitiesAtSubstepStart[entityId];
      const proposal = proposals.get(entityId);
      if (before === undefined || proposal === undefined) {
        continue;
      }
      const accepted = conflictedEntityIds.has(entityId)
        ? { ...proposal.entity, position: before.position }
        : proposal.entity;
      nextEntities[entityId] = stepPortalCooldown(accepted, substepSeconds);
      const distanceMeters = Math.hypot(
        accepted.position[0] - before.position[0],
        accepted.position[2] - before.position[2],
      );
      if (distanceMeters > 0) {
        distances.set(entityId, (distances.get(entityId) ?? 0) + distanceMeters);
      }
    }
    // Resolve landings sequentially against accepted movement and earlier landings.
    // This reserves a landing disc deterministically for multiple crossing bodies.
    for (const entityId of directEntityIds) {
      const entity = nextEntities[entityId];
      if (entity === undefined) continue;
      nextEntities[entityId] = tryPortalCrossing(
        entity,
        nextEntities,
        sortedEntityIds,
        state,
        directGeometry,
        portalLinks,
        portalCrossings,
        portalCrossingRefusals,
        spaceKinds,
      );
    }
    entities = nextEntities;
    remainingSeconds = remainingSeconds <= substepSeconds ? 0 : remainingSeconds - substepSeconds;
  }

  const directSteps: DirectStepEvent[] = [];
  for (const entityId of [...distances.keys()].sort()) {
    const entity = entities[entityId];
    const distanceMeters = distances.get(entityId);
    if (entity !== undefined && distanceMeters !== undefined) {
      directSteps.push({ entityId, spaceId: entity.spaceId, distanceMeters });
    }
  }
  return { entities, directSteps, portalCrossings, portalCrossingRefusals };
}
