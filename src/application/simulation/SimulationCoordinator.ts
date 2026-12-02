/**
 * SimulationCoordinator (`src/application/simulation/SimulationCoordinator.ts`).
 *
 * Application-layer use-case coordinator that wires `EpochModuleRegistry`,
 * continuous 60Hz `stepKinematics(dt)`, pure `applyWorldEffects`, the anti-thundering-herd
 * round-robin `pulseCognitiveScheduler`, Dual-Ledger `CivilizationLegacyState` inheritance/export,
 * structured `SessionTelemetryPort` logging, and multi-session `SaveSlotRepositoryPort` persistence.
 *
 * Depends strictly inward on `src/domain/index.js`.
 */
import {
  applyWorldEffects,
  type CharacterBlueprint,
  type CivilizationLegacyState,
  civilizationLegacyFromRecordedScars,
  createInitialWorldState,
  decodeWorldStateSnapshot,
  DEFAULT_GAMEPLAY_PACING_CONFIG,
  encodeWorldState,
  type EntitySimulationState,
  type EpochModuleRegistry,
  type InheritedScar,
  type KinematicsStepResult,
  type DirectGeometry,
  type DirectGroundPoint,
  type StepKinematicsOptions,
  legacyStateToRecord,
  type LegacyDriveClampNote,
  type LineageMutation,
  parseLegacyState,
  type PendingStimulus,
  planWaypointPath,
  isEntitySnappedToWaypoint,
  resolveWaypointReplanAnchor,
  waypointRegistryTarget,
  withLivePositionOnFirstHop,
  type PortalGate,
  type PortalState,
  type PropSimulationState,
  type SaveSlotEnvelope,
  type SaveSlotRepositoryPort,
  resolveRuntimeLegacyCharacterBlueprints,
  SeededRandom,
  type SessionTelemetryPort,
  type SimulationPacingConfig,
  SimulationPacingConfigSchema,
  type SpaceKind,
  type SpaceNodeBlueprint,
  type StateSliceRegistry,
  StateSliceStore,
  stepKinematics,
  truncatePathAtClosedPortals,
  type TelemetryClock,
  type TelemetryLevel,
  type WorldEffect,
  type WorldEffectReducerResult,
  type WorldState,
} from '../../domain/index.js';

export const MAX_FRAME_DT_SECONDS = 0.25 as const;
export const FIXED_SIMULATION_STEP_SECONDS = 1 / 60;
export const MAX_CATCHUP_STEPS_PER_FRAME = Math.round(
  MAX_FRAME_DT_SECONDS / FIXED_SIMULATION_STEP_SECONDS,
);

/** Documented order of `SimulationCoordinator.tick` phases (one list entry per display-frame `tick`). */
export const SIMULATION_TICK_PHASES = [
  'validate_frame_dt',
  'snapshot_poses_before_kinematics',
  'accumulate_wall_time',
  'kinematic_substeps',
  'cognitive_pulse',
  'snapshot_poses_after_kinematics',
  'compute_alpha',
] as const;

export type SimulationTickPhase = (typeof SIMULATION_TICK_PHASES)[number];

export interface EntityPoseSnapshot {
  readonly position: readonly [number, number, number];
  readonly yawRadians: number;
}

export type TickPoseSnapshot = Readonly<Record<string, EntityPoseSnapshot>>;

export interface SimulationTickResult {
  readonly state: WorldState;
  readonly kinematicsSteps: number;
  readonly arrivals: ReadonlyArray<KinematicsStepResult['arrivals'][number]>;
  readonly cognitiveTransitions: ReadonlyArray<
    KinematicsStepResult['cognitiveTransitions'][number]
  >;
  readonly cognitivePulse: CognitivePulseResult;
  readonly alpha: number;
  readonly fromPoses: TickPoseSnapshot;
  readonly toPoses: TickPoseSnapshot;
  readonly teleportEntityIds: ReadonlyArray<string>;
  readonly portalCrossings?: NonNullable<KinematicsStepResult['portalCrossings']>;
  readonly portalCrossingRefusals?: NonNullable<KinematicsStepResult['portalCrossingRefusals']>;
}

const WORLD_STATE_SNAPSHOT_KEY = '__upliftWorldStateSnapshot' as const;
const CUSTOM_SLICES_SNAPSHOT_KEY = '__upliftCustomSlicesSnapshot' as const;
const CUSTOM_SLICE_VERSIONS_KEY = '__upliftCustomSliceVersions' as const;

export interface SimulationCoordinatorOptions {
  readonly epochId: string;
  readonly registry: EpochModuleRegistry;
  readonly telemetry: SessionTelemetryPort;
  readonly saveRepository: SaveSlotRepositoryPort;
  readonly clock: TelemetryClock;
  readonly rng?: SeededRandom | undefined;
  readonly pacingConfig?: SimulationPacingConfig | undefined;
  readonly legacyState?: CivilizationLegacyState | undefined;
  readonly stateSliceRegistry?: StateSliceRegistry | undefined;
}

export interface DispatchEffectsOptions {
  readonly actorId?: string | undefined;
  readonly acteeId?: string | undefined;
  readonly action?: string | undefined;
  readonly category?: string | undefined;
  readonly level?: TelemetryLevel | undefined;
  readonly advanceTick?: boolean | undefined;
  readonly message?: string | undefined;
}

export interface CognitivePulseOptions {
  readonly maxEvaluationsOverride?: number | undefined;
}

export interface ConsumedStimulusRecord {
  readonly entityId: string;
  readonly stimulus: PendingStimulus;
}

export type WaypointMoveRequestStatus =
  | 'path'
  | 'already_there'
  | 'blocked'
  | 'unknown_waypoint'
  | 'unknown_entity'
  | 'paused'
  | 'zero_speed'
  | 'direct_body';

export type PortalStateRequestStatus = 'updated' | 'unknown_prop' | 'paused';

export interface CognitivePulseResult {
  readonly state: WorldState;
  readonly promotedEntityIds: ReadonlyArray<string>;
  readonly consumedStimuli: ReadonlyArray<ConsumedStimulusRecord>;
}

function buildInitialEntities(
  registry: EpochModuleRegistry,
  characters: ReadonlyArray<CharacterBlueprint>,
): Record<string, EntitySimulationState> {
  const entities: Record<string, EntitySimulationState> = {};
  for (const char of characters) {
    const wpEntry = registry.getWaypoint(char.startingWaypointId);
    entities[char.id] = {
      entityId: char.id,
      lineageId: char.lineageId,
      spaceId: char.startingSpaceId,
      waypointId: char.startingWaypointId,
      position: [...wpEntry.waypoint.position],
      yawRadians: 0,
      walkSpeedMetersPerSec: char.walkSpeedMetersPerSec,
      yawSpeedRadiansPerSec: char.yawSpeedRadiansPerSec,
      cognitivePhase: 'idle',
      phaseRemainingSeconds: 0,
      pendingDwellSeconds: 0,
      pendingCooldownSeconds: 0,
      requiresExternalTrigger: false,
      activePath: [],
      drives: { ...char.drives },
      emergencyVice: char.emergencyVice,
      inertiaPillars: char.inertiaPillars.map((p) => ({ ...p })),
      pendingStimuli: [],
      separationWeight: char.separationWeight ?? 1,
      ...(char.locomotionMode === 'direct' ? { locomotionMode: 'direct' as const } : {}),
    };
  }
  return entities;
}

/**
 * The locomotion mode is authored, so a loaded world takes it from the registry for every
 * authored character; an entity with no blueprint keeps what it was saved with. The base
 * registry characters are the right source because legacy resolution changes drives only.
 * A body that loads as a waypoint body keeps no direct steer, turn or lockout.
 */
function reconcileLocomotionModes(
  entities: Readonly<Record<string, EntitySimulationState>>,
  characters: ReadonlyArray<CharacterBlueprint>,
): Record<string, EntitySimulationState> {
  const direct = new Set(
    characters.filter((char) => char.locomotionMode === 'direct').map((char) => char.id),
  );
  const authored = new Set(characters.map((char) => char.id));
  const next: Record<string, EntitySimulationState> = {};
  for (const [id, entity] of Object.entries(entities)) {
    if (!authored.has(id)) {
      next[id] = entity;
    } else if (direct.has(id)) {
      // A body that becomes direct on load drops its waypoint path, which it can no longer follow.
      next[id] =
        entity.locomotionMode === 'direct'
          ? entity
          : { ...entity, locomotionMode: 'direct', activePath: [] };
    } else {
      const {
        locomotionMode: _mode,
        directSteer: _steer,
        directTurn: _turn,
        portalHopCooldownSeconds: _lockout,
        ...waypointBody
      } = entity;
      void _mode;
      void _steer;
      void _turn;
      void _lockout;
      next[id] = waypointBody;
    }
  }
  return next;
}

function freezeLegacyClampNotes(
  notes: ReadonlyArray<LegacyDriveClampNote>,
): ReadonlyArray<LegacyDriveClampNote> {
  return Object.freeze(notes.map((note) => Object.freeze({ ...note })));
}

function buildInitialProps(registry: EpochModuleRegistry): Record<string, PropSimulationState> {
  const props: Record<string, PropSimulationState> = {};
  for (const prop of registry.getAllProps()) {
    props[prop.id] = {
      propId: prop.id,
      spaceId: prop.spaceId,
      waypointId: prop.waypointId,
      state: structuredClone(prop.initialState),
      ...(prop.portalState !== undefined ? { portalState: prop.portalState } : {}),
    };
  }
  return props;
}

interface PortalEdge {
  readonly propId: string;
  readonly nearWaypointId: string;
  readonly farWaypointId: string;
}

function portalEdgesFromRegistry(registry: EpochModuleRegistry): readonly PortalEdge[] {
  const edges: PortalEdge[] = [];
  for (const prop of registry.getAllProps()) {
    const farWaypointId = prop.portalTargetWaypointId;
    if (prop.portalTargetSpaceId === undefined || farWaypointId === undefined) {
      continue;
    }
    edges.push({
      propId: prop.id,
      nearWaypointId: prop.waypointId,
      farWaypointId,
    });
  }
  return edges;
}

function truncateEntityPaths(state: WorldState, portals: ReadonlyArray<PortalGate>): WorldState {
  let changed = false;
  const entities: Record<string, EntitySimulationState> = {};
  for (const [entityId, entity] of Object.entries(state.entities)) {
    if (entity === undefined || entity.activePath.length === 0) {
      if (entity !== undefined) {
        entities[entityId] = entity;
      }
      continue;
    }
    const truncated = truncatePathAtClosedPortals(entity.waypointId, entity.activePath, portals);
    if (truncated === entity.activePath) {
      entities[entityId] = entity;
      continue;
    }
    changed = true;
    entities[entityId] = { ...entity, activePath: truncated };
  }
  if (!changed) {
    return state;
  }
  return { ...state, entities };
}

function inferEffectTelemetryCategory(effects: ReadonlyArray<WorldEffect>): string {
  for (const effect of effects) {
    switch (effect.type) {
      case 'trigger_emergency':
      case 'compound_emergency_vices':
      case 'resolve_emergency':
        return 'emergency';
      case 'advance_orbital_pass':
      case 'spend_orbital_delta':
        return 'orbital';
      case 'record_legacy_scar':
        return 'legacy';
      default:
        break;
    }
  }
  return 'simulation';
}

export class SimulationCoordinator {
  private readonly registry: EpochModuleRegistry;
  private readonly primaryPackIdentity: {
    readonly epochId: string;
    readonly packId: string;
    readonly packVersion: number;
  };
  private readonly stateSliceRegistry: StateSliceRegistry | undefined;
  private readonly telemetry: SessionTelemetryPort;
  private readonly saveRepository: SaveSlotRepositoryPort;
  private readonly clock: TelemetryClock;
  private rng: SeededRandom;
  private resolvedCharacters: ReadonlyArray<CharacterBlueprint>;
  private legacyClampNotes: ReadonlyArray<LegacyDriveClampNote>;
  private inheritedLegacyState: CivilizationLegacyState | undefined;
  private state: WorldState;
  private readonly spaces: ReadonlyArray<SpaceNodeBlueprint>;
  private readonly spaceKinds: ReadonlyMap<string, SpaceKind>;
  private readonly portalEdges: readonly PortalEdge[];
  private directGeometry: DirectGeometry = new Map();
  private portalLinks: NonNullable<StepKinematicsOptions['portalLinks']> = [];
  private fixedStepAccumulatorSeconds = 0;
  private readonly pendingLocomotionInterrupts = new Set<string>();

  public constructor(options: SimulationCoordinatorOptions) {
    const trimmedEpochId = options.epochId.trim();
    if (trimmedEpochId.length === 0) {
      throw new Error('SimulationCoordinator requires a non-empty epochId');
    }
    const primaryPackIdentity = options.registry.getPrimaryPackIdentity();
    if (primaryPackIdentity === undefined) {
      throw new Error('SimulationCoordinator requires a registry bound to a primary pack');
    }
    if (primaryPackIdentity.epochId !== trimmedEpochId) {
      throw new Error('SimulationCoordinator epochId differs from its primary pack epochId');
    }

    this.registry = options.registry;
    this.primaryPackIdentity = primaryPackIdentity;
    this.stateSliceRegistry = options.stateSliceRegistry;
    this.spaces = this.registry.getAllSpaces();
    const spaceKinds = new Map<string, SpaceKind>();
    for (const space of this.spaces) {
      spaceKinds.set(space.id, space.kind);
    }
    this.spaceKinds = spaceKinds;
    this.portalEdges = portalEdgesFromRegistry(this.registry);
    this.telemetry = options.telemetry;
    this.saveRepository = options.saveRepository;
    this.clock = options.clock;
    this.rng = options.rng ?? new SeededRandom(1);
    this.inheritedLegacyState = options.legacyState;

    const baseCharacters = this.registry.getAllCharacters();
    const initialResolution =
      options.legacyState !== undefined
        ? resolveRuntimeLegacyCharacterBlueprints(baseCharacters, options.legacyState)
        : { characters: [...baseCharacters], clampNotes: [] };
    this.resolvedCharacters = initialResolution.characters;
    this.legacyClampNotes = freezeLegacyClampNotes(initialResolution.clampNotes);

    const entities = buildInitialEntities(this.registry, this.resolvedCharacters);
    const props = buildInitialProps(this.registry);
    const orbitalBlueprint = this.registry.getOrbitalPass();

    this.state = createInitialWorldState({
      epochId: trimmedEpochId,
      entities,
      props,
      pacingConfig: options.pacingConfig ?? DEFAULT_GAMEPLAY_PACING_CONFIG,
      maxOrbitalDelta: orbitalBlueprint?.maxDelta ?? 100,
      stateSlices: StateSliceStore.fromSnapshot({}, this.stateSliceRegistry),
    });
    this.recordLegacyClampWarnings(
      this.legacyClampNotes,
      'startup',
      this.state.epochId,
      this.state.worldTick,
    );
  }

  public getWorldState(): WorldState {
    return this.state;
  }

  public setDirectGeometry(geometry: {
    readonly spaces: DirectGeometry;
    readonly portalSides: ReadonlyArray<{
      readonly propId: string;
      readonly spaceId: string;
      readonly crossing: DirectGroundPoint;
    }>;
    /** Stage props the geometry builder could not resolve; each is recorded as a warning. */
    readonly shapeWarnings?: ReadonlyArray<{
      readonly stageId: string;
      readonly propId: string;
      readonly kitbashId: string;
    }>;
  }): void {
    const links: Array<NonNullable<StepKinematicsOptions['portalLinks']>[number]> = [];
    const warnings: Array<{ propId: string; spaceId: string; reason: string }> = [];
    for (const edge of [...this.portalEdges].sort((a, b) =>
      a.propId < b.propId ? -1 : a.propId > b.propId ? 1 : 0,
    )) {
      const near = waypointRegistryTarget(this.spaces, edge.nearWaypointId);
      const far = waypointRegistryTarget(this.spaces, edge.farWaypointId);
      if (near === undefined || far === undefined) continue;
      if (near.spaceId === far.spaceId) {
        warnings.push({ propId: edge.propId, spaceId: near.spaceId, reason: 'same_space_link' });
        continue;
      }
      const sides = [near, far].map((target) => {
        const direction = geometry.portalSides.find(
          (side) => side.propId === edge.propId && side.spaceId === target.spaceId,
        )?.crossing;
        const length = direction === undefined ? 0 : Math.hypot(...direction);
        const crossing: DirectGroundPoint | undefined =
          direction !== undefined && Number.isFinite(length) && length > 0
            ? [direction[0] / length, direction[1] / length]
            : undefined;
        if (crossing === undefined)
          warnings.push({
            propId: edge.propId,
            spaceId: target.spaceId,
            reason: 'missing_crossing_direction',
          });
        return {
          spaceId: target.spaceId,
          waypointId: target.waypointId,
          position: target.position,
          ...(crossing === undefined ? {} : { crossing }),
        };
      });
      const first = sides[0];
      const second = sides[1];
      if (first !== undefined && second !== undefined)
        links.push({ propId: edge.propId, sides: [first, second] });
    }
    for (const miss of geometry.shapeWarnings ?? []) {
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        category: 'kinematics',
        level: 'warn',
        actorId: miss.propId,
        action: 'direct_geometry_warning',
        inputs: { ...miss, reason: 'missing_shape' },
        message: `Prop '${miss.propId}' on stage '${miss.stageId}' has no footprint: shape '${miss.kitbashId}' is unresolved`,
      });
    }
    for (const warning of warnings) {
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        category: 'kinematics',
        level: 'warn',
        actorId: warning.propId,
        action: 'direct_geometry_warning',
        inputs: warning,
        message: `Portal '${warning.propId}' in '${warning.spaceId}': ${warning.reason}`,
      });
    }
    this.directGeometry = geometry.spaces;
    this.portalLinks = links;
  }

  private portalGates(): readonly PortalGate[] {
    const gates: PortalGate[] = [];
    for (const edge of this.portalEdges) {
      const prop = this.state.props[edge.propId];
      gates.push({
        nearWaypointId: edge.nearWaypointId,
        farWaypointId: edge.farWaypointId,
        ...(prop?.portalState !== undefined ? { portalState: prop.portalState } : {}),
      });
    }
    return gates;
  }

  public getRegistry(): EpochModuleRegistry {
    return this.registry;
  }

  public getResolvedCharacters(): ReadonlyArray<CharacterBlueprint> {
    return this.resolvedCharacters;
  }

  public getLegacyClampNotes(): ReadonlyArray<LegacyDriveClampNote> {
    return this.legacyClampNotes;
  }

  private recordLegacyClampWarnings(
    notes: ReadonlyArray<LegacyDriveClampNote>,
    resolutionPhase: 'startup' | 'load',
    epochId: string,
    worldTick: number,
    slotId?: string,
  ): void {
    for (const note of notes) {
      try {
        this.telemetry.record({
          epochId,
          worldTick,
          level: 'warn',
          category: 'legacy',
          actorId: note.characterId,
          action: 'legacy_drive_clamped',
          inputs: {
            ...note,
            resolutionPhase,
            ...(slotId !== undefined ? { slotId } : {}),
          },
          message: `Resolved legacy blueprint drive '${note.driveKey}' for character '${note.characterId}' from ${String(note.unclampedValue)} to ${String(note.clampedValue)} during ${resolutionPhase}`,
        });
      } catch {
        // The immutable note remains available, and later warnings are attempted.
      }
    }
  }

  public getRng(): SeededRandom {
    return this.rng;
  }

  public setPaused(paused: boolean): WorldState {
    if (this.state.paused === paused) {
      return this.state;
    }
    this.state = {
      ...this.state,
      paused,
    };
    this.telemetry.record({
      epochId: this.state.epochId,
      worldTick: this.state.worldTick,
      level: 'info',
      category: 'simulation',
      actorId: 'system',
      action: paused ? 'pause_simulation' : 'resume_simulation',
      message: paused ? 'Simulation paused (Debug Mode)' : 'Simulation resumed from pause',
    });
    return this.state;
  }

  public setPacingConfig(pacingConfig: SimulationPacingConfig): WorldState {
    const validated = Object.freeze({
      ...SimulationPacingConfigSchema.parse(pacingConfig),
    });
    this.state = {
      ...this.state,
      pacingConfig: validated,
    };
    return this.state;
  }

  private snapshotEntityPoses(state: WorldState): TickPoseSnapshot {
    const poses: Record<string, EntityPoseSnapshot> = {};
    for (const [entityId, entity] of Object.entries(state.entities)) {
      if (entity === undefined) {
        continue;
      }
      poses[entityId] = {
        position: [entity.position[0], entity.position[1], entity.position[2]],
        yawRadians: entity.yawRadians,
      };
    }
    return poses;
  }

  private maxCatchupStepsForFrame(): number {
    if (this.state.pacingConfig.allowUnclampedFrameDt) {
      return Math.ceil(2 / FIXED_SIMULATION_STEP_SECONDS);
    }
    return MAX_CATCHUP_STEPS_PER_FRAME;
  }

  private runKinematicsIntegration(dtSeconds: number): KinematicsStepResult {
    this.state = truncateEntityPaths(this.state, this.portalGates());
    const interruptedEntityIds =
      this.pendingLocomotionInterrupts.size > 0
        ? new Set(this.pendingLocomotionInterrupts)
        : undefined;
    this.pendingLocomotionInterrupts.clear();
    const result = stepKinematics(this.state, dtSeconds, this.spaceKinds, {
      directGeometry: this.directGeometry,
      portalLinks: this.portalLinks,
      ...(interruptedEntityIds !== undefined ? { interruptedEntityIds } : {}),
    });
    this.state = result.state;

    for (const event of result.portalCrossings ?? []) {
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        category: 'kinematics',
        level: 'info',
        actorId: event.entityId,
        action: 'portal_crossing',
        inputs: { ...event, outcome: 'crossed' },
        message: `Entity '${event.entityId}' crossed '${event.propId}' from '${event.fromSpaceId}' to '${event.toSpaceId}'`,
      });
    }
    for (const event of result.portalCrossingRefusals ?? []) {
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        category: 'kinematics',
        level: 'info',
        actorId: event.entityId,
        action: 'portal_crossing',
        inputs: { ...event, outcome: 'landing_blocked' },
        message: `Entity '${event.entityId}' could not land through '${event.propId}'`,
      });
    }

    for (const arrival of result.arrivals) {
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        level: 'info',
        category: 'kinematics',
        actorId: arrival.entityId,
        action: 'waypoint_arrival',
        inputs: {
          spaceId: arrival.spaceId,
          waypointId: arrival.waypointId,
          position: [...arrival.position],
        },
        message: `Entity '${arrival.entityId}' arrived at waypoint '${arrival.waypointId}' in '${arrival.spaceId}'`,
      });
    }

    for (const transition of result.cognitiveTransitions) {
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        level: 'info',
        category: 'cognitive',
        actorId: transition.entityId,
        action: 'cognitive_phase_transition',
        inputs: {
          fromPhase: transition.fromPhase,
          toPhase: transition.toPhase,
        },
        message: `Entity '${transition.entityId}' transitioned from '${transition.fromPhase}' to '${transition.toPhase}'`,
      });
    }

    for (const locomotion of result.locomotionTransitions) {
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        level: 'info',
        category: 'kinematics',
        actorId: locomotion.entityId,
        action: 'locomotion_transition',
        inputs: {
          outcome: locomotion.outcome,
          residualDtSeconds: locomotion.residualDtSeconds,
          ...(locomotion.behaviourId !== undefined ? { behaviourId: locomotion.behaviourId } : {}),
        },
        message: `Entity '${locomotion.entityId}' locomotion outcome '${locomotion.outcome}'`,
      });
    }

    return result;
  }

  /**
   * Steps 60Hz continuous spatial kinematics and cognitive phase timers.
   *
   * Legacy single-pass integration. Prefer `tick` for display-frame stepping.
   *
   * - Rejects negative or non-finite `dtSeconds` with `RangeError`.
   * - Clamps `dtSeconds` to `MAX_FRAME_DT_SECONDS` (`0.25s`) when `allowUnclampedFrameDt === false`,
   *   emitting a `'warn'` telemetry event.
   * - Freezes completely when `state.paused === true`.
   * - Truncates active paths at closed or barred portals once, before kinematics.
   */
  public stepFrame(dtSeconds: number): KinematicsStepResult {
    if (!Number.isFinite(dtSeconds) || dtSeconds < 0) {
      throw new RangeError(
        `stepFrame requires a finite non-negative dtSeconds, received ${String(dtSeconds)}`,
      );
    }

    if (this.state.paused || dtSeconds === 0) {
      return {
        state: this.state,
        arrivals: [],
        cognitiveTransitions: [],
        locomotionTransitions: [],
      };
    }

    let effectiveDt = dtSeconds;
    if (!this.state.pacingConfig.allowUnclampedFrameDt && dtSeconds > MAX_FRAME_DT_SECONDS) {
      effectiveDt = MAX_FRAME_DT_SECONDS;
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        level: 'warn',
        category: 'simulation',
        actorId: 'system',
        action: 'clamp_frame_dt',
        inputs: {
          requestedDtSeconds: dtSeconds,
          clampedDtSeconds: MAX_FRAME_DT_SECONDS,
        },
        message: `Clamped frame dtSeconds from ${String(dtSeconds)}s to ${String(MAX_FRAME_DT_SECONDS)}s`,
      });
    }

    return this.runKinematicsIntegration(effectiveDt);
  }

  /**
   * Fixed-step simulation tick: accumulate wall time, run capped 1/60 s kinematic substeps,
   * then one cognitive pulse per display frame.
   */
  public tick(frameDtSeconds: number): SimulationTickResult {
    if (!Number.isFinite(frameDtSeconds) || frameDtSeconds < 0) {
      throw new RangeError(
        `tick requires a finite non-negative frameDtSeconds, received ${String(frameDtSeconds)}`,
      );
    }

    const fromPoses = this.snapshotEntityPoses(this.state);
    const arrivals: Array<KinematicsStepResult['arrivals'][number]> = [];
    const cognitiveTransitions: Array<KinematicsStepResult['cognitiveTransitions'][number]> = [];
    const teleportEntityIds = new Set<string>();
    const portalCrossings: Array<NonNullable<KinematicsStepResult['portalCrossings']>[number]> = [];
    const portalCrossingRefusals: Array<
      NonNullable<KinematicsStepResult['portalCrossingRefusals']>[number]
    > = [];
    let kinematicsSteps = 0;

    if (!this.state.paused && frameDtSeconds > 0) {
      this.fixedStepAccumulatorSeconds += frameDtSeconds;
      const catchupCap = this.maxCatchupStepsForFrame();
      while (
        this.fixedStepAccumulatorSeconds >= FIXED_SIMULATION_STEP_SECONDS &&
        kinematicsSteps < catchupCap
      ) {
        this.fixedStepAccumulatorSeconds -= FIXED_SIMULATION_STEP_SECONDS;
        const spaceBeforeSubstep = new Map<string, string>();
        for (const arrivalEntityId of Object.keys(this.state.entities)) {
          const entity = this.state.entities[arrivalEntityId];
          if (entity !== undefined) {
            spaceBeforeSubstep.set(arrivalEntityId, entity.spaceId);
          }
        }
        const substep = this.runKinematicsIntegration(FIXED_SIMULATION_STEP_SECONDS);
        portalCrossings.push(...(substep.portalCrossings ?? []));
        for (const crossing of substep.portalCrossings ?? []) {
          for (let index = portalCrossingRefusals.length - 1; index >= 0; index -= 1) {
            const refusal = portalCrossingRefusals[index];
            if (refusal?.entityId === crossing.entityId && refusal.propId === crossing.propId)
              portalCrossingRefusals.splice(index, 1);
          }
        }
        portalCrossingRefusals.push(...(substep.portalCrossingRefusals ?? []));
        for (const crossing of substep.portalCrossings ?? [])
          teleportEntityIds.add(crossing.entityId);
        kinematicsSteps += 1;
        for (const arrival of substep.arrivals) {
          arrivals.push(arrival);
          const beforeSpaceId = spaceBeforeSubstep.get(arrival.entityId);
          if (beforeSpaceId !== undefined && beforeSpaceId !== arrival.spaceId) {
            teleportEntityIds.add(arrival.entityId);
          }
        }
        for (const transition of substep.cognitiveTransitions) {
          cognitiveTransitions.push(transition);
        }
      }
    }

    const cognitivePulse = this.pulseCognitiveScheduler();
    const toPoses = this.snapshotEntityPoses(this.state);
    const alpha =
      this.state.paused || frameDtSeconds === 0
        ? 0
        : Math.min(
            1,
            Math.max(0, this.fixedStepAccumulatorSeconds / FIXED_SIMULATION_STEP_SECONDS),
          );

    return {
      state: this.state,
      kinematicsSteps,
      arrivals,
      cognitiveTransitions,
      cognitivePulse,
      alpha,
      fromPoses,
      toPoses,
      teleportEntityIds: [...teleportEntityIds],
      ...(portalCrossings.length > 0 ? { portalCrossings } : {}),
      ...(portalCrossingRefusals.length > 0 ? { portalCrossingRefusals } : {}),
    };
  }

  /**
   * Plans a portal-gated waypoint path and dispatches only `move_entity_to_waypoint`
   * when a route exists. A deliberating entity keeps that phase. Failure and pause
   * leave `WorldState` unchanged.
   */
  public requestWaypointMove(
    entityId: string,
    destinationWaypointId: string,
  ): WaypointMoveRequestStatus {
    if (this.state.paused) {
      return 'paused';
    }
    const entity = this.state.entities[entityId];
    if (entity === undefined) {
      return 'unknown_entity';
    }
    if (entity.locomotionMode === 'direct') {
      return 'direct_body';
    }
    if (!(entity.walkSpeedMetersPerSec > 0)) {
      return 'zero_speed';
    }
    const anchorWaypointId = resolveWaypointReplanAnchor(
      this.spaces,
      entity.spaceId,
      entity.waypointId,
      entity.position,
    );
    const plan = planWaypointPath(
      this.spaces,
      this.portalGates(),
      anchorWaypointId,
      destinationWaypointId,
    );
    if (plan.status === 'already_there') {
      if (
        isEntitySnappedToWaypoint(
          this.spaces,
          entity.spaceId,
          destinationWaypointId,
          entity.position,
        )
      ) {
        return 'already_there';
      }
      const hop = waypointRegistryTarget(this.spaces, destinationWaypointId);
      if (hop === undefined) {
        return 'unknown_waypoint';
      }
      const singleHop = withLivePositionOnFirstHop([hop], entity.position);
      this.dispatchEffects([
        {
          type: 'move_entity_to_waypoint',
          entityId,
          path: [...singleHop],
        },
      ]);
      return 'path';
    }
    if (plan.status !== 'path') {
      return plan.status;
    }
    const snappedAtWaypoint = isEntitySnappedToWaypoint(
      this.spaces,
      entity.spaceId,
      entity.waypointId,
      entity.position,
    );
    const path =
      snappedAtWaypoint && anchorWaypointId === entity.waypointId
        ? plan.path
        : withLivePositionOnFirstHop(plan.path, entity.position);
    this.dispatchEffects([
      {
        type: 'move_entity_to_waypoint',
        entityId,
        path: [...path],
      },
    ]);
    return 'path';
  }

  /**
   * Dispatches the existing `update_prop_state` effect. An unknown prop or a pause
   * leaves `WorldState` unchanged.
   */
  public requestSetPortalState(propId: string, portalState: PortalState): PortalStateRequestStatus {
    if (this.state.paused) {
      return 'paused';
    }
    if (this.state.props[propId] === undefined) {
      return 'unknown_prop';
    }
    this.dispatchEffects([
      {
        type: 'update_prop_state',
        propId,
        patch: {},
        portalState,
      },
    ]);
    return 'updated';
  }

  /**
   * Applies discrete `WorldEffect` commands via the pure reducer and records telemetry.
   * Continuous time may be frozen while discrete effects still reduce.
   */
  public dispatchEffects(
    effects: ReadonlyArray<WorldEffect>,
    options?: DispatchEffectsOptions,
  ): WorldEffectReducerResult {
    if (effects.length === 0) {
      return {
        state: this.state,
        appliedEffects: [],
        rejectedEffects: [],
      };
    }

    for (const effect of effects) {
      if (effect.type !== 'move_entity_to_waypoint') {
        continue;
      }
      const before = this.state.entities[effect.entityId];
      // A path for a direct body is rejected, so it must not mark an interrupt either.
      if (
        before !== undefined &&
        before.locomotionMode !== 'direct' &&
        before.cognitivePhase === 'moving' &&
        before.activePath.length > 0
      ) {
        this.pendingLocomotionInterrupts.add(effect.entityId);
      }
    }

    const result = applyWorldEffects(this.state, effects);
    const nextWorldTick =
      options?.advanceTick === true && result.appliedEffects.length > 0
        ? result.state.worldTick + 1
        : result.state.worldTick;

    this.state =
      nextWorldTick === result.state.worldTick
        ? result.state
        : {
            ...result.state,
            worldTick: nextWorldTick,
          };

    if (result.appliedEffects.length > 0) {
      const category = options?.category ?? inferEffectTelemetryCategory(result.appliedEffects);
      const actorId = options?.actorId ?? 'system';
      const action =
        options?.action ??
        (result.appliedEffects.length === 1
          ? (result.appliedEffects[0]?.type ?? 'apply_world_effects')
          : 'apply_world_effects');

      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        level: options?.level ?? 'info',
        category,
        actorId,
        ...(options?.acteeId !== undefined ? { acteeId: options.acteeId } : {}),
        action,
        effects: result.appliedEffects.map((eff) => ({ ...eff }) as Record<string, unknown>),
        message:
          options?.message ??
          `Applied ${String(result.appliedEffects.length)} world effect(s) via '${action}'`,
      });
    }

    return {
      state: this.state,
      appliedEffects: result.appliedEffects,
      rejectedEffects: result.rejectedEffects,
    };
  }

  /**
   * Anti-thundering-herd round-robin cognitive scheduler (`pulseCognitiveScheduler`).
   *
   * Scans lexicographically sorted `entityId`s starting at `cognitiveRoundRobinCursor % entityIds.length`,
   * promotes at most `maxEvaluationsOverride ?? state.pacingConfig.maxCognitiveEvaluationsPerPulse`
   * `idle` entities with a ready stimulus (`elapsedSimulationSeconds >= readyAtElapsedSeconds` and
   * (`cascadeHopCount < state.pacingConfig.maxAutonomousCascadeHops` or `externalRelease === true`))
   * into `deliberating`, and advances `cognitiveRoundRobinCursor` past the last promoted entity.
   */
  public pulseCognitiveScheduler(
    optionsOrMaxEvaluations?: number | CognitivePulseOptions,
  ): CognitivePulseResult {
    const rawOverride =
      typeof optionsOrMaxEvaluations === 'number'
        ? optionsOrMaxEvaluations
        : optionsOrMaxEvaluations?.maxEvaluationsOverride;

    if (rawOverride !== undefined) {
      if (!Number.isInteger(rawOverride) || rawOverride < 0) {
        throw new RangeError(
          `maxEvaluationsOverride must be a non-negative integer, received ${String(rawOverride)}`,
        );
      }
    }

    if (this.state.paused) {
      return {
        state: this.state,
        promotedEntityIds: [],
        consumedStimuli: [],
      };
    }

    const sortedEntityIds = Object.keys(this.state.entities).sort((a, b) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    const totalEntities = sortedEntityIds.length;
    const maxEvaluations = rawOverride ?? this.state.pacingConfig.maxCognitiveEvaluationsPerPulse;

    if (totalEntities === 0 || maxEvaluations <= 0) {
      return {
        state: this.state,
        promotedEntityIds: [],
        consumedStimuli: [],
      };
    }

    const startCursor =
      ((this.state.cognitiveRoundRobinCursor % totalEntities) + totalEntities) % totalEntities;
    let nextCursor = startCursor;
    const nextEntities: Record<string, EntitySimulationState> = {
      ...this.state.entities,
    };
    const promotedEntityIds: string[] = [];
    const consumedStimuli: ConsumedStimulusRecord[] = [];

    for (let offset = 0; offset < totalEntities; offset += 1) {
      if (promotedEntityIds.length >= maxEvaluations) {
        break;
      }

      const idx = (startCursor + offset) % totalEntities;
      const entityId = sortedEntityIds[idx];
      if (entityId === undefined) {
        continue;
      }
      const entity = nextEntities[entityId];
      if (entity === undefined || entity.cognitivePhase !== 'idle') {
        continue;
      }

      const readyStimulusIndex = entity.pendingStimuli.findIndex(
        (s) =>
          this.state.elapsedSimulationSeconds >= s.readyAtElapsedSeconds &&
          (s.cascadeHopCount < this.state.pacingConfig.maxAutonomousCascadeHops ||
            s.externalRelease),
      );
      if (readyStimulusIndex === -1) {
        continue;
      }

      const stimulus = entity.pendingStimuli[readyStimulusIndex];
      if (stimulus === undefined) {
        continue;
      }

      const remainingStimuli = entity.pendingStimuli.filter((_, i) => i !== readyStimulusIndex);
      const scaledDeliberation =
        stimulus.deliberationSeconds * this.state.pacingConfig.deliberationScale;

      nextEntities[entityId] = {
        ...entity,
        cognitivePhase: 'deliberating',
        phaseRemainingSeconds: scaledDeliberation,
        pendingDwellSeconds: stimulus.dwellSeconds,
        pendingCooldownSeconds: stimulus.cooldownSeconds,
        requiresExternalTrigger: stimulus.requiresExternalTrigger,
        pendingStimuli: remainingStimuli,
      };

      promotedEntityIds.push(entityId);
      consumedStimuli.push({ entityId, stimulus });
      nextCursor = (idx + 1) % totalEntities;
    }

    if (promotedEntityIds.length === 0) {
      return {
        state: this.state,
        promotedEntityIds: [],
        consumedStimuli: [],
      };
    }

    this.state = {
      ...this.state,
      cognitiveRoundRobinCursor: nextCursor,
      entities: nextEntities,
    };

    for (const { entityId, stimulus } of consumedStimuli) {
      const scaledDeliberation =
        stimulus.deliberationSeconds * this.state.pacingConfig.deliberationScale;
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        level: 'info',
        category: 'cognitive',
        actorId: entityId,
        acteeId: stimulus.sourceEntityId,
        action: 'promote_stimulus_to_deliberating',
        inputs: {
          stimulusId: stimulus.stimulusId,
          topic: stimulus.topic,
          cascadeHopCount: stimulus.cascadeHopCount,
          scaledDeliberationSeconds: scaledDeliberation,
        },
        message: `Promoted entity '${entityId}' to deliberating on stimulus '${stimulus.stimulusId}' (${stimulus.topic})`,
      });
    }

    return {
      state: this.state,
      promotedEntityIds,
      consumedStimuli,
    };
  }

  /**
   * Exports the accumulated Dual-Ledger `CivilizationLegacyState`, merging any inherited scars
   * from earlier epochs with scars recorded during the current epoch.
   */
  public exportLegacyState(options?: {
    readonly communicationsBackboneControllerId?: string | undefined;
    readonly lineageMutations?: ReadonlyArray<LineageMutation> | undefined;
  }): CivilizationLegacyState {
    const priorScars: InheritedScar[] =
      this.inheritedLegacyState !== undefined
        ? [...this.inheritedLegacyState.materialScars, ...this.inheritedLegacyState.veilScars]
        : [];

    const combinedMutations: LineageMutation[] = [
      ...(this.inheritedLegacyState?.lineageMutations ?? []),
      ...(options?.lineageMutations ?? []),
    ];

    const backboneController =
      options?.communicationsBackboneControllerId ??
      this.inheritedLegacyState?.communicationsBackboneControllerId;

    return civilizationLegacyFromRecordedScars({
      sourceEpochId: this.state.epochId,
      recordedScars: [...priorScars, ...this.state.recordedLegacyScars],
      ...(backboneController !== undefined
        ? { communicationsBackboneControllerId: backboneController }
        : {}),
      lineageMutations: combinedMutations,
    });
  }

  /**
   * Saves the current `WorldState`, RNG state, state slices, and Dual-Ledger `CivilizationLegacyState`
   * into the named slot via `SaveSlotRepositoryPort`.
   */
  public saveToSlot(slotId: string): SaveSlotEnvelope {
    const envelope = this.saveRepository.saveSlot({
      slotId,
      epochId: this.state.epochId,
      packId: this.primaryPackIdentity.packId,
      packVersion: this.primaryPackIdentity.packVersion,
      worldTick: this.state.worldTick,
      rngState: this.rng.getState(),
      savedAtIso: this.clock.nowIso(),
      stateSlices: {
        [WORLD_STATE_SNAPSHOT_KEY]: encodeWorldState(this.state),
        [CUSTOM_SLICES_SNAPSHOT_KEY]: this.state.stateSlices.toSnapshot(),
        [CUSTOM_SLICE_VERSIONS_KEY]: this.state.stateSlices.toVersionMap(),
      },
      legacyState: legacyStateToRecord(this.exportLegacyState()),
    });

    try {
      this.telemetry.record({
        epochId: this.state.epochId,
        worldTick: this.state.worldTick,
        level: 'info',
        category: 'persistence',
        actorId: 'system',
        action: 'save_slot',
        inputs: { slotId: envelope.slotId },
        message: `Saved simulation state to slot '${envelope.slotId}' at tick ${String(this.state.worldTick)}`,
      });
    } catch {
      // Persistence already succeeded; a telemetry failure must not invite a duplicate save.
    }

    return envelope;
  }

  /**
   * Restores `WorldState`, RNG state, state slices, and Dual-Ledger `CivilizationLegacyState`
   * atomically from a named save slot.
   */
  public loadFromSlot(slotId: string): WorldState {
    const envelope = this.saveRepository.loadSlot(slotId);
    if (envelope.epochId !== this.primaryPackIdentity.epochId) {
      throw new Error(`Save slot '${slotId}' epochId differs from the bound primary pack`);
    }
    if (envelope.packId !== this.primaryPackIdentity.packId) {
      throw new Error(`Save slot '${slotId}' packId differs from the bound primary pack`);
    }
    if (envelope.packVersion !== this.primaryPackIdentity.packVersion) {
      throw new Error(`Save slot '${slotId}' packVersion differs from the bound primary pack`);
    }
    const rawWorldSnapshot = envelope.stateSlices[WORLD_STATE_SNAPSHOT_KEY];
    if (rawWorldSnapshot === undefined) {
      throw new Error(
        `Save slot '${slotId}' does not contain a valid SimulationCoordinator WorldState snapshot`,
      );
    }
    const worldSnapshot = decodeWorldStateSnapshot(rawWorldSnapshot, {
      epochId: envelope.epochId,
      worldTick: envelope.worldTick,
    });

    const rawCustomSlices = envelope.stateSlices[CUSTOM_SLICES_SNAPSHOT_KEY];
    const customSlicesRecord = Object.hasOwn(envelope.stateSlices, CUSTOM_SLICES_SNAPSHOT_KEY)
      ? rawCustomSlices
      : {};
    const hasVersionMap = Object.hasOwn(envelope.stateSlices, CUSTOM_SLICE_VERSIONS_KEY);
    const rawVersionMap = envelope.stateSlices[CUSTOM_SLICE_VERSIONS_KEY];
    if (hasVersionMap && rawVersionMap === undefined) {
      throw new TypeError(`Save slot '${slotId}' has an invalid custom-slice version map`);
    }
    const nextSlices = StateSliceStore.fromSnapshot(
      customSlicesRecord,
      this.stateSliceRegistry,
      rawVersionMap,
    );

    const nextRng = SeededRandom.fromState(envelope.rngState);
    const nextLegacy =
      envelope.legacyState !== undefined ? parseLegacyState(envelope.legacyState) : undefined;
    const nextPacing = Object.freeze({ ...worldSnapshot.pacingConfig });

    const baseCharacters = this.registry.getAllCharacters();
    const nextResolution =
      nextLegacy !== undefined
        ? resolveRuntimeLegacyCharacterBlueprints(baseCharacters, nextLegacy)
        : { characters: [...baseCharacters], clampNotes: [] };
    const nextClampNotes = freezeLegacyClampNotes(nextResolution.clampNotes);

    const { snapshotVersion: _snapshotVersion, ...worldFields } = worldSnapshot;
    void _snapshotVersion;
    const reconciledEntities = reconcileLocomotionModes(worldFields.entities, baseCharacters);
    const reconciled: WorldState = {
      ...worldFields,
      entities: reconciledEntities,
      pacingConfig: nextPacing,
      stateSlices: nextSlices,
    };
    // A body that became direct while walking a path is idled by the domain's own phase reset,
    // so it neither keeps a stale `moving` phase nor reports a spurious blocked path.
    const nowDirectMoving = Object.keys(reconciledEntities)
      .sort()
      .filter(
        (id) =>
          reconciledEntities[id]?.locomotionMode === 'direct' &&
          reconciledEntities[id]?.cognitivePhase === 'moving',
      );
    const nextState: WorldState =
      nowDirectMoving.length === 0
        ? reconciled
        : applyWorldEffects(
            reconciled,
            nowDirectMoving.map((entityId) => ({
              type: 'set_cognitive_phase' as const,
              entityId,
              phase: 'idle' as const,
              durationSeconds: 0,
            })),
          ).state;

    this.telemetry.record({
      epochId: nextState.epochId,
      worldTick: nextState.worldTick,
      level: 'info',
      category: 'persistence',
      actorId: 'system',
      action: 'load_slot',
      inputs: { slotId: envelope.slotId },
      message: `Loaded simulation state from slot '${envelope.slotId}' at tick ${String(nextState.worldTick)}`,
    });

    this.rng = nextRng;
    this.inheritedLegacyState = nextLegacy;
    this.resolvedCharacters = nextResolution.characters;
    this.legacyClampNotes = nextClampNotes;
    this.state = nextState;
    this.fixedStepAccumulatorSeconds = 0;
    this.recordLegacyClampWarnings(
      nextClampNotes,
      'load',
      nextState.epochId,
      nextState.worldTick,
      envelope.slotId,
    );

    return this.state;
  }
}
