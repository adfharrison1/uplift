import { z } from 'zod';
import {
  hashScenarioCheckpoint,
  type EpochModuleRegistry,
  type SaveSlotRepositoryPort,
  SeededRandom,
  type SessionTelemetryPort,
  type SimulationPacingConfig,
  type TelemetryClock,
  WorldEffectSchema,
} from '../../domain/index.js';
import { SimulationCoordinator } from '../simulation/SimulationCoordinator.js';

export const SCENARIO_SCRIPT_VERSION = 1 as const;

const ScenarioTickStepSchema = z.strictObject({
  type: z.literal('tick'),
  dtSeconds: z.union([z.nan(), z.number()]),
});

const ScenarioDispatchStepSchema = z.strictObject({
  type: z.literal('dispatch'),
  effects: z.array(WorldEffectSchema).min(1),
});

const ScenarioSaveStepSchema = z.strictObject({
  type: z.literal('save'),
  slotId: z.string().min(1),
});

const ScenarioLoadStepSchema = z.strictObject({
  type: z.literal('load'),
  slotId: z.string().min(1),
});

const ScenarioPauseStepSchema = z.strictObject({
  type: z.literal('pause'),
  paused: z.boolean(),
});

const ScenarioDrawRngStepSchema = z.strictObject({
  type: z.literal('draw_rng'),
});

export const ScenarioScriptStepSchema = z.discriminatedUnion('type', [
  ScenarioTickStepSchema,
  ScenarioDispatchStepSchema,
  ScenarioSaveStepSchema,
  ScenarioLoadStepSchema,
  ScenarioPauseStepSchema,
  ScenarioDrawRngStepSchema,
]);

export type ScenarioScriptStep = z.infer<typeof ScenarioScriptStepSchema>;

export const ScenarioScriptSchema = z.strictObject({
  version: z.literal(SCENARIO_SCRIPT_VERSION),
  steps: z.array(ScenarioScriptStepSchema).min(1),
});

export type ScenarioScript = z.infer<typeof ScenarioScriptSchema>;

export interface RunScenarioConfig {
  readonly epochId: string;
  readonly registry: EpochModuleRegistry;
  readonly telemetry: SessionTelemetryPort;
  readonly saveRepository: SaveSlotRepositoryPort;
  readonly clock: TelemetryClock;
  readonly seed: number;
  readonly pacingConfig?: SimulationPacingConfig | undefined;
  readonly script: ScenarioScript;
  readonly checkpoints?: readonly number[] | undefined;
}

export interface RunScenarioResult {
  readonly checkpointDigests: Readonly<Record<number, string>>;
  readonly tickFrames: number;
}

export function parseScenarioScript(input: unknown): ScenarioScript {
  return ScenarioScriptSchema.parse(input);
}

function assertFiniteTickDt(dtSeconds: number): void {
  if (!Number.isFinite(dtSeconds)) {
    throw new RangeError(`Non-finite tick dtSeconds: ${String(dtSeconds)}`);
  }
}

function recordCheckpoint(
  checkpointDigests: Record<number, string>,
  checkpoints: ReadonlySet<number>,
  tickFrame: number,
  coordinator: SimulationCoordinator,
): void {
  if (!checkpoints.has(tickFrame)) {
    return;
  }
  checkpointDigests[tickFrame] = hashScenarioCheckpoint(
    coordinator.getWorldState(),
    coordinator.getRng().getState(),
  );
}

/**
 * Runs a versioned headless script against `SimulationCoordinator.tick` and fixed-step pacing.
 */
export function runScenario(config: RunScenarioConfig): RunScenarioResult {
  const parsedScript = ScenarioScriptSchema.parse(config.script);
  const coordinator = new SimulationCoordinator({
    epochId: config.epochId,
    registry: config.registry,
    telemetry: config.telemetry,
    saveRepository: config.saveRepository,
    clock: config.clock,
    rng: new SeededRandom(config.seed),
    pacingConfig: config.pacingConfig,
  });
  const checkpoints = new Set(config.checkpoints ?? []);
  const checkpointDigests: Record<number, string> = Object.create(null) as Record<number, string>;
  let tickFrame = 0;

  for (const step of parsedScript.steps) {
    switch (step.type) {
      case 'tick': {
        assertFiniteTickDt(step.dtSeconds);
        coordinator.tick(step.dtSeconds);
        tickFrame += 1;
        recordCheckpoint(checkpointDigests, checkpoints, tickFrame, coordinator);
        break;
      }
      case 'dispatch': {
        coordinator.dispatchEffects(step.effects);
        break;
      }
      case 'save':
        coordinator.saveToSlot(step.slotId);
        break;
      case 'load':
        coordinator.loadFromSlot(step.slotId);
        break;
      case 'pause':
        coordinator.setPaused(step.paused);
        break;
      case 'draw_rng':
        coordinator.getRng().nextUint32();
        break;
      default: {
        const unreachable: never = step;
        throw new TypeError(`Unsupported scenario step: ${JSON.stringify(unreachable)}`);
      }
    }
  }

  return { checkpointDigests, tickFrames: tickFrame };
}
