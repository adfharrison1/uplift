/**
 * Development-only agent playtest contract (`src/interfaces/composition/agentPlaytestContract.ts`).
 *
 * A versioned, read-only view of the running page for agent playtesting. `browserMain.ts` loads
 * this module only inside an `import.meta.env.DEV` block, through one dynamic `import()`, so
 * production builds drop it. The pure core (`createAgentPlaytestContract`) sorts, pages, freezes
 * and wraps port failures; the adapter (`createAgentPlaytestPorts`) reads the session, residency,
 * drawn graph and renderer without changing any of them. It never updates matrices, computes
 * bounds, steps the simulation or writes game state.
 */
import * as THREE from 'three';
import type {
  EpochVisualTheme,
  PlaySession,
  RenderFrame,
  ShapeLibrary,
  SimulationCoordinator,
  StageSceneBlueprint,
} from '../../application/index.js';
import { formatCharacterRootSemanticId, resolvePropShape } from '../../application/index.js';
import { DIRECT_BODY_RADIUS_METERS, type DirectFloorBounds } from '../../domain/index.js';
import type { BuiltStageScene } from '../three/ChiaroscuroStageRenderer.js';
import type { FrameReadout, FrameWindowStats } from './frameReadout.js';
import type { StageResidency } from './stageResidency.js';

export const AGENT_PLAYTEST_CONTRACT_VERSION = 1;
export const AGENT_PLAYTEST_GLOBAL = '__UPLIFT_AGENT_PLAYTEST__';
export const AGENT_PLAYTEST_PAGE_LIMIT = 64;

const SOFTWARE_RENDERER = /SwiftShader|llvmpipe|Software/i;
const UNMASKED_RENDERER_WEBGL = 0x9246;
const CLIP_W_EPSILON = 1e-5;

type Vec3 = readonly [number, number, number];

export interface Capability {
  readonly available: boolean;
  readonly reason?: string;
}

export type CapabilityName =
  | 'summary'
  | 'entities'
  | 'props'
  | 'lights'
  | 'footprints'
  | 'doors'
  | 'frameTiming'
  | 'fixtureSelection'
  | 'manualStepping'
  | 'inputReplay'
  | 'recentEvents'
  | 'traceCorrelation'
  | 'debugViews'
  | 'gpuTimer';

export type StageResidencyView = 'empty' | 'warming' | 'drawing' | 'failed';

/** Canvas CSS pixels, clipped to the canvas. */
export interface ScreenRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface GroundExtent {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/**
 * Actual drawn vertices measured in a placed footprint's ground frame: local +X is world
 * `(cos yaw, -sin yaw)` on XZ, as in the movement geometry. Descriptive only; the reader adds
 * any drawing slop and decides containment.
 */
export interface DrawnFootprintBounds {
  /** The placed footprint's world XZ centre. */
  readonly center: readonly [number, number];
  /** The placed footprint's effective yaw, including a door's current hinge rotation. */
  readonly yawRadians: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** The largest XZ distance of an actual vertex from `center`. */
  readonly maxRadius: number;
}

export interface HeightRange {
  readonly min: number;
  readonly max: number;
}

export interface ResidencyFacts {
  readonly stageId: string | null;
  readonly spaceId: string | null;
  readonly generation: number;
  readonly state: StageResidencyView;
}

export interface AgentPlaytestSummary extends ResidencyFacts {
  readonly packId: string;
  readonly focusEntityId: string;
  /** Focus body position in the world frame, or `null` when the focus entity is unknown. */
  readonly focusPosition: Vec3 | null;
  /** `null` unless the resident stage is drawing and has been drawn at its current generation. */
  readonly camera: {
    readonly mode: string;
    readonly position: Vec3;
    readonly target: Vec3;
    readonly fovDegrees: number;
  } | null;
  /**
   * The drawn frame's unsmoothed control yaw, which the page passes to the next input frame;
   * it differs from the smoothed view yaw while the camera blends. `null` with `camera`.
   */
  readonly controlYawDegrees: number | null;
  readonly zoomedOut: boolean;
  readonly paused: boolean;
  readonly labMode: boolean;
  /** Discrete world tick; it advances with effects, not with every simulation step. */
  readonly tick: number;
  /** Elapsed simulation time; it advances with every unpaused fixed step. */
  readonly simulationSeconds: number;
  readonly frames: {
    readonly positions: 'world';
    readonly units: 'metres';
    readonly up: '+y';
    /** World position of the resident stage's local origin; drawn geometry adds it. */
    readonly stageOrigin: Vec3 | null;
    readonly screenRects: 'canvas_css_pixels';
  };
  readonly canvas: {
    readonly cssWidth: number;
    readonly cssHeight: number;
    readonly pixelRatio: number;
    readonly drawingBufferWidth: number;
    readonly drawingBufferHeight: number;
  };
  readonly gpu: string | null;
  readonly palette: Readonly<Record<string, string>>;
  /** Already inset by the body radius. */
  readonly walkableFloor: DirectFloorBounds | null;
  readonly bodyRadiusMeters: number;
}

export interface EntityRecord {
  readonly semanticId: string;
  readonly entityId: string;
  readonly characterId: string | null;
  readonly packId: string;
  readonly position: Vec3;
  readonly screenRect: ScreenRect | null;
  readonly heightRange: HeightRange | null;
  readonly drawnTick: number | null;
  /** Simulation time of the drawn frame; with `drawnTick` it identifies the drawn state. */
  readonly drawnSeconds: number | null;
}

export interface PropPartRecord {
  readonly partIndex: number;
  readonly drawnExtent: GroundExtent | null;
  /** `null` without a matching placed footprint or a current drawing. */
  readonly drawnFootprintBounds: DrawnFootprintBounds | null;
  readonly heightRange: HeightRange | null;
  readonly drawnTick: number | null;
  /** Simulation time of the drawn frame; with `drawnTick` it identifies the drawn state. */
  readonly drawnSeconds: number | null;
}

export interface PropRecord {
  readonly semanticId: string;
  readonly propId: string;
  readonly kitbashId: string;
  readonly packId: string;
  readonly isPortal: boolean;
  readonly position: Vec3;
  readonly yawRadians: number;
  readonly screenRect: ScreenRect | null;
  readonly parts: ReadonlyArray<PropPartRecord>;
}

export interface LightRecord {
  readonly semanticId: string;
  readonly lightId: string;
  readonly kind: 'point';
  readonly position: Vec3;
  readonly colorHex: string;
  readonly intensity: number;
  readonly falloffDistance: number;
}

export type FootprintRecord = {
  readonly propId: string;
  readonly partIndex: number;
  readonly center: readonly [number, number];
  readonly yawRadians: number;
} & (
  | { readonly kind: 'rectangle'; readonly halfExtents: readonly [number, number] }
  | { readonly kind: 'circle'; readonly radius: number }
);

export interface DoorRecord {
  readonly semanticId: string;
  readonly propId: string;
  readonly portalState: string | null;
  readonly targetSpaceId: string | null;
  readonly targetWaypointId: string | null;
}

export interface FrameTimingRecord extends FrameWindowStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly gpu: string | null;
  /** True for a software rasteriser or a hidden GPU string; timings do not represent the target. */
  readonly unrepresentative: boolean;
}

export interface AgentPlaytestPorts {
  readonly residency: () => ResidencyFacts;
  readonly summary: () => AgentPlaytestSummary;
  readonly entities: () => ReadonlyArray<EntityRecord>;
  readonly props: () => ReadonlyArray<PropRecord>;
  readonly lights: () => ReadonlyArray<LightRecord>;
  readonly footprints: () => ReadonlyArray<FootprintRecord>;
  readonly doors: () => ReadonlyArray<DoorRecord>;
  readonly frameTiming: () => FrameTimingRecord;
}

export type ContractError =
  | { readonly error: 'stale_cursor' | 'malformed_cursor'; readonly cursor: string }
  | { readonly error: 'port_failed'; readonly method: string; readonly message: string };

export interface PageRequest {
  readonly limit?: number;
  readonly cursor?: string;
}

export interface Page<T> {
  readonly stageId: string | null;
  readonly generation: number;
  readonly records: ReadonlyArray<T>;
  /** Pass back to read the next page; `null` on the last page. */
  readonly cursor: string | null;
}

export interface AgentPlaytestContract {
  readonly version: number;
  capabilities(): Readonly<Record<CapabilityName, Capability>>;
  summary(): AgentPlaytestSummary | ContractError;
  frameTiming(): FrameTimingRecord | ContractError;
  entities(request?: PageRequest | null): Page<EntityRecord> | ContractError;
  props(request?: PageRequest | null): Page<PropRecord> | ContractError;
  lights(request?: PageRequest | null): Page<LightRecord> | ContractError;
  footprints(request?: PageRequest | null): Page<FootprintRecord> | ContractError;
  doors(request?: PageRequest | null): Page<DoorRecord> | ContractError;
}

const CAPABILITIES: Readonly<Record<CapabilityName, Capability>> = deepFreeze({
  summary: { available: true },
  entities: { available: true },
  props: { available: true },
  lights: { available: true },
  footprints: { available: true },
  doors: { available: true },
  frameTiming: { available: true },
  fixtureSelection: { available: false, reason: 'the page always boots the shipped launch pack' },
  manualStepping: { available: false, reason: 'the simulation runs on the animation frame only' },
  inputReplay: { available: false, reason: 'no input recording or replay engine has shipped' },
  recentEvents: { available: false, reason: 'browser telemetry is not exposed to the contract' },
  traceCorrelation: { available: false, reason: 'no trace identifiers join frames to telemetry' },
  debugViews: { available: false, reason: 'no renderer debug views have shipped' },
  gpuTimer: { available: false, reason: 'frame intervals expose missed frames only' },
});

/**
 * A sort key: a primary identifier, then a tie-breaker (the record's own id, or a footprint's
 * part index), so records that share a semantic id still page without gaps.
 */
type SortKey = readonly [string, string | number];

interface CursorPayload {
  readonly q: string;
  readonly s: string | null;
  readonly g: number;
  readonly k: SortKey;
}

function compareKeys(a: SortKey, b: SortKey): number {
  if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
  if (a[1] === b[1]) return 0;
  return a[1] < b[1] ? -1 : 1;
}

function encodeCursor(payload: CursorPayload): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(payload))) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/** Untrusted input: any shape other than a cursor this contract issued is malformed. */
function decodeCursor(cursor: string): CursorPayload | null {
  try {
    const binary = atob(cursor);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (typeof value !== 'object' || value === null) return null;
    const record = value as Record<string, unknown>;
    const key = record['k'];
    if (
      typeof record['q'] !== 'string' ||
      !(typeof record['s'] === 'string' || record['s'] === null) ||
      typeof record['g'] !== 'number' ||
      !Number.isSafeInteger(record['g']) ||
      !Array.isArray(key) ||
      key.length !== 2 ||
      typeof key[0] !== 'string' ||
      !(typeof key[1] === 'string' || Number.isSafeInteger(key[1]))
    ) {
      return null;
    }
    return {
      q: record['q'],
      s: record['s'],
      g: record['g'],
      k: [key[0], key[1] as string | number],
    };
  } catch {
    return null;
  }
}

function clampLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return AGENT_PLAYTEST_PAGE_LIMIT;
  return Math.min(AGENT_PLAYTEST_PAGE_LIMIT, Math.max(1, Math.floor(limit)));
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** JSON transports turn non-finite numbers into `null`, so they are a port failure here. */
function assertFinite(value: unknown, path: string): void {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`non-finite number at ${path}`);
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, child] of Object.entries(value)) assertFinite(child, `${path}.${key}`);
  }
}

/** A fresh, frozen, structured-cloneable copy, so no caller can reach live state. */
function plain<T>(value: T): T {
  const copy = structuredClone(value);
  assertFinite(copy, 'result');
  return deepFreeze(copy);
}

function portFailure(method: string, error: unknown): ContractError {
  return deepFreeze({
    error: 'port_failed',
    method,
    message: error instanceof Error ? error.message : String(error),
  });
}

const MAX_ECHO_LENGTH = 512;

/** Echoes an untrusted cursor as bounded text; a value whose conversion throws echoes empty. */
function echoText(value: unknown): string {
  try {
    return String(value).slice(0, MAX_ECHO_LENGTH);
  } catch {
    return '';
  }
}
/** The pure core: ordering, paging, cursors, freezing and contained port failures. */
export function createAgentPlaytestContract(ports: AgentPlaytestPorts): AgentPlaytestContract {
  const read = <T>(method: string, run: () => T): T | ContractError => {
    try {
      return plain(run());
    } catch (error: unknown) {
      return portFailure(method, error);
    }
  };

  const page = <T>(
    query: string,
    list: () => ReadonlyArray<T>,
    keyOf: (record: T) => SortKey,
    request: PageRequest | null | undefined,
  ): Page<T> | ContractError => {
    // Callers are untrusted page scripts: tolerate `null` and hostile request objects, and
    // echo a cursor only as bounded text.
    let cursorInput: unknown;
    let limitInput: unknown;
    try {
      cursorInput = request?.cursor;
      limitInput = request?.limit;
    } catch {
      return deepFreeze({ error: 'malformed_cursor', cursor: '' });
    }
    let decoded: CursorPayload | null = null;
    if (cursorInput !== undefined) {
      decoded = typeof cursorInput === 'string' ? decodeCursor(cursorInput) : null;
      if (decoded === null || decoded.q !== query) {
        return deepFreeze({ error: 'malformed_cursor', cursor: echoText(cursorInput) });
      }
    }
    try {
      const residency = ports.residency();
      if (decoded !== null) {
        if (decoded.s !== residency.stageId || decoded.g !== residency.generation) {
          return deepFreeze({ error: 'stale_cursor', cursor: echoText(cursorInput) });
        }
      }
      const after = decoded?.k ?? null;
      const sorted = list()
        .map((record) => ({ record, key: keyOf(record) }))
        .sort((a, b) => compareKeys(a.key, b.key));
      const start =
        after === null ? sorted : sorted.filter((entry) => compareKeys(entry.key, after) > 0);
      const limit = clampLimit(typeof limitInput === 'number' ? limitInput : undefined);
      const chosen = start.slice(0, limit);
      const last = chosen.at(-1);
      const cursor =
        start.length > limit && last !== undefined
          ? encodeCursor({ q: query, s: residency.stageId, g: residency.generation, k: last.key })
          : null;
      return plain({
        stageId: residency.stageId,
        generation: residency.generation,
        records: chosen.map((entry) => entry.record),
        cursor,
      });
    } catch (error: unknown) {
      return portFailure(query, error);
    }
  };

  return deepFreeze({
    version: AGENT_PLAYTEST_CONTRACT_VERSION,
    capabilities: () => CAPABILITIES,
    summary: () => read('summary', ports.summary),
    frameTiming: () => read('frameTiming', ports.frameTiming),
    entities: (request?: PageRequest | null) =>
      page('entities', ports.entities, (record) => [record.semanticId, record.entityId], request),
    props: (request?: PageRequest | null) =>
      page('props', ports.props, (record) => [record.semanticId, record.propId], request),
    lights: (request?: PageRequest | null) =>
      page('lights', ports.lights, (record) => [record.semanticId, record.lightId], request),
    footprints: (request?: PageRequest | null) =>
      page('footprints', ports.footprints, (record) => [record.propId, record.partIndex], request),
    doors: (request?: PageRequest | null) =>
      page('doors', ports.doors, (record) => [record.propId, record.semanticId], request),
  });
}

/** Publishes the contract; configurable so a hot reload can replace it. */
export function installAgentPlaytestContract(target: object, ports: AgentPlaytestPorts): void {
  Object.defineProperty(target, AGENT_PLAYTEST_GLOBAL, {
    value: createAgentPlaytestContract(ports),
    configurable: true,
    enumerable: false,
    writable: false,
  });
}

/** Session view settings that change the drawing without a simulation step. */
export interface DrawnView {
  readonly focusEntityId: string;
  readonly zoomedOut: boolean;
  readonly labMode: boolean;
  readonly freeCamOffset: Vec3;
  readonly cameraFocusOverride: Vec3 | null;
}

/** What `browserMain` records after each `renderer.render`. */
export interface DrawnFrame {
  readonly generation: number;
  readonly renderFrame: RenderFrame;
  readonly view: DrawnView;
}

type ViewSource = Pick<
  PlaySession,
  'getFocusEntityId' | 'isZoomedOut' | 'getLabMode' | 'getFreeCamOffset' | 'getCameraFocusOverride'
>;

function readView(session: ViewSource): DrawnView {
  return {
    focusEntityId: session.getFocusEntityId(),
    zoomedOut: session.isZoomedOut(),
    labMode: session.getLabMode(),
    freeCamOffset: [...session.getFreeCamOffset()],
    cameraFocusOverride: session.getCameraFocusOverride(),
  };
}

function sameView(a: DrawnView, b: DrawnView): boolean {
  return (
    a.focusEntityId === b.focusEntityId &&
    a.zoomedOut === b.zoomedOut &&
    a.labMode === b.labMode &&
    a.freeCamOffset.every((value, index) => value === b.freeCamOffset[index]) &&
    (a.cameraFocusOverride === null
      ? b.cameraFocusOverride === null
      : b.cameraFocusOverride !== null &&
        a.cameraFocusOverride.every((value, index) => value === b.cameraFocusOverride?.[index]))
  );
}

export interface GpuContext {
  getExtension(name: 'WEBGL_debug_renderer_info'): unknown;
  getParameter(parameter: number): unknown;
}

export interface AgentPlaytestHandles {
  readonly packId: string;
  readonly theme: EpochVisualTheme;
  readonly shapes: ShapeLibrary;
  /** The launch stage directory, keyed by space id. */
  readonly stages: ReadonlyMap<string, StageSceneBlueprint>;
  readonly session: PlaySession;
  readonly coordinator: SimulationCoordinator;
  readonly residency: StageResidency<BuiltStageScene>;
  readonly drawnGraph: () => BuiltStageScene | null;
  readonly drawn: () => DrawnFrame | null;
  readonly canvas: {
    readonly clientWidth: number;
    readonly clientHeight: number;
    readonly width: number;
    readonly height: number;
  };
  readonly renderer: {
    readonly info: { readonly render: { readonly calls: number; readonly triangles: number } };
    getPixelRatio(): number;
    getContext(): GpuContext;
  };
  readonly frameReadout: Pick<FrameReadout, 'windowStats'>;
}

function residencyView(state: ReturnType<StageResidency<unknown>['state']>): StageResidencyView {
  return state === 'holding' ? 'warming' : state === 'ready' ? 'drawing' : state;
}

function addOrigin(local: Vec3, origin: Vec3): Vec3 {
  return [local[0] + origin[0], local[1] + origin[1], local[2] + origin[2]];
}

/** Reads the GPU string every call, since macOS can switch GPUs while the page runs. */
function readGpu(context: GpuContext): string | null {
  if (context.getExtension('WEBGL_debug_renderer_info') === null) return null;
  const value = context.getParameter(UNMASKED_RENDERER_WEBGL);
  return typeof value === 'string' ? value : null;
}

function themePalette(theme: EpochVisualTheme): Record<string, string> {
  const palette: Record<string, string> = {};
  for (const [role, value] of Object.entries(theme)) {
    if (role.endsWith('Hex') && typeof value === 'string') palette[role] = value;
  }
  return palette;
}

/** A placed footprint's ground frame, and the stage origin that turns drawn points into world. */
export interface FootprintFrame {
  readonly center: readonly [number, number];
  readonly yawRadians: number;
  readonly origin: Vec3;
}

/** World-space vertex bounds of every mesh under `root`, from existing `matrixWorld`s only. */
export class VertexBounds {
  private readonly scratch = new THREE.Vector3();
  private readonly clip = new THREE.Vector4();
  public minX = Infinity;
  public maxX = -Infinity;
  public minY = Infinity;
  public maxY = -Infinity;
  public minZ = Infinity;
  public maxZ = -Infinity;
  public screenMinX = Infinity;
  public screenMaxX = -Infinity;
  public screenMinY = Infinity;
  public screenMaxY = -Infinity;
  /** A vertex at or behind the camera plane; the projected rectangle would be wrong. */
  private crossesCamera = false;
  private readonly cosYaw: number;
  private readonly sinYaw: number;
  private localMinX = Infinity;
  private localMaxX = -Infinity;
  private localMinZ = Infinity;
  private localMaxZ = -Infinity;
  private maxRadius = 0;

  public constructor(
    private readonly viewProjection: THREE.Matrix4 | null,
    private readonly cssWidth: number,
    private readonly cssHeight: number,
    private readonly footprint: FootprintFrame | null = null,
  ) {
    this.cosYaw = footprint === null ? 1 : Math.cos(footprint.yawRadians);
    this.sinYaw = footprint === null ? 0 : Math.sin(footprint.yawRadians);
  }

  public addMesh(mesh: THREE.Mesh): void {
    const position = mesh.geometry.getAttribute('position');
    if (position === undefined || position.count === 0) {
      this.addPoint(this.scratch.setFromMatrixPosition(mesh.matrixWorld));
      return;
    }
    for (let index = 0; index < position.count; index += 1) {
      this.scratch
        .set(position.getX(index), position.getY(index), position.getZ(index))
        .applyMatrix4(mesh.matrixWorld);
      this.addPoint(this.scratch);
    }
  }

  public addTree(root: THREE.Object3D): void {
    root.traverse((object) => {
      if (object instanceof THREE.Mesh) this.addMesh(object);
    });
  }

  private addPoint(point: THREE.Vector3): void {
    this.minX = Math.min(this.minX, point.x);
    this.maxX = Math.max(this.maxX, point.x);
    this.minY = Math.min(this.minY, point.y);
    this.maxY = Math.max(this.maxY, point.y);
    this.minZ = Math.min(this.minZ, point.z);
    this.maxZ = Math.max(this.maxZ, point.z);
    if (this.footprint !== null) this.addFootprintPoint(point, this.footprint);
    if (this.viewProjection === null) return;
    this.clip.set(point.x, point.y, point.z, 1).applyMatrix4(this.viewProjection);
    if (this.clip.w <= CLIP_W_EPSILON) {
      this.crossesCamera = true;
      return;
    }
    const x = ((this.clip.x / this.clip.w + 1) / 2) * this.cssWidth;
    const y = ((1 - this.clip.y / this.clip.w) / 2) * this.cssHeight;
    this.screenMinX = Math.min(this.screenMinX, x);
    this.screenMaxX = Math.max(this.screenMaxX, x);
    this.screenMinY = Math.min(this.screenMinY, y);
    this.screenMaxY = Math.max(this.screenMaxY, y);
  }

  /** The point in the footprint's local ground frame, as the movement geometry measures it. */
  private addFootprintPoint(point: THREE.Vector3, frame: FootprintFrame): void {
    const dx = point.x + frame.origin[0] - frame.center[0];
    const dz = point.z + frame.origin[2] - frame.center[1];
    const localX = this.cosYaw * dx - this.sinYaw * dz;
    const localZ = this.sinYaw * dx + this.cosYaw * dz;
    this.localMinX = Math.min(this.localMinX, localX);
    this.localMaxX = Math.max(this.localMaxX, localX);
    this.localMinZ = Math.min(this.localMinZ, localZ);
    this.localMaxZ = Math.max(this.localMaxZ, localZ);
    this.maxRadius = Math.max(this.maxRadius, Math.hypot(dx, dz));
  }

  /** `null` without a footprint frame or any drawn point, rather than an invented zero-size reading. */
  public footprintBounds(): DrawnFootprintBounds | null {
    if (this.footprint === null || this.localMinX > this.localMaxX) return null;
    return {
      center: [this.footprint.center[0], this.footprint.center[1]],
      yawRadians: this.footprint.yawRadians,
      minX: this.localMinX,
      maxX: this.localMaxX,
      minZ: this.localMinZ,
      maxZ: this.localMaxZ,
      maxRadius: this.maxRadius,
    };
  }

  public ground(origin: Vec3): GroundExtent | null {
    if (this.minX > this.maxX) return null;
    return {
      minX: this.minX + origin[0],
      maxX: this.maxX + origin[0],
      minZ: this.minZ + origin[2],
      maxZ: this.maxZ + origin[2],
    };
  }

  public height(origin: Vec3): HeightRange | null {
    if (this.minY > this.maxY) return null;
    return { min: this.minY + origin[1], max: this.maxY + origin[1] };
  }

  /**
   * Clipped to the canvas. `null` when nothing is drawn, nothing lands on the canvas, or the
   * geometry crosses the camera plane, where projecting only the vertices in front would give
   * a rectangle that is too small.
   */
  public screenRect(): ScreenRect | null {
    if (this.crossesCamera || this.screenMinX > this.screenMaxX) return null;
    const left = Math.max(0, this.screenMinX);
    const top = Math.max(0, this.screenMinY);
    const right = Math.min(this.cssWidth, this.screenMaxX);
    const bottom = Math.min(this.cssHeight, this.screenMaxY);
    if (right < left || bottom < top) return null;
    return { x: left, y: top, width: right - left, height: bottom - top };
  }
}

/**
 * Adapts the page's handles to the contract ports. Drawn fields (camera, extents, screen
 * rectangles) are reported only while the stage is drawing and its last draw is at the current
 * residency generation and simulation tick, so a reading never mixes ticks or stages.
 */
export function createAgentPlaytestPorts(handles: AgentPlaytestHandles): AgentPlaytestPorts {
  const { session, coordinator, residency } = handles;

  /**
   * The stage the residency holds. Between a focus change and the next frame's swap the
   * session may already name the next stage; every list follows the residency so records,
   * stage id and cursor generation always describe one stage.
   */
  const residentStage = (): StageSceneBlueprint | null => {
    const stageId = residency.stageId();
    if (stageId === null) return null;
    for (const stage of handles.stages.values()) {
      if (stage.stageId === stageId) return stage;
    }
    return null;
  };

  const facts = (): ResidencyFacts => ({
    stageId: residency.stageId(),
    spaceId: residentStage()?.spaceId ?? null,
    generation: residency.generation(),
    state: residencyView(residency.state()),
  });

  /**
   * The drawn graph and frame when they match the current generation and simulation state.
   * `worldTick` advances only with discrete effects, so simulation time is compared as well:
   * bodies move every fixed step without a tick.
   */
  const currentDraw = (): { graph: BuiltStageScene; frame: DrawnFrame } | null => {
    const graph = handles.drawnGraph();
    const frame = handles.drawn();
    const world = coordinator.getWorldState();
    if (
      graph === null ||
      frame === null ||
      frame.generation !== residency.generation() ||
      frame.renderFrame.worldTick !== world.worldTick ||
      frame.renderFrame.elapsedSimulationSeconds !== world.elapsedSimulationSeconds ||
      !sameView(frame.view, readView(session))
    ) {
      return null;
    }
    return { graph, frame };
  };

  const boundsFor = (draw: { graph: BuiltStageScene } | null): VertexBounds => {
    if (draw === null) return new VertexBounds(null, 0, 0);
    const { camera } = draw.graph;
    const viewProjection = new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    return new VertexBounds(
      viewProjection,
      handles.canvas.clientWidth,
      handles.canvas.clientHeight,
    );
  };

  const originOf = (spaceId: string | null): Vec3 =>
    spaceId === null ? [0, 0, 0] : session.getSpaceOriginFor(spaceId);

  return {
    residency: facts,

    summary: () => {
      const residencyFacts = facts();
      const world = coordinator.getWorldState();
      const focusEntityId = session.getFocusEntityId();
      const focus = world.entities[focusEntityId];
      const draw = currentDraw();
      const origin = residencyFacts.spaceId === null ? null : originOf(residencyFacts.spaceId);
      const camera = draw?.frame.renderFrame.camera;
      return {
        ...residencyFacts,
        packId: handles.packId,
        focusEntityId,
        focusPosition: focus === undefined ? null : focus.position,
        camera:
          camera === undefined || origin === null
            ? null
            : {
                mode: camera.cameraMode,
                position: addOrigin(camera.position, origin),
                target: addOrigin(camera.lookAt, origin),
                fovDegrees: camera.fovDegrees,
              },
        controlYawDegrees:
          camera === undefined || origin === null ? null : camera.controlYawDegrees,
        zoomedOut: session.isZoomedOut(),
        paused: world.paused,
        labMode: session.getLabMode(),
        tick: world.worldTick,
        simulationSeconds: world.elapsedSimulationSeconds,
        frames: {
          positions: 'world',
          units: 'metres',
          up: '+y',
          stageOrigin: origin,
          screenRects: 'canvas_css_pixels',
        },
        canvas: {
          cssWidth: handles.canvas.clientWidth,
          cssHeight: handles.canvas.clientHeight,
          pixelRatio: handles.renderer.getPixelRatio(),
          drawingBufferWidth: handles.canvas.width,
          drawingBufferHeight: handles.canvas.height,
        },
        gpu: readGpu(handles.renderer.getContext()),
        palette: themePalette(handles.theme),
        walkableFloor:
          residencyFacts.spaceId === null ? null : session.getWalkableFloor(residencyFacts.spaceId),
        bodyRadiusMeters: DIRECT_BODY_RADIUS_METERS,
      };
    },

    entities: () => {
      const spaceId = residentStage()?.spaceId;
      if (spaceId === undefined) return [];
      const draw = currentDraw();
      const origin = originOf(spaceId);
      const registry = coordinator.getRegistry();
      const characterIds = new Set(registry.getAllCharacters().map((character) => character.id));
      const records: EntityRecord[] = [];
      for (const [entityId, entity] of Object.entries(coordinator.getWorldState().entities)) {
        if (entity.spaceId !== spaceId) continue;
        const body = draw?.graph.entityGroups.get(entityId);
        const bounds = boundsFor(body === undefined ? null : draw);
        if (body !== undefined) bounds.addTree(body);
        records.push({
          semanticId: formatCharacterRootSemanticId(entityId),
          entityId,
          characterId: characterIds.has(entityId) ? entityId : null,
          packId: handles.packId,
          position: entity.position,
          screenRect: bounds.screenRect(),
          heightRange: body === undefined ? null : bounds.height(origin),
          drawnTick: body === undefined || draw === null ? null : draw.frame.renderFrame.worldTick,
          drawnSeconds:
            body === undefined || draw === null
              ? null
              : draw.frame.renderFrame.elapsedSimulationSeconds,
        });
      }
      return records;
    },

    props: () => {
      const stage = residentStage();
      if (stage === null) return [];
      const currentDrawn = currentDraw();
      const origin = originOf(stage.spaceId);
      const worldProps = coordinator.getWorldState().props;
      // Placed from the current world props; a portal part is drawn only at the same state.
      const footprints = new Map(
        (currentDrawn === null ? [] : session.getPlacedCollisionFootprints(stage.spaceId)).map(
          (footprint) => [`${footprint.propId}\u0000${String(footprint.partIndex)}`, footprint],
        ),
      );
      return stage.props.map((prop) => {
        // A door change dispatches without a tick, so compare the drawn portal state as well.
        const drawnPose = currentDrawn?.frame.renderFrame.propPoses.find(
          (pose) => pose.propId === prop.propId,
        );
        const draw =
          currentDrawn !== null &&
          (drawnPose?.portalState ?? null) === (worldProps[prop.propId]?.portalState ?? null)
            ? currentDrawn
            : null;
        const group = draw?.graph.propGroups.get(prop.propId);
        const whole = boundsFor(group === undefined ? null : draw);
        // The renderer builds one mesh per shape part, in part order (`buildStagePropGroup`).
        const meshes = group?.children.filter((child) => child instanceof THREE.Mesh) ?? [];
        const shape = resolvePropShape(prop, handles.shapes);
        const parts = (shape.ok ? shape.parts : []).map((_part, partIndex): PropPartRecord => {
          const mesh = meshes[partIndex];
          if (draw === null || mesh === undefined) {
            return {
              partIndex,
              drawnExtent: null,
              drawnFootprintBounds: null,
              heightRange: null,
              drawnTick: null,
              drawnSeconds: null,
            };
          }
          const footprint = footprints.get(`${prop.propId}\u0000${String(partIndex)}`);
          const bounds = new VertexBounds(
            null,
            0,
            0,
            footprint === undefined
              ? null
              : { center: footprint.center, yawRadians: footprint.yawRadians, origin },
          );
          bounds.addMesh(mesh);
          whole.addMesh(mesh);
          return {
            partIndex,
            drawnExtent: bounds.ground(origin),
            drawnFootprintBounds: bounds.footprintBounds(),
            heightRange: bounds.height(origin),
            drawnTick: draw.frame.renderFrame.worldTick,
            drawnSeconds: draw.frame.renderFrame.elapsedSimulationSeconds,
          };
        });
        return {
          semanticId: prop.semanticId,
          propId: prop.propId,
          kitbashId: prop.kitbashId,
          packId: handles.packId,
          isPortal: prop.isPortal,
          // Stage blueprints author prop positions in the world frame (the scene is stage-local).
          position: prop.position,
          yawRadians: prop.yawRadians,
          screenRect: whole.screenRect(),
          parts,
        };
      });
    },

    lights: () => {
      const stage = residentStage();
      if (stage === null) return [];
      const origin = originOf(stage.spaceId);
      // The renderer places a light at its authored position inside the stage-local scene.
      return stage.lights.map((light) => ({
        semanticId: light.semanticId,
        lightId: light.id,
        kind: 'point' as const,
        position: addOrigin(light.position, origin),
        colorHex: light.colorHex,
        intensity: light.intensity,
        falloffDistance: light.falloffDistance,
      }));
    },

    footprints: () => {
      const spaceId = residentStage()?.spaceId;
      return spaceId === undefined ? [] : session.getPlacedCollisionFootprints(spaceId);
    },

    doors: () => {
      const stage = residentStage();
      if (stage === null) return [];
      const props = coordinator.getWorldState().props;
      const blueprints = new Map(
        coordinator
          .getRegistry()
          .getAllProps()
          .map((blueprint) => [blueprint.id, blueprint]),
      );
      return stage.props
        .filter((prop) => prop.isPortal)
        .map((prop) => {
          const blueprint = blueprints.get(prop.propId);
          // A portal blueprint is authored on one side; its target is the far side only when
          // the resident room is the authored side. Read from the far side, the target is the
          // authored room. Like the coordinator's portal edges, a blueprint without both
          // target ids links nothing, so it reports no target.
          const linked =
            blueprint?.portalTargetSpaceId !== undefined &&
            blueprint.portalTargetWaypointId !== undefined;
          const fromAuthoredSide = linked && blueprint.spaceId === stage.spaceId;
          const fromTargetSide = linked && blueprint.portalTargetSpaceId === stage.spaceId;
          return {
            semanticId: prop.semanticId,
            propId: prop.propId,
            portalState: props[prop.propId]?.portalState ?? null,
            targetSpaceId: fromAuthoredSide
              ? (blueprint?.portalTargetSpaceId ?? null)
              : fromTargetSide
                ? (blueprint?.spaceId ?? null)
                : null,
            targetWaypointId: fromAuthoredSide
              ? (blueprint?.portalTargetWaypointId ?? null)
              : fromTargetSide
                ? (blueprint?.waypointId ?? null)
                : null,
          };
        });
    },

    frameTiming: () => {
      const gpu = readGpu(handles.renderer.getContext());
      return {
        ...handles.frameReadout.windowStats(),
        drawCalls: handles.renderer.info.render.calls,
        triangles: handles.renderer.info.render.triangles,
        gpu,
        unrepresentative: gpu === null || SOFTWARE_RENDERER.test(gpu),
      };
    },
  };
}
