/**
 * Campaign play session (`src/application/shell/PlaySession.ts`).
 *
 * Pure host for one launch payload: stage directory, shape library, character visuals, theme,
 * and focus entity. The constructor rejects a bad shape library or unknown prop shapes before
 * it touches the coordinator.
 * Each frame calls the coordinator fixed-step tick once, then builds one render frame
 * for the resident stage. The session also holds the zoom-out flag, which survives room
 * changes, pause and lab mode, and an optional stage-local camera focus override, which a
 * resident-stage change clears. It builds the direct-locomotion geometry for the launch and
 * passes the frame's steer to a direct focus body whenever it changes. No DOM, Three.js, or
 * content pack.
 */
import {
  type DirectBlocker,
  type DirectFloorBounds,
  type DirectGeometry,
  placeCollisionFootprint,
  type PlacedCollisionFootprint,
  type PortalState,
} from '../../domain/index.js';
import type { GroundVector } from '../input/ControlFrame.js';
import { buildDirectGeometry } from '../locomotion/DirectGeometry.js';
import type { RenderFrame, RenderFrameBuilder } from '../rendering/RenderFrameBuilder.js';
import {
  checkStageShapes,
  type ShapeLibrary,
  ShapeLibrarySchema,
} from '../rendering/ShapeDescriptor.js';
import type {
  CharacterVisualBlueprint,
  EpochVisualTheme,
  StageSceneBlueprint,
} from '../rendering/SceneVisualBlueprints.js';
import { assertWaypointsOnStage, spaceOrigin } from '../rendering/SpaceFrame.js';
import type {
  PortalStateRequestStatus,
  SimulationCoordinator,
  SimulationTickResult,
  WaypointMoveRequestStatus,
} from '../simulation/SimulationCoordinator.js';

/** XZ distance at which a floor point selects an authored waypoint in the active space. */
export const FLOOR_WAYPOINT_RADIUS_METERS = 1.5;

export type PlaySessionStatus =
  | WaypointMoveRequestStatus
  | PortalStateRequestStatus
  | 'missing_stage'
  | 'ready'
  | 'landing_blocked';

export interface PlayFrameSteer {
  readonly steer: GroundVector | null;
}

export type FloorClickResult = WaypointMoveRequestStatus | 'miss';

export interface PlaySessionLaunch {
  readonly stages: ReadonlyMap<string, StageSceneBlueprint>;
  /** Shape library keyed by `kitbashId`; replaced together with the stages and theme. */
  readonly shapes: ShapeLibrary;
  readonly characterVisuals: ReadonlyArray<CharacterVisualBlueprint>;
  readonly theme: EpochVisualTheme;
  readonly focusEntityId: string;
}

export interface PlayFrameInput {
  readonly reduceMotionAndFlashing?: boolean | undefined;
  readonly aspect?: number | undefined;
  /** The page's steer for a direct focus body; omitted means no steer input this frame. */
  readonly steer?: PlayFrameSteer | undefined;
}

export interface PlayFrameResult {
  readonly renderFrame: RenderFrame | null;
  readonly status: PlaySessionStatus;
  readonly releasedStageId: string | null;
  readonly residentStage: StageSceneBlueprint | null;
}

export class PlaySession {
  private readonly coordinator: SimulationCoordinator;
  private readonly frameBuilder: RenderFrameBuilder;
  private readonly stages: ReadonlyMap<string, StageSceneBlueprint>;
  private readonly characterVisuals: ReadonlyArray<CharacterVisualBlueprint>;
  private readonly theme: EpochVisualTheme;
  private focusEntityId: string;
  private residentStage: StageSceneBlueprint | null = null;
  private status: PlaySessionStatus = 'ready';
  private labMode = false;
  private lastTick: SimulationTickResult | null = null;
  private reduceMotionAndFlashing = false;
  private cameraDeAnchored = false;
  private freeCamOffset: readonly [number, number, number] = [0, 0, 0];
  private zoomedOut = false;
  private cameraFocusOverride: readonly [number, number, number] | null = null;
  /** The last steer the reducer rejected, so the same input is not retried every frame. */
  private rejectedSteerKey: string | null = null;
  private directGeometry: DirectGeometry = new Map();

  public constructor(
    coordinator: SimulationCoordinator,
    frameBuilder: RenderFrameBuilder,
    launch: PlaySessionLaunch,
  ) {
    const stages = new Map<string, StageSceneBlueprint>();
    for (const [spaceId, stage] of launch.stages) {
      if (stage.spaceId !== spaceId) {
        throw new Error(
          `Launch stage '${stage.stageId}' is keyed by '${spaceId}' but its spaceId is '${stage.spaceId}'`,
        );
      }
      stages.set(spaceId, stage);
    }
    assertLaunchShapes([...stages.values()], launch.shapes);
    this.coordinator = coordinator;
    this.frameBuilder = frameBuilder;
    this.stages = stages;
    this.characterVisuals = [...launch.characterVisuals];
    this.theme = launch.theme;
    this.focusEntityId = launch.focusEntityId;
    this.assertStageFloors();
    this.assertDirectCharactersHaveStages();
    // A stage for a space the registry lacks is tolerated, as before; it simply has no floor.
    const registeredSpaces = coordinator.getRegistry().getAllSpaces();
    const registeredIds = new Set(registeredSpaces.map((space) => space.id));
    const geometry = buildDirectGeometry({
      stages: new Map([...stages].filter(([spaceId]) => registeredIds.has(spaceId))),
      shapes: launch.shapes,
      spaces: registeredSpaces,
    });
    this.directGeometry = geometry.spaces;
    coordinator.setDirectGeometry({
      spaces: geometry.spaces,
      portalSides: geometry.portalSides,
      shapeWarnings: geometry.warnings,
    });
    this.resolveResident();
  }

  public getStatus(): PlaySessionStatus {
    return this.status;
  }

  public getLabMode(): boolean {
    return this.labMode;
  }

  public getLastTick(): SimulationTickResult | null {
    return this.lastTick;
  }

  public getResidentStage(): StageSceneBlueprint | null {
    return this.residentStage;
  }

  public getFocusEntityId(): string {
    return this.focusEntityId;
  }

  public getFreeCamOffset(): readonly [number, number, number] {
    return this.freeCamOffset;
  }

  /**
   * Origin of the drawn stage: the center of that space's waypoints on X and Z.
   * A floor hit from the stage is local and must add this before `clickFloor`.
   */
  /** True when the focus entity is standing in the space whose stage is drawn. */
  public focusSharesDrawnSpace(): boolean {
    const drawn = this.residentStage?.spaceId;
    if (drawn === undefined) {
      return false;
    }
    return this.coordinator.getWorldState().entities[this.focusEntityId]?.spaceId === drawn;
  }

  public getSpaceOrigin(): readonly [number, number, number] {
    const spaceId =
      this.residentStage?.spaceId ??
      this.coordinator.getWorldState().entities[this.focusEntityId]?.spaceId;
    if (spaceId === undefined) {
      return [0, 0, 0];
    }
    return this.originFor(spaceId);
  }

  /** Static world-space footprints for the lab's collision alignment overlay. */
  public getNonPortalCollisionFootprints(spaceId: string): ReadonlyArray<DirectBlocker> {
    return (
      this.directGeometry
        .get(spaceId)
        ?.blockers.filter((blocker) => blocker.hingeYawByState === undefined) ?? []
    );
  }

  /**
   * Every blocker of a space, door leaves included, placed with the current world props exactly
   * as the movement step places it (slop included, body radius not). `partIndex` is the part's
   * position among its prop's blockers. An unknown space gives an empty list.
   */
  public getPlacedCollisionFootprints(
    spaceId: string,
  ): ReadonlyArray<
    PlacedCollisionFootprint & { readonly propId: string; readonly partIndex: number }
  > {
    const blockers = this.directGeometry.get(spaceId)?.blockers ?? [];
    const props = this.coordinator.getWorldState().props;
    const partCounts = new Map<string, number>();
    return blockers.map((blocker) => {
      const partIndex = partCounts.get(blocker.propId) ?? 0;
      partCounts.set(blocker.propId, partIndex + 1);
      const placed = placeCollisionFootprint(blocker, props);
      // Copy the stored extents so a diagnostic consumer cannot reach live movement geometry.
      return placed.kind === 'rectangle'
        ? {
            ...placed,
            halfExtents: [placed.halfExtents[0], placed.halfExtents[1]] as const,
            propId: blocker.propId,
            partIndex,
          }
        : { ...placed, propId: blocker.propId, partIndex };
    });
  }

  /** World floor bounds of a space, already inset by the body radius; `null` when unknown. */
  public getWalkableFloor(spaceId: string): DirectFloorBounds | null {
    const floor = this.directGeometry.get(spaceId)?.floor;
    return floor === undefined ? null : { ...floor };
  }

  /** World origin for any registered space with a stage; used to align stage-local diagnostics. */
  public getSpaceOriginFor(spaceId: string): readonly [number, number, number] {
    return this.originFor(spaceId);
  }

  public setPaused(paused: boolean): void {
    if (this.labMode && !paused) {
      return;
    }
    this.coordinator.setPaused(paused);
  }

  public setLabMode(enabled: boolean): void {
    this.labMode = enabled;
    if (enabled) {
      this.coordinator.setPaused(true);
      this.cameraDeAnchored = true;
    } else {
      this.cameraDeAnchored = false;
    }
  }

  public setCameraDeAnchored(deAnchored: boolean): void {
    this.cameraDeAnchored = deAnchored;
  }

  public setFreeCamOffset(offset: readonly [number, number, number]): void {
    this.freeCamOffset = [offset[0], offset[1], offset[2]];
  }

  /** Flips the single zoom-out flag; it is session state, not stage state. */
  public toggleZoomOut(): boolean {
    this.zoomedOut = !this.zoomedOut;
    return this.zoomedOut;
  }

  public isZoomedOut(): boolean {
    return this.zoomedOut;
  }

  /**
   * Frames a stage-local point instead of the focus entity; `null` hands the camera back.
   * A resident-stage change also clears it. Player input never calls this.
   */
  public setCameraFocusOverride(point: readonly [number, number, number] | null): void {
    this.cameraFocusOverride = point === null ? null : [point[0], point[1], point[2]];
  }

  public getCameraFocusOverride(): readonly [number, number, number] | null {
    return this.cameraFocusOverride;
  }

  public setReduceMotionAndFlashing(enabled: boolean): void {
    this.reduceMotionAndFlashing = enabled;
  }

  public setFocusEntity(entityId: string): string | null {
    const world = this.coordinator.getWorldState();
    if (world.entities[entityId] === undefined) {
      this.status = 'unknown_entity';
      return null;
    }
    if (entityId !== this.focusEntityId) {
      this.clearDirectSteer(this.focusEntityId);
      this.resetSteerMemory();
    }
    this.focusEntityId = entityId;
    const released = this.resolveResident();
    if (this.status !== 'missing_stage') {
      this.status = 'ready';
    }
    return released;
  }

  public requestMove(waypointId: string): WaypointMoveRequestStatus {
    const status = this.coordinator.requestWaypointMove(this.focusEntityId, waypointId);
    this.status = status;
    return status;
  }

  public requestPortalState(propId: string, portalState: PortalState): PortalStateRequestStatus {
    const status = this.coordinator.requestSetPortalState(propId, portalState);
    this.status = status;
    return status;
  }

  /**
   * Selects the nearest authored waypoint in the focus entity's space when the
   * point is within `FLOOR_WAYPOINT_RADIUS_METERS` on XZ. `x` and `z` are world
   * meters. Paused sessions do not query the coordinator.
   */
  public clickFloor(x: number, z: number): FloorClickResult {
    if (this.coordinator.getWorldState().paused) {
      const paused: FloorClickResult = 'paused';
      this.status = paused;
      return paused;
    }
    if (
      this.coordinator.getWorldState().entities[this.focusEntityId]?.locomotionMode === 'direct'
    ) {
      const direct: FloorClickResult = 'direct_body';
      this.status = direct;
      return direct;
    }
    const waypointId = this.nearestActiveWaypoint(x, z);
    if (waypointId === null) {
      return 'miss';
    }
    const status = this.requestMove(waypointId);
    this.status = status;
    return status;
  }

  public frame(dtSeconds: number, input?: PlayFrameInput): PlayFrameResult {
    if (input?.reduceMotionAndFlashing !== undefined) {
      this.reduceMotionAndFlashing = input.reduceMotionAndFlashing;
    }
    if (input?.steer !== undefined) {
      this.applyFrameSteer(input.steer);
    }
    this.lastTick = this.coordinator.tick(dtSeconds);
    const refused =
      this.lastTick.portalCrossingRefusals?.some(
        (refusal) => refusal.entityId === this.focusEntityId,
      ) === true;
    if (refused) {
      this.status = 'landing_blocked';
    } else if (this.status === 'landing_blocked') {
      // The refusal is a live condition, so a frame without one clears it.
      this.status = 'ready';
    }
    const releasedStageId = this.resolveResident();
    const residentStage = this.residentStage;
    if (residentStage === null) {
      return {
        renderFrame: null,
        status: this.status,
        releasedStageId,
        residentStage: null,
      };
    }
    const renderFrame = this.frameBuilder.buildFrame({
      worldState: this.coordinator.getWorldState(),
      theme: this.theme,
      stage: residentStage,
      characterVisuals: this.characterVisuals,
      focusEntityId: this.focusEntityId,
      ...(this.cameraFocusOverride !== null
        ? { focusPositionOverride: this.cameraFocusOverride }
        : {}),
      zoomedOut: this.zoomedOut,
      dtSeconds,
      ...(input?.aspect !== undefined && Number.isFinite(input.aspect) && input.aspect > 0
        ? { aspect: input.aspect }
        : {}),
      cameraDeAnchored: this.cameraDeAnchored,
      freeCamOffset: this.freeCamOffset,
      reduceMotionAndFlashing: this.reduceMotionAndFlashing,
      spaceOrigin: this.getSpaceOrigin(),
      ...(this.lastTick !== null
        ? {
            tickInterpolation: {
              alpha: this.lastTick.alpha,
              fromPoses: this.lastTick.fromPoses,
              toPoses: this.lastTick.toPoses,
              teleportEntityIds: this.lastTick.teleportEntityIds,
            },
          }
        : {}),
    });
    return {
      renderFrame,
      status: this.status,
      releasedStageId,
      residentStage,
    };
  }

  /**
   * Dispatches the frame's steer to a direct focus body when it differs from what the body
   * holds. A rejected steer is cleared and not retried until the
   * input changes.
   */
  private applyFrameSteer(input: PlayFrameSteer): void {
    const entity = this.coordinator.getWorldState().entities[this.focusEntityId];
    if (entity?.locomotionMode !== 'direct') {
      this.resetSteerMemory();
      return;
    }
    const steer = input.steer === null ? null : ([input.steer[0], input.steer[1]] as const);
    const held = entity.directSteer;
    const sameSteer =
      steer === null
        ? held === undefined
        : held !== undefined && held[0] === steer[0] && held[1] === steer[1];
    if (sameSteer) {
      // The input matches the body again, so a later rejected value may be retried.
      this.rejectedSteerKey = null;
      return;
    }
    const key = JSON.stringify(steer);
    if (key === this.rejectedSteerKey) {
      return;
    }
    const result = this.coordinator.dispatchEffects(
      [
        {
          type: 'set_direct_steer',
          entityId: this.focusEntityId,
          steer: steer === null ? null : [steer[0], steer[1]],
        },
      ],
      { actorId: this.focusEntityId },
    );
    if (result.rejectedEffects.length === 0) {
      this.rejectedSteerKey = null;
      return;
    }
    this.rejectedSteerKey = key;
    this.clearDirectSteer(this.focusEntityId);
  }

  /** Clears a direct body's steer, if it holds one. */
  private clearDirectSteer(entityId: string): void {
    const entity = this.coordinator.getWorldState().entities[entityId];
    if (entity?.locomotionMode !== 'direct' || entity.directSteer === undefined) {
      return;
    }
    this.coordinator.dispatchEffects([{ type: 'set_direct_steer', entityId, steer: null }], {
      actorId: entityId,
    });
  }

  private resetSteerMemory(): void {
    this.rejectedSteerKey = null;
  }

  private nearestActiveWaypoint(x: number, z: number): string | null {
    const entity = this.coordinator.getWorldState().entities[this.focusEntityId];
    if (entity === undefined) {
      return null;
    }
    const space = this.coordinator
      .getRegistry()
      .getAllSpaces()
      .find((candidate) => candidate.id === entity.spaceId);
    if (space === undefined) {
      return null;
    }
    let nearestId: string | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const waypoint of space.waypoints) {
      const distance = Math.hypot(waypoint.position[0] - x, waypoint.position[2] - z);
      if (!(distance <= FLOOR_WAYPOINT_RADIUS_METERS)) {
        continue;
      }
      if (
        nearestId === null ||
        distance < nearestDistance ||
        (distance === nearestDistance && waypoint.id < nearestId)
      ) {
        nearestId = waypoint.id;
        nearestDistance = distance;
      }
    }
    return nearestId;
  }

  private originFor(spaceId: string): readonly [number, number, number] {
    const space = this.coordinator
      .getRegistry()
      .getAllSpaces()
      .find((candidate) => candidate.id === spaceId);
    if (space === undefined) {
      return [0, 0, 0];
    }
    return spaceOrigin(space.waypoints.map((waypoint) => waypoint.position));
  }

  /** A direct character can only walk on a stage, so its starting space must have one. */
  private assertDirectCharactersHaveStages(): void {
    for (const character of this.coordinator.getRegistry().getAllCharacters()) {
      if (character.locomotionMode === 'direct' && !this.stages.has(character.startingSpaceId)) {
        throw new Error(
          `Direct character '${character.id}' starts in space '${character.startingSpaceId}', which has no stage`,
        );
      }
    }
  }

  private assertStageFloors(): void {
    const spaces = this.coordinator.getRegistry().getAllSpaces();
    for (const stage of this.stages.values()) {
      const space = spaces.find((candidate) => candidate.id === stage.spaceId);
      if (space !== undefined) {
        assertWaypointsOnStage(stage, space.waypoints);
      }
    }
  }

  /** Looks up the focus entity's space before replacing the resident stage. */
  private resolveResident(): string | null {
    const entity = this.coordinator.getWorldState().entities[this.focusEntityId];
    const next = entity === undefined ? undefined : this.stages.get(entity.spaceId);
    if (next === undefined) {
      this.status = 'missing_stage';
      return null;
    }
    if (this.status === 'missing_stage') {
      this.status = 'ready';
    }
    if (this.residentStage?.spaceId === next.spaceId) {
      return null;
    }
    const releasedStageId = this.residentStage?.stageId ?? null;
    this.residentStage = next;
    this.cameraFocusOverride = null;
    return releasedStageId;
  }
}

/**
 * Interim launch check until `validateLaunch` owns it: the library must parse, and every
 * stage prop must name a shape it owns. One error lists every miss.
 */
function assertLaunchShapes(
  stages: ReadonlyArray<StageSceneBlueprint>,
  shapes: ShapeLibrary,
): void {
  const parsed = ShapeLibrarySchema.safeParse(shapes);
  if (!parsed.success) {
    // Library keys are unvalidated input here, so quote and bound them before echoing.
    const keys = [
      ...new Set(
        parsed.error.issues.map((issue) =>
          issue.path[0] === undefined
            ? '(library)'
            : JSON.stringify(String(issue.path[0]).slice(0, LAUNCH_ERROR_KEY_CHARS)),
        ),
      ),
    ];
    throw new Error(`Launch shape library is invalid at ${boundedList(keys, ', ')}`);
  }
  const misses = checkStageShapes(stages, parsed.data);
  if (misses.length > 0) {
    const listed = misses.map(
      (miss) =>
        `stage ${launchErrorId(miss.stageId)} prop ${launchErrorId(miss.propId)} kitbashId ${launchErrorId(miss.kitbashId)}`,
    );
    throw new Error(`Launch stages name unknown shapes: ${boundedList(listed, '; ')}`);
  }
}

const LAUNCH_ERROR_KEY_CHARS = 64;
const LAUNCH_ERROR_MAX_ITEMS = 20;

/** Quotes a plain id as authored; anything else is JSON-quoted and bounded before echoing. */
function launchErrorId(id: string): string {
  return /^[a-z0-9_-]{1,64}$/.test(id)
    ? `'${id}'`
    : JSON.stringify(id.slice(0, LAUNCH_ERROR_KEY_CHARS));
}

function boundedList(items: readonly string[], separator: string): string {
  const shown = items.slice(0, LAUNCH_ERROR_MAX_ITEMS).join(separator);
  const hidden = items.length - LAUNCH_ERROR_MAX_ITEMS;
  return hidden > 0 ? `${shown}${separator}and ${hidden} more` : shown;
}
