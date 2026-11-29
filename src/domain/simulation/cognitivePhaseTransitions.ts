import type { CognitivePhase, EntitySimulationState } from './WorldState.js';

export interface CognitivePhaseTransitionEvent {
  readonly entityId: string;
  readonly fromPhase: CognitivePhase;
  readonly toPhase: CognitivePhase;
}

export function recordCognitivePhaseTransition(
  transitions: CognitivePhaseTransitionEvent[],
  entityId: string,
  fromPhase: CognitivePhase,
  toPhase: CognitivePhase,
): void {
  if (fromPhase === toPhase) {
    return;
  }
  transitions.push({ entityId, fromPhase, toPhase });
}

/** Numeric and timer fields reset when locomotion or terminal idle supersedes cognitive state. */
export function clearBehaviorBindingOnReset(
  toPhase: CognitivePhase,
): Partial<EntitySimulationState> {
  if (toPhase === 'idle' || toPhase === 'awaiting_trigger') {
    return {
      phaseRemainingSeconds: 0,
      pendingDwellSeconds: 0,
      pendingCooldownSeconds: 0,
    };
  }
  if (toPhase === 'moving') {
    return { phaseRemainingSeconds: 0 };
  }
  return {};
}

function shouldOmitActiveBehaviorId(
  entity: EntitySimulationState,
  toPhase: CognitivePhase,
  patch: Partial<EntitySimulationState>,
): boolean {
  if ('activeBehaviorId' in patch) {
    return false;
  }
  if (toPhase === 'idle' || toPhase === 'awaiting_trigger') {
    return entity.activeBehaviorId !== undefined;
  }
  if (toPhase === 'moving' && entity.cognitivePhase !== 'deliberating') {
    return entity.activeBehaviorId !== undefined;
  }
  return false;
}

export function withCognitivePhase(
  entity: EntitySimulationState,
  toPhase: CognitivePhase,
  patch: Partial<EntitySimulationState> = {},
): EntitySimulationState {
  let merged: EntitySimulationState = {
    ...entity,
    ...clearBehaviorBindingOnReset(toPhase),
    ...patch,
    cognitivePhase: toPhase,
  };
  if (shouldOmitActiveBehaviorId(entity, toPhase, patch)) {
    const { activeBehaviorId: _cleared, ...withoutBehavior } = merged;
    merged = withoutBehavior as EntitySimulationState;
  }
  return merged;
}

export function phaseRemainingForTarget(toPhase: CognitivePhase, requestedSeconds: number): number {
  if (toPhase === 'deliberating' || toPhase === 'performing_dwell' || toPhase === 'cooldown') {
    return requestedSeconds;
  }
  return 0;
}
