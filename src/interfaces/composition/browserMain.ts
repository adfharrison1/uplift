/**
 * Campaign page entry (`src/interfaces/composition/browserMain.ts`).
 *
 * One canvas, one renderer, one animation frame. The boot loop takes a launch payload.
 * The proving-slice pack is the payload passed at startup.
 */
import * as THREE from 'three';
import {
  type CharacterVisualBlueprint,
  type ControlYaw,
  type EpochVisualTheme,
  PlaySession,
  type RenderFrame,
  RenderFrameBuilder,
  type ShapeLibrary,
  type StageSceneBlueprint,
  SimulationCoordinator,
} from '../../application/index.js';
import {
  DEFAULT_HIGHGLASS_VISUAL_THEME,
  STARTER_HOLD_CHARACTER_VISUALS,
  STARTER_HOLD_PACK,
  STARTER_HOLD_SHAPES,
  STARTER_HOLD_STAGE_DIRECTORY,
} from '../../content/index.js';
import {
  EpochModuleRegistry,
  type EpochModulePackInput,
  SAVE_SLOT_SCHEMA_VERSION,
  type SaveSlotEnvelope,
  SaveSlotEnvelopeSchema,
  type SaveSlotRepositoryPort,
  type SaveSlotWriteInput,
  SaveSlotWriteInputSchema,
  type SessionTelemetryPort,
  type TelemetryClock,
  type TelemetryEntry,
  TelemetryEventInputSchema,
  type TelemetryEventInput,
  type TelemetryQueryFilter,
  type TelemetryStreamRecord,
  validateSaveSlotId,
} from '../../domain/index.js';
import { inspectSaveSlotEnvelope } from '../../domain/persistence/SaveSlotRepositoryPort.js';
import {
  type DomAttributeSink,
  InMemoryDomAttributeSink,
  StageInspectorDomMirror,
} from '../hud/StageInspectorDomMirror.js';
import {
  applyRenderFrameToScene,
  type BuiltStageScene,
  buildStageSceneGraph,
  disposeSceneGraph,
  resolveSemanticIdFromObject,
} from '../three/ChiaroscuroStageRenderer.js';
import {
  createCollisionFootprintOverlay,
  shouldShowCollisionFootprints,
} from '../three/CollisionFootprintOverlay.js';
import { createStageResourceCache } from '../three/StageResourceCache.js';
import { createBridgeSaveTransport, readBridgeToken } from './bridgeTransport.js';
import { bindInputEvents, createInputState } from './inputState.js';
import { createInputReadoutLine, createPlayInput } from './playInput.js';
import {
  countPrograms,
  createFrameReadout,
  type FrameReadout,
  type ProgramCounts,
} from './frameReadout.js';
import { createResidentPlayLists, createSpaceTopology } from './residentPlayLists.js';
import {
  cappedDevicePixelRatio,
  createCampaignShell,
  prefersReducedMotion,
} from './shellDocument.js';
import { createStageLab } from './stageLabPanel.js';
import {
  createStageResidency,
  createStageStatus,
  drawableGraph,
  type StageStatusCode,
  stepCampaignFrame,
} from './stageResidency.js';

const TELEMETRY_ENTRY_CAP = 2048;

export interface CampaignLaunch {
  readonly pack: EpochModulePackInput;
  readonly stages: ReadonlyMap<string, StageSceneBlueprint>;
  readonly shapes: ShapeLibrary;
  readonly characterVisuals: ReadonlyArray<CharacterVisualBlueprint>;
  readonly theme: EpochVisualTheme;
  readonly focusEntityId: string;
}

/** A dedicated live region keeps save results independent of per-frame play status. */
export function createBridgeSaveStatus(panel: HTMLElement): (message: string) => void {
  const status = panel.ownerDocument.createElement('p');
  status.dataset['bridgeSaveStatus'] = '';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  panel.append(status);
  return (message): void => {
    status.textContent = message;
  };
}

/** Dev frame readout text plus a reset-peak command; not a live region, since it updates often. */
export function createFrameReadoutLine(
  panel: HTMLElement,
  readout: Pick<FrameReadout, 'resetPeak'>,
): (text: string) => void {
  const line = panel.ownerDocument.createElement('p');
  line.dataset['devReadout'] = 'frame';
  line.style.whiteSpace = 'pre-line';
  const reset = panel.ownerDocument.createElement('button');
  reset.type = 'button';
  reset.dataset['devReadout'] = 'reset';
  reset.textContent = 'reset peak';
  reset.addEventListener('click', () => {
    readout.resetPeak();
  });
  panel.append(line, reset);
  return (text): void => {
    line.textContent = text;
  };
}

export function bootCampaignPage(
  ownerDocument: Document,
  ownerWindow: Window,
  launch: CampaignLaunch,
): void {
  const shell = createCampaignShell();
  shell.registerDevHudPanel('stage');
  const { canvas } = shell.mount(ownerDocument, ownerDocument.body);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  const resize = (): void => {
    renderer.setPixelRatio(cappedDevicePixelRatio(ownerWindow.devicePixelRatio));
    renderer.setSize(ownerWindow.innerWidth, ownerWindow.innerHeight, false);
  };
  resize();
  ownerWindow.addEventListener('resize', resize);

  const registry = new EpochModuleRegistry();
  registry.registerPack(launch.pack);
  const clock = browserClock(ownerWindow);
  const telemetry = new BrowserSessionTelemetry(clock);
  const coordinator = new SimulationCoordinator({
    epochId: launch.pack.epochId,
    registry,
    telemetry,
    saveRepository: new BrowserSaveRepository(clock),
    clock,
  });
  const session = new PlaySession(coordinator, new RenderFrameBuilder(), {
    stages: launch.stages,
    shapes: launch.shapes,
    characterVisuals: launch.characterVisuals,
    theme: launch.theme,
    focusEntityId: launch.focusEntityId,
  });

  const stagePanel = ownerDocument.querySelector('[data-dev-hud-panel="stage"]');
  const reportStage: (code: StageStatusCode | null) => void =
    stagePanel instanceof HTMLElement ? createStageStatus(stagePanel) : (): void => undefined;
  // One cache for the page, so a room change reuses the resources both rooms share.
  const resources = createStageResourceCache();
  const footprintOverlays = new WeakMap<
    BuiltStageScene,
    ReturnType<typeof createCollisionFootprintOverlay>
  >();
  const residency = createStageResidency<BuiltStageScene>({
    build: (stage) => {
      const graph = buildStageSceneGraph({
        theme: launch.theme,
        stage,
        shapes: launch.shapes,
        characterVisuals: launch.characterVisuals,
        resources,
      });
      try {
        const overlay = createCollisionFootprintOverlay(
          session.getNonPortalCollisionFootprints(stage.spaceId),
          session.getSpaceOriginFor(stage.spaceId),
          resources.lease(),
        );
        graph.scene.add(overlay.group);
        footprintOverlays.set(graph, overlay);
        return graph;
      } catch (error: unknown) {
        disposeSceneGraph(graph.scene);
        resources.sweep();
        throw error;
      }
    },
    release: (graph) => {
      footprintOverlays.get(graph)?.dispose();
      footprintOverlays.delete(graph);
      disposeSceneGraph(graph.scene);
    },
    warm: (graph) => renderer.compileAsync(graph.scene, graph.camera),
    sweep: () => {
      resources.sweep();
    },
    report: reportStage,
  });
  residency.swap(session.getResidentStage());
  const drawnGraph = (): BuiltStageScene | null => drawableGraph(residency);

  const mirror = new StageInspectorDomMirror(
    stagePanel instanceof HTMLElement
      ? elementAttributeSink(stagePanel)
      : new InMemoryDomAttributeSink(),
  );
  const setSaveStatus =
    stagePanel instanceof HTMLElement
      ? createBridgeSaveStatus(stagePanel)
      : (_message: string): void => undefined;
  const lab = createStageLab({
    mirror,
    isPaused: () => coordinator.getWorldState().paused,
    getStage: () => session.getResidentStage(),
    getVisuals: () => launch.characterVisuals,
    requestPortal: (propId, portalState) => input.requestPortal(propId, portalState),
    transport: createBridgeSaveTransport({
      getToken: () => readBridgeToken(ownerDocument),
      fetch: (url, init) => ownerWindow.fetch(url, init),
      setStatus: setSaveStatus,
    }),
  });
  let pointer = { x: 0, y: 0 };
  const playLists = createResidentPlayLists({
    focusSpaceId: () => coordinator.getWorldState().entities[session.getFocusEntityId()]?.spaceId,
    entities: () => coordinator.getWorldState().entities,
    ...createSpaceTopology(registry.getAllSpaces()),
  });
  const input = createPlayInput({
    session,
    isPaused: () => coordinator.getWorldState().paused,
    isLabMode: () => session.getLabMode(),
    waypointIds: () => playLists.waypointIds(),
    entityIds: () => playLists.entityIds(),
    readPortalState: (propId) => coordinator.getWorldState().props[propId]?.portalState,
    raycastFloor: () => raycastFloor(pointer, canvas, drawnGraph()),
    raycastPortal: () => raycastPortal(pointer, canvas, drawnGraph(), session.getResidentStage()),
    raycastPick: () => raycastPick(pointer, canvas, drawnGraph()),
    onPick: (semanticId) => {
      lab.pick(semanticId, session.getLabMode() ? 'debug_free_cam' : 'tracking_volume');
    },
    onLabModeChange: (enabled) => {
      if (!enabled) {
        lab.clearSelection();
      }
    },
    onFocusStage: (releasedStageId) => {
      if (releasedStageId === null) {
        return;
      }
      try {
        residency.swap(session.getResidentStage());
      } catch {
        reportStage('stage_build_failed');
      }
    },
  });
  const frameReadout = createFrameReadout();
  let programsCreated = 0;
  let setFrameReadout: ((text: string) => void) | null = null;
  let setInputReadout: ((text: string) => void) | null = null;
  let visibilityChangedAtMs = Number.NEGATIVE_INFINITY;
  ownerDocument.addEventListener('visibilitychange', () => {
    visibilityChangedAtMs = ownerWindow.performance.now();
  });
  const readPrograms = (): ProgramCounts => {
    const programs = countPrograms(renderer.info.programs, programsCreated);
    programsCreated = programs.created;
    return programs;
  };
  if (stagePanel instanceof HTMLElement) {
    input.attach(stagePanel);
    lab.attach(stagePanel);
    setFrameReadout = createFrameReadoutLine(stagePanel, frameReadout);
    setInputReadout = createInputReadoutLine(stagePanel);
  }
  canvas.addEventListener('pointerdown', (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    input.pointerDown();
  });
  const inputState = createInputState();
  bindInputEvents(inputState, { window: ownerWindow, document: ownerDocument });
  // The previous render frame's control yaw; this frame's camera is not built yet.
  let control: ControlYaw | null = null;

  // Development builds record what was drawn, so agent readings can detect a lagging draw.
  const drawnFrames = import.meta.env.DEV
    ? createDrawnFrameRecorder(session, () => residency.generation())
    : null;

  let previousMs = ownerWindow.performance.now();
  const onFrame = (nowMs: number): void => {
    const dtSeconds = computeFrameDeltaSeconds(previousMs, nowMs);
    // An interval spent hidden, or spanning a visibility change, measures the browser, not the page.
    if (ownerDocument.hidden || visibilityChangedAtMs > previousMs) {
      frameReadout.skipNext();
    }
    frameReadout.record(nowMs, nowMs - previousMs);
    previousMs = nowMs;
    // Input first, so a pause or zoom pressed now affects this frame's tick and render.
    // Empty while warming, paused or in lab mode, so the session clears the body's steer then.
    const steer = input.applyInputFrame(inputState.fold(), {
      control,
      currentStageId: residency.stageId(),
      canDraw: residency.canDraw(),
      dtSeconds,
    });
    const outcome = stepCampaignFrame({
      session,
      residency,
      dtSeconds,
      input: {
        reduceMotionAndFlashing: prefersReducedMotion((query) => ownerWindow.matchMedia(query)),
        aspect: ownerWindow.innerHeight > 0 ? ownerWindow.innerWidth / ownerWindow.innerHeight : 1,
        steer,
      },
      apply: (graph, renderFrame) => {
        footprintOverlays
          .get(graph)
          ?.setVisible(
            shouldShowCollisionFootprints(session.getLabMode(), lab.collisionFootprintsVisible()),
          );
        drawnFrames?.apply(renderFrame);
        const selection = lab.selection();
        applyRenderFrameToScene(
          graph,
          {
            ...renderFrame,
            domMirror: {
              ...renderFrame.domMirror,
              hoveredSemanticId: selection,
              selectedSemanticId: selection,
            },
          },
          launch.theme,
        );
      },
      render: (graph) => {
        renderer.render(graph.scene, graph.camera);
        drawnFrames?.render();
      },
      clear: () => {
        renderer.clear();
      },
      now: () => ownerWindow.performance.now(),
    });
    if (outcome.roomChangeWorkMs !== null) {
      frameReadout.recordRoomChange(outcome.roomChangeWorkMs);
    }
    const rendered = outcome.result.renderFrame;
    const renderedStage = outcome.result.residentStage;
    control =
      rendered === null || renderedStage === null
        ? null
        : { stageId: renderedStage.stageId, yawDegrees: rendered.camera.controlYawDegrees };
    input.sync();
    setInputReadout?.(input.inputReadout());
    if (setFrameReadout !== null) {
      const readoutText = frameReadout.publish(nowMs, readPrograms);
      if (readoutText !== null) {
        setFrameReadout(readoutText);
      }
    }
  };
  if (import.meta.env.DEV) {
    loadAgentPlaytestContract(
      () => import('./agentPlaytestContract.js'),
      (contract) => {
        contract.installAgentPlaytestContract(
          globalThis,
          contract.createAgentPlaytestPorts({
            packId: launch.pack.packId,
            theme: launch.theme,
            shapes: launch.shapes,
            session,
            coordinator,
            residency,
            drawnGraph,
            stages: launch.stages,
            drawn: () => drawnFrames?.drawn() ?? null,
            canvas,
            renderer,
            frameReadout,
          }),
        );
      },
      (error) => {
        recordAgentPlaytestLoadFailure(telemetry, launch.pack.epochId, error);
      },
    );
  }
  startCampaignFrameLoop(ownerWindow, onFrame, (error) => {
    const message = error instanceof Error ? error.message : 'frame_error';
    const panel = ownerDocument.querySelector('[data-dev-hud-panel="stage"]');
    const status = panel?.querySelector('[data-play-status="status"]');
    if (status instanceof HTMLElement) {
      status.textContent = `frame_error: ${message}`;
    }
  });
}

/**
 * Loads the development agent playtest contract without blocking boot. A rejected load or a
 * failing install goes to `onFailure` and never reaches the frame loop.
 */
export function loadAgentPlaytestContract<M>(
  load: () => Promise<M>,
  install: (module: M) => void,
  onFailure: (error: unknown) => void,
): void {
  void Promise.resolve()
    .then(load)
    .then(install)
    .catch((error: unknown) => {
      onFailure(error);
    });
}

type DrawnViewSource = Pick<
  PlaySession,
  'getFocusEntityId' | 'isZoomedOut' | 'getLabMode' | 'getFreeCamOffset' | 'getCameraFocusOverride'
>;

/**
 * Records the frame applied this animation frame and, after `renderer.render`, the drawn frame,
 * residency generation and the session view settings that change the drawing without a step.
 * The agent playtest contract compares them with the live state before trusting drawn readings.
 */
export function createDrawnFrameRecorder(
  session: DrawnViewSource,
  generation: () => number,
): {
  readonly apply: (frame: RenderFrame) => void;
  readonly render: () => void;
  readonly drawn: () => {
    readonly generation: number;
    readonly renderFrame: RenderFrame;
    readonly view: {
      readonly focusEntityId: string;
      readonly zoomedOut: boolean;
      readonly labMode: boolean;
      readonly freeCamOffset: readonly [number, number, number];
      readonly cameraFocusOverride: readonly [number, number, number] | null;
    };
  } | null;
} {
  let applied: RenderFrame | null = null;
  let drawn: ReturnType<ReturnType<typeof createDrawnFrameRecorder>['drawn']> = null;
  return {
    apply: (frame) => {
      applied = frame;
    },
    render: () => {
      if (applied === null) return;
      const offset = session.getFreeCamOffset();
      drawn = {
        generation: generation(),
        renderFrame: applied,
        view: {
          focusEntityId: session.getFocusEntityId(),
          zoomedOut: session.isZoomedOut(),
          labMode: session.getLabMode(),
          freeCamOffset: [offset[0], offset[1], offset[2]],
          cameraFocusOverride: session.getCameraFocusOverride(),
        },
      };
    },
    drawn: () => drawn,
  };
}

/** Records a contract load failure in the session telemetry sink, never throwing. */
export function recordAgentPlaytestLoadFailure(
  telemetry: Pick<SessionTelemetryPort, 'record'>,
  epochId: string,
  error: unknown,
): void {
  try {
    telemetry.record({
      epochId,
      worldTick: 0,
      level: 'warn',
      category: 'dev_tools',
      actorId: 'agent_playtest_contract',
      action: 'load_failed',
      message: error instanceof Error ? error.message : String(error),
    });
  } catch {
    // Diagnostics must not disturb the page.
  }
}

/** Wall-clock delta between animation frames (seconds), matching the campaign loop. */
export function computeFrameDeltaSeconds(previousMs: number, nowMs: number): number {
  return Math.max(0, (nowMs - previousMs) / 1000);
}

/** Schedules the campaign loop and re-arms the next frame even when a tick throws. */
export function startCampaignFrameLoop(
  ownerWindow: Pick<Window, 'requestAnimationFrame'>,
  onFrame: (nowMs: number) => void,
  onError: (error: unknown) => void,
): void {
  const tick = (nowMs: number): void => {
    try {
      onFrame(nowMs);
    } catch (error) {
      onError(error);
    } finally {
      ownerWindow.requestAnimationFrame(tick);
    }
  };
  ownerWindow.requestAnimationFrame(tick);
}

function elementAttributeSink(element: HTMLElement): DomAttributeSink {
  return {
    setAttribute(name: string, value: string): void {
      element.setAttribute(name, value);
    },
    getAttribute(name: string): string | null {
      return element.getAttribute(name);
    },
    removeAttribute(name: string): void {
      element.removeAttribute(name);
    },
  };
}

function pointerIntersections(
  pointer: { readonly x: number; readonly y: number },
  canvas: HTMLCanvasElement,
  built: BuiltStageScene | null,
): THREE.Intersection[] {
  if (built === null) {
    return [];
  }
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return [];
  }
  const ndc = new THREE.Vector2(
    ((pointer.x - rect.left) / rect.width) * 2 - 1,
    -((pointer.y - rect.top) / rect.height) * 2 + 1,
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, built.camera);
  return raycaster
    .intersectObject(built.stageRoot, true)
    .filter((hit) => objectIsVisible(hit.object));
}

function objectIsVisible(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object;
  while (current !== null) {
    if (!current.visible) {
      return false;
    }
    current = current.parent;
  }
  return true;
}

function raycastPick(
  pointer: { readonly x: number; readonly y: number },
  canvas: HTMLCanvasElement,
  built: BuiltStageScene | null,
): { readonly semanticId: string } | null {
  for (const hit of pointerIntersections(pointer, canvas, built)) {
    const semanticId = resolveSemanticIdFromObject(hit.object);
    if (semanticId !== null) {
      return { semanticId };
    }
  }
  return null;
}

function raycastPortal(
  pointer: { readonly x: number; readonly y: number },
  canvas: HTMLCanvasElement,
  built: BuiltStageScene | null,
  stage: StageSceneBlueprint | null,
): { readonly propId: string; readonly semanticId: string } | null {
  if (stage === null) {
    return null;
  }
  for (const hit of pointerIntersections(pointer, canvas, built)) {
    const semanticId = resolveSemanticIdFromObject(hit.object);
    if (semanticId === null) {
      continue;
    }
    const prop = stage.props.find(
      (candidate) => candidate.semanticId === semanticId && candidate.isPortal,
    );
    if (prop !== undefined) {
      return { propId: prop.propId, semanticId };
    }
  }
  return null;
}

function raycastFloor(
  pointer: { readonly x: number; readonly y: number },
  canvas: HTMLCanvasElement,
  built: BuiltStageScene | null,
): { readonly x: number; readonly z: number } | null {
  for (const hit of pointerIntersections(pointer, canvas, built)) {
    const semanticId = resolveSemanticIdFromObject(hit.object);
    if (semanticId !== null && semanticId.endsWith('.floor')) {
      return { x: hit.point.x, z: hit.point.z };
    }
  }
  return null;
}

function browserClock(ownerWindow: Window): TelemetryClock {
  const startedMs = ownerWindow.performance.now();
  return {
    nowIso(): string {
      return new Date().toISOString();
    },
    elapsedSessionMs(): number {
      return Math.max(0, ownerWindow.performance.now() - startedMs);
    },
  };
}

class BrowserSessionTelemetry implements SessionTelemetryPort {
  private sessionId = 'browser-session';
  private sequence = 0;
  private readonly entries: TelemetryEntry[] = [];

  public constructor(private clock: TelemetryClock) {}

  public getSessionId(): string {
    return this.sessionId;
  }

  public startNewSession(sessionId: string, clock?: TelemetryClock): void {
    const trimmed = sessionId.trim();
    if (trimmed.length === 0) {
      throw new Error('sessionId must be a non-empty string');
    }
    this.sessionId = trimmed;
    if (clock !== undefined) {
      this.clock = clock;
    }
    this.sequence = 0;
    this.entries.length = 0;
  }

  public record(event: TelemetryEventInput): TelemetryEntry {
    const validated = TelemetryEventInputSchema.parse(event);
    this.sequence += 1;
    const entry: TelemetryEntry = {
      ...validated,
      recordType: 'event',
      sessionId: this.sessionId,
      sequence: this.sequence,
      timestampIso: this.clock.nowIso(),
      elapsedSessionMs: this.clock.elapsedSessionMs(),
    };
    this.entries.push(entry);
    if (this.entries.length > TELEMETRY_ENTRY_CAP) {
      this.entries.splice(0, this.entries.length - TELEMETRY_ENTRY_CAP);
    }
    return entry;
  }

  public compact(retentionWindowMs: number): void {
    void retentionWindowMs;
  }

  public query(filter?: TelemetryQueryFilter): ReadonlyArray<TelemetryStreamRecord> {
    if (filter === undefined) {
      return [...this.entries];
    }
    return this.entries.filter((entry) => entryMatches(entry, filter));
  }
}

function entryMatches(entry: TelemetryEntry, filter: TelemetryQueryFilter): boolean {
  if (filter.level !== undefined && entry.level !== filter.level) {
    return false;
  }
  if (filter.category !== undefined && entry.category !== filter.category) {
    return false;
  }
  if (filter.actorId !== undefined && entry.actorId !== filter.actorId) {
    return false;
  }
  if (filter.acteeId !== undefined && entry.acteeId !== filter.acteeId) {
    return false;
  }
  if (filter.action !== undefined && entry.action !== filter.action) {
    return false;
  }
  if (filter.minTick !== undefined && entry.worldTick < filter.minTick) {
    return false;
  }
  if (filter.maxTick !== undefined && entry.worldTick > filter.maxTick) {
    return false;
  }
  if (filter.hasAiReasoning === true && entry.aiReasoning === undefined) {
    return false;
  }
  if (filter.hasAiReasoning === false && entry.aiReasoning !== undefined) {
    return false;
  }
  return true;
}

export class BrowserSaveRepository implements SaveSlotRepositoryPort {
  private readonly slots = new Map<string, SaveSlotEnvelope>();

  public constructor(private readonly clock: TelemetryClock) {}

  public saveSlot(input: SaveSlotWriteInput): SaveSlotEnvelope {
    const slotId = validateSaveSlotId(input.slotId);
    const parsed = SaveSlotWriteInputSchema.parse(input);
    const envelope = SaveSlotEnvelopeSchema.parse({
      ...parsed,
      slotId,
      schemaVersion: SAVE_SLOT_SCHEMA_VERSION,
      savedAtIso: parsed.savedAtIso ?? this.clock.nowIso(),
    });
    const inspected = inspectSaveSlotEnvelope(envelope, slotId);
    if (inspected.envelope === undefined) {
      throw new Error(
        `Invalid save slot '${slotId}': ${inspected.listing.readable ? 'unknown' : inspected.listing.reason}`,
      );
    }
    this.slots.set(slotId, structuredClone(inspected.envelope));
    return structuredClone(inspected.envelope);
  }

  public loadSlot(slotId: string): SaveSlotEnvelope {
    const validId = validateSaveSlotId(slotId);
    const envelope = this.slots.get(validId);
    if (envelope === undefined) {
      throw new Error(`Save slot '${validId}' does not exist`);
    }
    const inspected = inspectSaveSlotEnvelope(envelope, validId);
    if (inspected.envelope === undefined) {
      throw new Error(
        `Corrupted save slot '${validId}': ${inspected.listing.readable ? 'unknown' : inspected.listing.reason}`,
      );
    }
    return structuredClone(inspected.envelope);
  }

  public listSlots(
    expectedIdentity?: Parameters<SaveSlotRepositoryPort['listSlots']>[0],
  ): ReturnType<SaveSlotRepositoryPort['listSlots']> {
    return [...this.slots.values()]
      .map(
        (envelope) => inspectSaveSlotEnvelope(envelope, envelope.slotId, expectedIdentity).listing,
      )
      .sort((a, b) => (a.slotId < b.slotId ? -1 : a.slotId > b.slotId ? 1 : 0));
  }

  public deleteSlot(slotId: string): boolean {
    return this.slots.delete(validateSaveSlotId(slotId));
  }
}

if (typeof document !== 'undefined') {
  bootCampaignPage(document, window, {
    pack: STARTER_HOLD_PACK,
    stages: new Map(Object.entries(STARTER_HOLD_STAGE_DIRECTORY)),
    shapes: STARTER_HOLD_SHAPES,
    characterVisuals: STARTER_HOLD_CHARACTER_VISUALS,
    theme: DEFAULT_HIGHGLASS_VISUAL_THEME,
    focusEntityId: 'char_player_operative',
  });
}
