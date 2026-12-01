/**
 * Pure Deterministic WorldEffect Reducer (`src/domain/simulation/WorldEffectReducer.ts`).
 *
 * Applies discrete `WorldEffect` commands immutably to a `WorldState` snapshot,
 * including anti-thundering-herd stimulus backoff, emergency vice compounding,
 * inertia pillar collapse, pressure stock clamping, illicit fund mode insertion,
 * orbital delta spend, custom state slices, and legacy scars.
 */
import { defineStateSlice } from '../core/StateSliceRegistry.js';
import type { DiscoveryLayer } from '../registries/EpochBlueprints.js';
import { phaseRemainingForTarget, withCognitivePhase } from './cognitivePhaseTransitions.js';
import { withHopMetersOnPath } from './WaypointNavigator.js';
import {
  type EntitySimulationState,
  isValidDirectSteer,
  type PendingStimulus,
  type PropSimulationState,
  type WorldEffect,
  WorldEffectSchema,
  type WorldState,
} from './WorldState.js';

export const MAX_EMITTED_AUDIO_CUES = 128 as const;
export const MAX_PENDING_STIMULI_PER_ENTITY = 32 as const;
const MAX_BACKOFF_EXPONENT = 64 as const;
const FORBIDDEN_PATCH_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

const DISCOVERY_RANK: Readonly<Record<DiscoveryLayer, number>> = {
  noticed: 1,
  assayed: 2,
  attributed: 3,
  theorized: 4,
};

export const WORLD_EFFECT_REJECTION_REASON_CODES = [
  'unknown_entity',
  'unknown_prop',
  'invalid_effect',
  'orbital_phase_invalid',
  'orbital_delta_insufficient',
  'zero_speed_locomotion',
  'not_direct_body',
  'invalid_steer',
  'direct_body',
] as const;

export type WorldEffectRejectionReasonCode = (typeof WORLD_EFFECT_REJECTION_REASON_CODES)[number];

export interface RejectedWorldEffect {
  readonly effect: unknown;
  readonly reasonCode: WorldEffectRejectionReasonCode;
}

export interface WorldEffectReducerResult {
  readonly state: WorldState;
  readonly appliedEffects: ReadonlyArray<WorldEffect>;
  readonly rejectedEffects: ReadonlyArray<RejectedWorldEffect>;
}

type ApplySingleWorldEffectOutcome =
  | { readonly kind: 'applied'; readonly state: WorldState }
  | { readonly kind: 'rejected'; readonly reasonCode: WorldEffectRejectionReasonCode };

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function appliedState(state: WorldState): ApplySingleWorldEffectOutcome {
  return { kind: 'applied', state };
}

function rejectEffect(reasonCode: WorldEffectRejectionReasonCode): ApplySingleWorldEffectOutcome {
  return { kind: 'rejected', reasonCode };
}

function maxDiscoveryLayer(
  current: DiscoveryLayer | null,
  candidate: DiscoveryLayer,
): DiscoveryLayer {
  if (current === null) {
    return candidate;
  }
  return DISCOVERY_RANK[candidate] > DISCOVERY_RANK[current] ? candidate : current;
}

function applySingleWorldEffect(
  state: WorldState,
  effect: WorldEffect,
): ApplySingleWorldEffectOutcome {
  switch (effect.type) {
    case 'set_paused': {
      return appliedState({
        ...state,
        paused: effect.paused,
      });
    }

    case 'set_separation_weight': {
      const entity = state.entities[effect.entityId];
      if (entity === undefined) {
        return rejectEffect('unknown_entity');
      }
      return appliedState({
        ...state,
        entities: {
          ...state.entities,
          [entity.entityId]: {
            ...entity,
            separationWeight: effect.weight,
          },
        },
      });
    }

    case 'set_direct_steer': {
      const entity = state.entities[effect.entityId];
      if (entity === undefined) {
        return rejectEffect('unknown_entity');
      }
      if (entity.locomotionMode !== 'direct') {
        return rejectEffect('not_direct_body');
      }
      if (effect.steer !== null && (effect.turn !== null || !isValidDirectSteer(effect.steer))) {
        return rejectEffect('invalid_steer');
      }
      // Cleared fields are left out, never written as `undefined`, so saves and hashes stay valid.
      const { directSteer: _steer, directTurn: _turn, ...rest } = entity;
      void _steer;
      void _turn;
      const steered: EntitySimulationState = {
        ...rest,
        activePath: [],
        ...(effect.steer !== null ? { directSteer: [effect.steer[0], effect.steer[1]] } : {}),
        ...(effect.turn !== null ? { directTurn: effect.turn } : {}),
      };
      return appliedState({
        ...state,
        entities: {
          ...state.entities,
          [entity.entityId]:
            steered.cognitivePhase === 'moving' ? withCognitivePhase(steered, 'idle') : steered,
        },
      });
    }

    case 'move_entity_to_waypoint': {
      const entity = state.entities[effect.entityId];
      if (entity === undefined) {
        return rejectEffect('unknown_entity');
      }
      if (entity.locomotionMode === 'direct') {
        return rejectEffect('direct_body');
      }
      if (!(entity.walkSpeedMetersPerSec > 0)) {
        return rejectEffect('zero_speed_locomotion');
      }
      const toPhase = entity.cognitivePhase === 'deliberating' ? 'deliberating' : 'moving';
      const updatedEntity = withCognitivePhase(entity, toPhase, {
        activePath: withHopMetersOnPath(entity.position, effect.path),
      });
      return appliedState({
        ...state,
        entities: {
          ...state.entities,
          [entity.entityId]: updatedEntity,
        },
      });
    }

    case 'set_cognitive_phase': {
      const entity = state.entities[effect.entityId];
      if (entity === undefined) {
        return rejectEffect('unknown_entity');
      }
      const isTimedPhase =
        effect.phase === 'deliberating' ||
        effect.phase === 'performing_dwell' ||
        effect.phase === 'cooldown';
      const scaledDuration = isTimedPhase
        ? effect.durationSeconds * state.pacingConfig.deliberationScale
        : 0;
      const toPhase = effect.phase;
      const isTimedBehaviorPhase =
        toPhase === 'deliberating' || toPhase === 'performing_dwell' || toPhase === 'cooldown';
      const updatedEntity = withCognitivePhase(entity, toPhase, {
        phaseRemainingSeconds: phaseRemainingForTarget(toPhase, scaledDuration),
        ...(effect.requiresExternalTrigger !== undefined
          ? { requiresExternalTrigger: effect.requiresExternalTrigger }
          : {}),
        ...(isTimedBehaviorPhase && effect.behaviorId !== undefined
          ? { activeBehaviorId: effect.behaviorId }
          : {}),
        ...(isTimedBehaviorPhase && effect.dwellSeconds !== undefined
          ? { pendingDwellSeconds: effect.dwellSeconds }
          : {}),
        ...(isTimedBehaviorPhase && effect.cooldownSeconds !== undefined
          ? { pendingCooldownSeconds: effect.cooldownSeconds }
          : {}),
      });
      return appliedState({
        ...state,
        entities: {
          ...state.entities,
          [entity.entityId]: updatedEntity,
        },
      });
    }

    case 'enqueue_npc_stimulus': {
      const entity = state.entities[effect.targetEntityId];
      if (entity === undefined) {
        return rejectEffect('unknown_entity');
      }
      const cappedHop = Math.min(effect.cascadeHopCount, MAX_BACKOFF_EXPONENT);
      const delaySeconds =
        state.pacingConfig.baseDigestionDelaySeconds *
        Math.pow(state.pacingConfig.cascadeBackoffFactor, cappedHop);
      const readyAtElapsedSeconds =
        state.elapsedSimulationSeconds +
        (Number.isFinite(delaySeconds) ? delaySeconds : Number.MAX_SAFE_INTEGER);

      const reachedHopCap = effect.cascadeHopCount >= state.pacingConfig.maxAutonomousCascadeHops;

      const stimulus: PendingStimulus = {
        stimulusId: effect.stimulusId,
        sourceEntityId: effect.sourceEntityId,
        topic: effect.topic,
        cascadeHopCount: effect.cascadeHopCount,
        readyAtElapsedSeconds,
        deliberationSeconds: effect.deliberationSeconds,
        dwellSeconds: effect.dwellSeconds,
        cooldownSeconds: effect.cooldownSeconds,
        requiresExternalTrigger: effect.requiresExternalTrigger || reachedHopCap,
        externalRelease: false,
      };

      const nextStimuli = [...entity.pendingStimuli, stimulus];
      const boundedStimuli =
        nextStimuli.length > MAX_PENDING_STIMULI_PER_ENTITY
          ? nextStimuli.slice(nextStimuli.length - MAX_PENDING_STIMULI_PER_ENTITY)
          : nextStimuli;

      const nextPhase =
        reachedHopCap && entity.cognitivePhase === 'idle'
          ? 'awaiting_trigger'
          : entity.cognitivePhase;

      const updatedEntity: EntitySimulationState = {
        ...entity,
        cognitivePhase: nextPhase,
        requiresExternalTrigger: entity.requiresExternalTrigger || reachedHopCap,
        pendingStimuli: boundedStimuli,
      };

      return appliedState({
        ...state,
        entities: {
          ...state.entities,
          [entity.entityId]: updatedEntity,
        },
      });
    }

    case 'release_external_trigger': {
      const entity = state.entities[effect.entityId];
      if (entity === undefined) {
        return rejectEffect('unknown_entity');
      }
      const releasedStimuli = entity.pendingStimuli.map((s) => ({
        ...s,
        externalRelease: true,
        readyAtElapsedSeconds: Math.min(s.readyAtElapsedSeconds, state.elapsedSimulationSeconds),
      }));

      const updatedEntity: EntitySimulationState = {
        ...entity,
        cognitivePhase:
          entity.cognitivePhase === 'awaiting_trigger' ? 'idle' : entity.cognitivePhase,
        requiresExternalTrigger: false,
        pendingStimuli: releasedStimuli,
      };

      return appliedState({
        ...state,
        entities: {
          ...state.entities,
          [entity.entityId]: updatedEntity,
        },
      });
    }

    case 'update_prop_state': {
      const prop = state.props[effect.propId];
      if (prop === undefined) {
        return rejectEffect('unknown_prop');
      }
      const mergedState: Record<string, unknown> = { ...prop.state };
      for (const [key, val] of Object.entries(effect.patch)) {
        if (!FORBIDDEN_PATCH_KEYS.has(key)) {
          mergedState[key] = val;
        }
      }
      const updatedProp: PropSimulationState = {
        ...prop,
        state: structuredClone(mergedState),
        ...(effect.portalState !== undefined ? { portalState: effect.portalState } : {}),
      };
      return appliedState({
        ...state,
        props: {
          ...state.props,
          [prop.propId]: updatedProp,
        },
      });
    }

    case 'adjust_pressure_stock': {
      const currentVal = state.pressureStocks[effect.stock];
      return appliedState({
        ...state,
        pressureStocks: {
          ...state.pressureStocks,
          [effect.stock]: clamp01(currentVal + effect.delta),
        },
      });
    }

    case 'insert_illicit_instrument': {
      if (effect.instrument === 'unbacked_mass_commodity') {
        return appliedState({
          ...state,
          pressureStocks: {
            ...state.pressureStocks,
            subsistence_pressure: clamp01(
              state.pressureStocks.subsistence_pressure + effect.intensity,
            ),
          },
          discoveryLayer: maxDiscoveryLayer(state.discoveryLayer, 'assayed'),
        });
      }

      if (effect.instrument === 'forged_fiat_instrument') {
        return appliedState({
          ...state,
          pressureStocks: {
            ...state.pressureStocks,
            production_pressure: clamp01(
              state.pressureStocks.production_pressure + effect.intensity * 0.25,
            ),
          },
          discoveryLayer: maxDiscoveryLayer(state.discoveryLayer, 'attributed'),
        });
      }

      // 'anachronistic_marvel'
      const nextScars =
        effect.scarId !== undefined &&
        !state.recordedLegacyScars.some((s) => s.scarId === effect.scarId)
          ? [
              ...state.recordedLegacyScars,
              {
                scarId: effect.scarId,
                ledger: 'veil' as const,
                description: effect.scarDescription ?? 'Anachronistic marvel venerated',
                worldTick: state.worldTick,
              },
            ]
          : state.recordedLegacyScars;

      return appliedState({
        ...state,
        pressureStocks: {
          ...state.pressureStocks,
          elite_prestige_pressure: clamp01(
            state.pressureStocks.elite_prestige_pressure + effect.intensity,
          ),
        },
        discoveryLayer: maxDiscoveryLayer(state.discoveryLayer, 'noticed'),
        recordedLegacyScars: nextScars,
      });
    }

    case 'set_discovery_layer': {
      return appliedState({
        ...state,
        discoveryLayer: effect.layer,
      });
    }

    case 'collapse_inertia_pillar': {
      const entity = state.entities[effect.entityId];
      if (entity === undefined) {
        return rejectEffect('unknown_entity');
      }
      const nextPillars = entity.inertiaPillars.filter((p) => p.id !== effect.pillarId);
      return appliedState({
        ...state,
        entities: {
          ...state.entities,
          [entity.entityId]: {
            ...entity,
            inertiaPillars: nextPillars,
          },
        },
      });
    }

    case 'trigger_emergency': {
      return appliedState({
        ...state,
        activeEmergencyId: effect.emergencyId,
      });
    }

    case 'compound_emergency_vices': {
      if (state.activeEmergencyId === null) {
        return appliedState(state);
      }
      const sortedIds = Object.keys(state.entities).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      const nextEntities: Record<string, EntitySimulationState> = {};
      for (const id of sortedIds) {
        const entity = state.entities[id];
        if (entity === undefined) {
          continue;
        }
        const currentViceVal = entity.drives[entity.emergencyVice] ?? 0;
        nextEntities[id] = {
          ...entity,
          drives: {
            ...entity.drives,
            [entity.emergencyVice]: clamp01(currentViceVal + effect.delta),
          },
        };
      }
      return appliedState({
        ...state,
        entities: nextEntities,
      });
    }

    case 'resolve_emergency': {
      return appliedState({
        ...state,
        activeEmergencyId: null,
      });
    }

    case 'advance_orbital_pass': {
      const samePhase = state.orbitalPass.phase === effect.phase;
      const nextDelta = Math.min(
        state.orbitalPass.maxDelta,
        state.orbitalPass.availableDelta + effect.deltaRegen,
      );
      return appliedState({
        ...state,
        orbitalPass: {
          ...state.orbitalPass,
          phase: effect.phase,
          ticksInCurrentPhase: samePhase ? state.orbitalPass.ticksInCurrentPhase + 1 : 0,
          availableDelta: nextDelta,
          activeBurn: effect.phase === 'zenith' ? state.orbitalPass.activeBurn : false,
        },
      });
    }

    case 'spend_orbital_delta': {
      if (effect.mode === 'burn' && state.orbitalPass.phase !== 'zenith') {
        return rejectEffect('orbital_phase_invalid');
      }
      if (effect.cost > state.orbitalPass.availableDelta) {
        return rejectEffect('orbital_delta_insufficient');
      }
      const nextPhase = effect.mode === 'slingshot' ? 'zenith' : state.orbitalPass.phase;
      const phaseChanged = nextPhase !== state.orbitalPass.phase;
      return appliedState({
        ...state,
        orbitalPass: {
          ...state.orbitalPass,
          phase: nextPhase,
          ticksInCurrentPhase: phaseChanged ? 0 : state.orbitalPass.ticksInCurrentPhase,
          availableDelta: state.orbitalPass.availableDelta - effect.cost,
          activeBurn: effect.mode === 'burn' ? true : state.orbitalPass.activeBurn,
        },
      });
    }

    case 'emit_audio_cue': {
      const nextCues = [
        ...state.emittedAudioCues,
        {
          bus: effect.bus,
          cueId: effect.cueId,
          loudness: effect.loudness,
          sourceSpaceId: effect.sourceSpaceId,
          worldTick: state.worldTick,
        },
      ];
      return appliedState({
        ...state,
        emittedAudioCues:
          nextCues.length > MAX_EMITTED_AUDIO_CUES
            ? nextCues.slice(nextCues.length - MAX_EMITTED_AUDIO_CUES)
            : nextCues,
      });
    }

    case 'record_legacy_scar': {
      const alreadyExists = state.recordedLegacyScars.some((s) => s.scarId === effect.scarId);
      if (alreadyExists) {
        return appliedState(state);
      }
      return appliedState({
        ...state,
        recordedLegacyScars: [
          ...state.recordedLegacyScars,
          {
            scarId: effect.scarId,
            ledger: effect.ledger,
            description: effect.description,
            worldTick: state.worldTick,
          },
        ],
      });
    }

    case 'set_state_slice': {
      try {
        const sliceKey = defineStateSlice<unknown>(effect.sliceId, effect.value);
        return appliedState({
          ...state,
          stateSlices: state.stateSlices.withSlice(sliceKey, effect.value),
        });
      } catch {
        return rejectEffect('invalid_effect');
      }
    }
  }
}

/**
 * Applies a batch of discrete `WorldEffect` commands immutably, returning a new `WorldState`.
 */
export function applyWorldEffects(
  state: WorldState,
  effects: ReadonlyArray<WorldEffect>,
): WorldEffectReducerResult {
  if (effects.length === 0) {
    return { state, appliedEffects: [], rejectedEffects: [] };
  }

  let current = state;
  const applied: WorldEffect[] = [];
  const rejected: RejectedWorldEffect[] = [];

  for (const rawEffect of effects) {
    const parsedEffect = WorldEffectSchema.safeParse(rawEffect);
    if (!parsedEffect.success) {
      rejected.push({
        effect: rawEffect,
        reasonCode: 'invalid_effect',
      });
      continue;
    }
    const outcome = applySingleWorldEffect(current, parsedEffect.data);
    if (outcome.kind === 'rejected') {
      rejected.push({
        effect: parsedEffect.data,
        reasonCode: outcome.reasonCode,
      });
      continue;
    }
    current = outcome.state;
    applied.push(parsedEffect.data);
  }

  return {
    state: current,
    appliedEffects: applied,
    rejectedEffects: rejected,
  };
}
