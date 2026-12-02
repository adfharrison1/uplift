/**
 * Continuous 60Hz Kinematics & Human-Paced Cognitive Phase Engine
 * (`src/domain/simulation/KinematicsEngine.ts`).
 *
 * Advances entity positions and yaw rotations along waypoint paths at realistic speeds (`m/s`, `rad/s`),
 * snaps to exact waypoint coordinates, emits `WaypointArrivalEvent`s in path order, advances
 * human-paced cognitive timers (`deliberating -> moving -> performing_dwell -> cooldown -> idle|awaiting_trigger`),
 * carries leftover intra-frame time across phase transitions, waterfalls zero-duration phases in a single pass,
 * and advances each moving hop through commit (snap/arrival), steer (integration/yaw), and presence (separation)
 * under `FAST_EVAL_PACING_CONFIG`, and freezes when `paused`. Moving embodied
 * entities also take a same-space XZ separation slide from start-of-step positions.
 */
import type { SpaceKind } from '../registries/EpochBlueprints.js';
import {
  type CognitivePhaseTransitionEvent,
  recordCognitivePhaseTransition,
  withCognitivePhase,
} from './cognitivePhaseTransitions.js';
import {
  type DirectGeometry,
  type DirectStepEvent,
  type PortalLink,
  type PortalCrossingEvent,
  type PortalCrossingRefusal,
  stepDirectLocomotion,
  stepYawTowards,
} from './DirectLocomotion.js';
import type { CognitivePhase, EntitySimulationState, WorldState } from './WorldState.js';
import {
  type EmbodiedHashBody,
  insertEmbodiedBodies,
  type SpatialHashGrid,
} from './SpatialHashGrid.js';

const ZERO_SEGMENT_EPSILON_METERS = 1e-6;
const TIME_EPSILON_SECONDS = 1e-9;
const SEPARATION_RADIUS_METERS = 0.75;
const SEPARATION_SNAP_RADIUS_METERS = 0.05;
const SEPARATION_METERS_PER_SECOND = 0.15;
const SEPARATION_REMAINING_FRACTION = 0.25;
const EMPTY_DIRECT_GEOMETRY: DirectGeometry = new Map();

export interface WaypointArrivalEvent {
  readonly entityId: string;
  readonly waypointId: string;
  readonly spaceId: string;
  readonly position: readonly [number, number, number];
  readonly terminalArrival: boolean;
}

export type { CognitivePhaseTransitionEvent } from './cognitivePhaseTransitions.js';

export type LocomotionOutcome = 'Arrived' | 'Blocked' | 'Interrupted';

export interface LocomotionTransitionEvent {
  readonly entityId: string;
  readonly behaviourId?: string;
  readonly outcome: LocomotionOutcome;
  readonly residualDtSeconds: number;
}

export interface StepKinematicsOptions {
  readonly interruptedEntityIds?: ReadonlySet<string>;
  readonly directGeometry?: DirectGeometry;
  /** Setup-owned links in prop-id order; first eligible link wins. */
  readonly portalLinks?: ReadonlyArray<PortalLink>;
}

export interface KinematicsStepResult {
  readonly state: WorldState;
  readonly arrivals: ReadonlyArray<WaypointArrivalEvent>;
  readonly cognitiveTransitions: ReadonlyArray<CognitivePhaseTransitionEvent>;
  readonly locomotionTransitions: ReadonlyArray<LocomotionTransitionEvent>;
  readonly directSteps?: ReadonlyArray<DirectStepEvent>;
  readonly portalCrossings?: ReadonlyArray<PortalCrossingEvent>;
  readonly portalCrossingRefusals?: ReadonlyArray<PortalCrossingRefusal>;
}

interface PhaseStepOutcome {
  readonly entity: EntitySimulationState;
  readonly leftoverDt: number;
}

interface SeparationSample {
  readonly dirX: number;
  readonly dirZ: number;
  readonly hasNeighbor: boolean;
  readonly weight: number;
}

interface SeparationContext {
  readonly grid: SpatialHashGrid;
  readonly entities: WorldState['entities'];
  readonly frameDtSeconds: number;
}

/** Per-entity path integration scratch for commit / steer / presence hooks. */
interface EntityPathIntegrationState {
  readonly entityId: string;
  pos0: number;
  pos1: number;
  pos2: number;
  yaw: number;
  currentSpaceId: string;
  currentWaypointId: string;
  pathIndex: number;
  remainingDt: number;
  readonly path: EntitySimulationState['activePath'];
  readonly speed: number;
  readonly yawSpeed: number;
  readonly separationSample: SeparationSample;
}

/** Shared frame context for one entity path step (internal to this module). */
interface KinematicsStepContext {
  readonly deliberationScale: number;
  readonly separation: SeparationContext;
  readonly arrivals: WaypointArrivalEvent[];
  readonly transitions: CognitivePhaseTransitionEvent[];
  readonly locomotionTransitions: LocomotionTransitionEvent[];
  readonly interruptedEntityIds?: ReadonlySet<string>;
}

function recordLocomotionTransition(
  ctx: KinematicsStepContext,
  entity: EntitySimulationState,
  outcome: LocomotionOutcome,
  residualDtSeconds: number,
): void {
  ctx.locomotionTransitions.push({
    entityId: entity.entityId,
    outcome,
    residualDtSeconds,
    ...(entity.activeBehaviorId !== undefined ? { behaviourId: entity.activeBehaviorId } : {}),
  });
}

const NO_SEPARATION: SeparationSample = {
  dirX: 0,
  dirZ: 0,
  hasNeighbor: false,
  weight: 0,
};

function advanceTimedCognitivePhases(
  entity: EntitySimulationState,
  dtSeconds: number,
  deliberationScale: number,
  transitions: CognitivePhaseTransitionEvent[],
): PhaseStepOutcome {
  let current = entity;
  let remainingDt = dtSeconds;
  let guard = 6;

  while (guard > 0) {
    guard -= 1;
    const phase = current.cognitivePhase;
    if (phase !== 'deliberating' && phase !== 'performing_dwell' && phase !== 'cooldown') {
      break;
    }

    const nextRemaining = current.phaseRemainingSeconds - remainingDt;
    if (nextRemaining > TIME_EPSILON_SECONDS) {
      return {
        entity: {
          ...current,
          phaseRemainingSeconds: nextRemaining,
        },
        leftoverDt: 0,
      };
    }

    remainingDt = nextRemaining < -TIME_EPSILON_SECONDS ? -nextRemaining : 0;

    if (phase === 'deliberating') {
      if (current.activePath.length > 0) {
        recordCognitivePhaseTransition(transitions, current.entityId, 'deliberating', 'moving');
        return {
          entity: withCognitivePhase(current, 'moving', { phaseRemainingSeconds: 0 }),
          leftoverDt: remainingDt,
        };
      }

      const dwellDuration = current.pendingDwellSeconds * deliberationScale;
      recordCognitivePhaseTransition(
        transitions,
        current.entityId,
        'deliberating',
        'performing_dwell',
      );
      current = withCognitivePhase(current, 'performing_dwell', {
        phaseRemainingSeconds: dwellDuration,
      });
      if (dwellDuration > 0 && remainingDt <= TIME_EPSILON_SECONDS) {
        return { entity: current, leftoverDt: 0 };
      }
      continue;
    }

    if (phase === 'performing_dwell') {
      const cooldownDuration = current.pendingCooldownSeconds * deliberationScale;
      recordCognitivePhaseTransition(transitions, current.entityId, 'performing_dwell', 'cooldown');
      current = withCognitivePhase(current, 'cooldown', {
        phaseRemainingSeconds: cooldownDuration,
      });
      if (cooldownDuration > 0 && remainingDt <= TIME_EPSILON_SECONDS) {
        return { entity: current, leftoverDt: 0 };
      }
      continue;
    }

    // phase === 'cooldown'
    const terminalPhase: CognitivePhase = current.requiresExternalTrigger
      ? 'awaiting_trigger'
      : 'idle';
    recordCognitivePhaseTransition(transitions, current.entityId, 'cooldown', terminalPhase);
    return {
      entity: withCognitivePhase(current, terminalPhase),
      leftoverDt: 0,
    };
  }

  return { entity: current, leftoverDt: 0 };
}

function enterPerformingDwell(
  entity: EntitySimulationState,
  leftoverDt: number,
  deliberationScale: number,
  transitions: CognitivePhaseTransitionEvent[],
): PhaseStepOutcome {
  const dwellDuration = entity.pendingDwellSeconds * deliberationScale;
  recordCognitivePhaseTransition(
    transitions,
    entity.entityId,
    entity.cognitivePhase,
    'performing_dwell',
  );
  return {
    entity: withCognitivePhase(entity, 'performing_dwell', {
      phaseRemainingSeconds: dwellDuration,
      activePath: [],
    }),
    leftoverDt,
  };
}

function separationSample(
  entity: EntitySimulationState,
  context: SeparationContext,
): SeparationSample {
  const weight = entity.separationWeight ?? 1;
  if (!context.grid.has(entity.entityId) || !(weight > 0)) {
    return NO_SEPARATION;
  }
  const originX = entity.position[0];
  const originZ = entity.position[2];
  let accX = 0;
  let accZ = 0;
  let hasNeighbor = false;
  for (const otherId of context.grid.query(originX, originZ, SEPARATION_RADIUS_METERS)) {
    if (otherId === entity.entityId) {
      continue;
    }
    const other = context.entities[otherId];
    if (other === undefined || other.spaceId !== entity.spaceId) {
      continue;
    }
    hasNeighbor = true;
    const awayX = originX - other.position[0];
    const awayZ = originZ - other.position[2];
    const apart = Math.hypot(awayX, awayZ);
    if (apart <= ZERO_SEGMENT_EPSILON_METERS) {
      accX += entity.entityId < otherId ? -1 : 1;
    } else {
      accX += awayX / apart;
      accZ += awayZ / apart;
    }
  }
  const accLen = Math.hypot(accX, accZ);
  if (!hasNeighbor || accLen <= ZERO_SEGMENT_EPSILON_METERS) {
    return { dirX: 0, dirZ: 0, hasNeighbor, weight };
  }
  return { dirX: accX / accLen, dirZ: accZ / accLen, hasNeighbor, weight };
}

/** Largest scale in `[0, 1]` that keeps XZ distance to the target from growing past `startDist`. */
function maxOffsetScale(
  walkedX: number,
  walkedZ: number,
  offsetX: number,
  offsetZ: number,
  targetX: number,
  targetZ: number,
  startDist: number,
): number {
  const a = offsetX * offsetX + offsetZ * offsetZ;
  if (a <= ZERO_SEGMENT_EPSILON_METERS) {
    return 0;
  }
  const toTargetX = targetX - walkedX;
  const toTargetZ = targetZ - walkedZ;
  const c = toTargetX * toTargetX + toTargetZ * toTargetZ - startDist * startDist;
  if (c > 1e-9) {
    return 0;
  }
  const b = -2 * (toTargetX * offsetX + toTargetZ * offsetZ);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) {
    return 0;
  }
  const upper = (-b + Math.sqrt(discriminant)) / (2 * a);
  if (!Number.isFinite(upper) || upper <= 0) {
    return 0;
  }
  return upper >= 1 ? 1 : upper;
}

function separationSlide(
  sample: SeparationSample,
  frameDtSeconds: number,
  segDx: number,
  segDz: number,
  walkedX: number,
  walkedZ: number,
  targetX: number,
  targetZ: number,
  startDist: number,
): { readonly x: number; readonly z: number } {
  const cap =
    sample.weight *
    Math.min(
      SEPARATION_METERS_PER_SECOND * frameDtSeconds,
      SEPARATION_REMAINING_FRACTION * startDist,
    );
  if (!(cap > 0)) {
    return { x: 0, z: 0 };
  }
  let offsetX = sample.dirX * cap;
  let offsetZ = sample.dirZ * cap;
  const segLen = Math.hypot(segDx, segDz);
  if (segLen > ZERO_SEGMENT_EPSILON_METERS) {
    const forwardX = segDx / segLen;
    const forwardZ = segDz / segLen;
    const along = offsetX * forwardX + offsetZ * forwardZ;
    if (along < 0) {
      offsetX -= forwardX * along;
      offsetZ -= forwardZ * along;
    } else if (along > 0) {
      const remainAlong = (targetX - walkedX) * forwardX + (targetZ - walkedZ) * forwardZ;
      if (along > remainAlong) {
        const excess = along - Math.max(0, remainAlong);
        offsetX -= forwardX * excess;
        offsetZ -= forwardZ * excess;
      }
    }
  }
  const scale = maxOffsetScale(walkedX, walkedZ, offsetX, offsetZ, targetX, targetZ, startDist);
  return { x: offsetX * scale, z: offsetZ * scale };
}

function commitArrivalAtWaypoint(
  integration: EntityPathIntegrationState,
  target: (typeof integration.path)[number],
  ctx: KinematicsStepContext,
  residualDt: number | undefined,
  entity: EntitySimulationState,
): void {
  integration.pos0 = target.position[0];
  integration.pos1 = target.position[1];
  integration.pos2 = target.position[2];
  integration.currentSpaceId = target.spaceId;
  integration.currentWaypointId = target.waypointId;
  if (residualDt !== undefined) {
    integration.remainingDt = residualDt;
  }
  integration.pathIndex += 1;
  const terminalArrival = integration.pathIndex >= integration.path.length;
  ctx.arrivals.push({
    entityId: integration.entityId,
    waypointId: target.waypointId,
    spaceId: target.spaceId,
    position: [integration.pos0, integration.pos1, integration.pos2],
    terminalArrival,
  });
  if (terminalArrival) {
    recordLocomotionTransition(ctx, entity, 'Arrived', residualDt ?? 0);
  }
}

function steerYawTowardSegment(
  integration: EntityPathIntegrationState,
  dx: number,
  dz: number,
  dt: number,
): void {
  if (integration.yawSpeed > 0 && dt > 0) {
    integration.yaw = stepYawTowards(
      integration.yaw,
      Math.atan2(dx, dz),
      integration.yawSpeed * dt,
    );
  }
}

function presenceAdjustPartialMove(
  integration: EntityPathIntegrationState,
  ctx: KinematicsStepContext,
  dx: number,
  dz: number,
  ratio: number,
  target: (typeof integration.path)[number],
): { readonly snapToTarget: boolean; readonly nextX: number; readonly nextZ: number } {
  const xzRemaining = Math.hypot(dx, dz);
  const walkedX = integration.pos0 + dx * ratio;
  const walkedZ = integration.pos2 + dz * ratio;
  const slide = separationSlide(
    integration.separationSample,
    ctx.separation.frameDtSeconds,
    dx,
    dz,
    walkedX,
    walkedZ,
    target.position[0],
    target.position[2],
    xzRemaining,
  );
  const nextX = walkedX + slide.x;
  const nextZ = walkedZ + slide.z;
  const snapCloseNeighbor =
    xzRemaining <= SEPARATION_SNAP_RADIUS_METERS &&
    integration.separationSample.hasNeighbor &&
    integration.separationSample.weight > 0;
  const landedOnTarget =
    Math.hypot(target.position[0] - nextX, target.position[2] - nextZ) <=
    ZERO_SEGMENT_EPSILON_METERS;
  return { snapToTarget: snapCloseNeighbor || landedOnTarget, nextX, nextZ };
}

function advanceEntityPath(
  entity: EntitySimulationState,
  dtSeconds: number,
  ctx: KinematicsStepContext,
): PhaseStepOutcome {
  if (entity.cognitivePhase !== 'moving') {
    return { entity, leftoverDt: 0 };
  }
  let pathOutcomeEmitted = false;
  if (ctx.interruptedEntityIds?.has(entity.entityId)) {
    recordLocomotionTransition(ctx, entity, 'Interrupted', dtSeconds);
    pathOutcomeEmitted = true;
  }
  if (entity.activePath.length === 0) {
    if (!pathOutcomeEmitted) {
      recordLocomotionTransition(ctx, entity, 'Blocked', dtSeconds);
    }
    return {
      entity: withCognitivePhase(entity, 'idle'),
      leftoverDt: 0,
    };
  }

  const integration: EntityPathIntegrationState = {
    entityId: entity.entityId,
    pos0: entity.position[0],
    pos1: entity.position[1],
    pos2: entity.position[2],
    yaw: entity.yawRadians,
    currentSpaceId: entity.spaceId,
    currentWaypointId: entity.waypointId,
    pathIndex: 0,
    remainingDt: dtSeconds,
    path: entity.activePath,
    speed: entity.walkSpeedMetersPerSec,
    yawSpeed: entity.yawSpeedRadiansPerSec,
    separationSample: separationSample(entity, ctx.separation),
  };

  while (
    integration.pathIndex < integration.path.length &&
    integration.remainingDt > TIME_EPSILON_SECONDS
  ) {
    const target = integration.path[integration.pathIndex];
    if (target === undefined) {
      break;
    }

    const dx = target.position[0] - integration.pos0;
    const dy = target.position[1] - integration.pos1;
    const dz = target.position[2] - integration.pos2;
    const dist = Math.hypot(dx, dy, dz);

    if (dist <= ZERO_SEGMENT_EPSILON_METERS) {
      commitArrivalAtWaypoint(integration, target, ctx, undefined, entity);
      continue;
    }

    if (integration.speed <= 0) {
      if (!pathOutcomeEmitted) {
        recordLocomotionTransition(ctx, entity, 'Blocked', integration.remainingDt);
      }
      return {
        entity: withCognitivePhase({ ...entity, activePath: [] }, 'idle'),
        leftoverDt: 0,
      };
    }

    const timeToArrive = dist / integration.speed;
    const timeSpent = Math.min(integration.remainingDt, timeToArrive);
    steerYawTowardSegment(integration, dx, dz, timeSpent);

    if (timeToArrive <= integration.remainingDt + TIME_EPSILON_SECONDS) {
      commitArrivalAtWaypoint(
        integration,
        target,
        ctx,
        Math.max(0, integration.remainingDt - timeToArrive),
        entity,
      );
      continue;
    }

    const ratio = (integration.speed * timeSpent) / dist;
    const presence = presenceAdjustPartialMove(integration, ctx, dx, dz, ratio, target);
    if (presence.snapToTarget) {
      commitArrivalAtWaypoint(integration, target, ctx, 0, entity);
      continue;
    }
    integration.pos0 = presence.nextX;
    integration.pos1 += dy * ratio;
    integration.pos2 = presence.nextZ;
    integration.remainingDt = 0;
    break;
  }

  if (integration.remainingDt <= TIME_EPSILON_SECONDS) {
    integration.remainingDt = 0;
  }

  const updated: EntitySimulationState = {
    ...entity,
    spaceId: integration.currentSpaceId,
    waypointId: integration.currentWaypointId,
    position: [integration.pos0, integration.pos1, integration.pos2],
    yawRadians: integration.yaw,
    activePath:
      integration.pathIndex === 0
        ? entity.activePath
        : integration.path.slice(integration.pathIndex),
  };

  if (integration.pathIndex >= integration.path.length) {
    return enterPerformingDwell(
      updated,
      integration.remainingDt,
      ctx.deliberationScale,
      ctx.transitions,
    );
  }
  return { entity: updated, leftoverDt: 0 };
}

function stepSingleEntity(
  entity: EntitySimulationState,
  dtSeconds: number,
  deliberationScale: number,
  arrivals: WaypointArrivalEvent[],
  transitions: CognitivePhaseTransitionEvent[],
  locomotionTransitions: LocomotionTransitionEvent[],
  interruptedEntityIds: ReadonlySet<string> | undefined,
  separation: SeparationContext,
): EntitySimulationState {
  let current = entity;
  let remainingDt = dtSeconds;
  let guard = 6;

  while (guard > 0) {
    guard -= 1;
    const phase = current.cognitivePhase;

    if (phase === 'moving') {
      if (remainingDt <= TIME_EPSILON_SECONDS && current.activePath.length > 0) {
        break;
      }
      const motion = advanceEntityPath(current, remainingDt, {
        deliberationScale,
        separation,
        arrivals,
        transitions,
        locomotionTransitions,
        ...(interruptedEntityIds !== undefined ? { interruptedEntityIds } : {}),
      });
      current = motion.entity;
      remainingDt = motion.leftoverDt;
      if (
        remainingDt <= TIME_EPSILON_SECONDS &&
        (current.cognitivePhase !== 'performing_dwell' || current.phaseRemainingSeconds > 0)
      ) {
        break;
      }
      continue;
    }

    if (phase === 'deliberating' || phase === 'performing_dwell' || phase === 'cooldown') {
      if (remainingDt <= TIME_EPSILON_SECONDS && current.phaseRemainingSeconds > 0) {
        break;
      }
      const timed = advanceTimedCognitivePhases(
        current,
        remainingDt,
        deliberationScale,
        transitions,
      );
      current = timed.entity;
      remainingDt = timed.leftoverDt;
      if (remainingDt <= TIME_EPSILON_SECONDS && current.cognitivePhase !== 'moving') {
        break;
      }
      continue;
    }

    break;
  }

  return current;
}

/**
 * Steps continuous 60Hz spatial kinematics and human-paced cognitive timers by `dtSeconds`.
 * Rejects negative or non-finite `dtSeconds` with `RangeError`; with an active direct body it
 * also rejects steps above one second when a direct body has steer or portal lockout. Split longer
 * direct advances into multiple calls. Returns the input state unchanged when `dtSeconds === 0`
 * or paused.
 * `spaceKinds` omitted treats every entity as embodied. `off_stage_region` entities
 * still follow paths and are left out of separation.
 */
export function stepKinematics(
  state: WorldState,
  dtSeconds: number,
  spaceKinds?: ReadonlyMap<string, SpaceKind> | undefined,
  options?: StepKinematicsOptions,
): KinematicsStepResult {
  if (!Number.isFinite(dtSeconds) || dtSeconds < 0) {
    throw new RangeError(
      `dtSeconds must be a non-negative finite number, received: ${String(dtSeconds)}`,
    );
  }
  if (dtSeconds === 0 || state.paused) {
    return {
      state,
      arrivals: [],
      cognitiveTransitions: [],
      locomotionTransitions: [],
    };
  }

  const interruptedEntityIds = options?.interruptedEntityIds;
  const sortedEntityIds = Object.keys(state.entities).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const nextEntities: Record<string, EntitySimulationState> = {};
  const arrivals: WaypointArrivalEvent[] = [];
  const cognitiveTransitions: CognitivePhaseTransitionEvent[] = [];
  const locomotionTransitions: LocomotionTransitionEvent[] = [];
  const deliberationScale = state.pacingConfig.deliberationScale;
  const hashedBodies: EmbodiedHashBody[] = [];
  for (const id of sortedEntityIds) {
    const entity = state.entities[id];
    if (entity === undefined) {
      continue;
    }
    hashedBodies.push({
      entityId: id,
      spaceId: entity.spaceId,
      x: entity.position[0],
      z: entity.position[2],
    });
  }
  const separation: SeparationContext = {
    grid: insertEmbodiedBodies(hashedBodies, spaceKinds),
    entities: state.entities,
    frameDtSeconds: dtSeconds,
  };

  for (const id of sortedEntityIds) {
    const original = state.entities[id];
    if (original === undefined) {
      continue;
    }
    nextEntities[id] = stepSingleEntity(
      original,
      dtSeconds,
      deliberationScale,
      arrivals,
      cognitiveTransitions,
      locomotionTransitions,
      interruptedEntityIds,
      separation,
    );
  }

  const waypointState: WorldState = {
    ...state,
    entities: nextEntities,
  };
  const directResult = stepDirectLocomotion(
    waypointState,
    dtSeconds,
    options?.directGeometry ?? EMPTY_DIRECT_GEOMETRY,
    spaceKinds,
    options?.portalLinks,
  );

  return {
    state: {
      ...state,
      elapsedSimulationSeconds: state.elapsedSimulationSeconds + dtSeconds,
      entities: directResult.entities,
    },
    arrivals,
    cognitiveTransitions,
    locomotionTransitions,
    ...(directResult.directSteps.length > 0 ? { directSteps: directResult.directSteps } : {}),
    ...(directResult.portalCrossings.length > 0
      ? { portalCrossings: directResult.portalCrossings }
      : {}),
    ...(directResult.portalCrossingRefusals.length > 0
      ? { portalCrossingRefusals: directResult.portalCrossingRefusals }
      : {}),
  };
}
