import { describe, expect, it } from 'vitest';
import {
  FIXED_SIMULATION_STEP_SECONDS,
  MAX_CATCHUP_STEPS_PER_FRAME,
  SimulationCoordinator,
} from '../../../../src/application/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../../../src/infrastructure/index.js';
import { makeRegistry } from '../../../support/makeRegistry.js';
import { createClock } from './fixtures.js';

function coordinator(): SimulationCoordinator {
  return new SimulationCoordinator({
    epochId: 'epoch_sim_test',
    registry: makeRegistry(),
    telemetry: new InMemorySessionTelemetry('fixed_step', createClock()),
    saveRepository: new InMemorySaveSlotRepository(),
    clock: createClock(),
  });
}

const walkAlphaPath = [
  {
    type: 'move_entity_to_waypoint' as const,
    entityId: 'char_alpha',
    path: [{ waypointId: 'wp_a2', spaceId: 'space_alpha', position: [1.4, 0, 0] as const }],
  },
] as const;

describe('SimulationCoordinator fixed-step tick', () => {
  it('records locomotion_transition telemetry on terminal arrival', () => {
    const telemetry = new InMemorySessionTelemetry('locomotion_arrived', createClock());
    const subject = new SimulationCoordinator({
      epochId: 'epoch_sim_test',
      registry: makeRegistry(),
      telemetry,
      saveRepository: new InMemorySaveSlotRepository(),
      clock: createClock(),
    });
    subject.dispatchEffects(walkAlphaPath);
    for (let frame = 0; frame < 70; frame += 1) {
      subject.stepFrame(1 / 60);
    }
    const arrived = telemetry.query({ category: 'kinematics', action: 'locomotion_transition' });
    expect(arrived).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          inputs: expect.objectContaining({ outcome: 'Arrived' }),
        }),
      ]),
    );
  });

  it('records locomotion_transition telemetry when a move replans an active path', () => {
    const telemetry = new InMemorySessionTelemetry('locomotion_interrupt', createClock());
    const subject = new SimulationCoordinator({
      epochId: 'epoch_sim_test',
      registry: makeRegistry(),
      telemetry,
      saveRepository: new InMemorySaveSlotRepository(),
      clock: createClock(),
    });
    subject.dispatchEffects(walkAlphaPath);
    subject.stepFrame(1 / 60);
    subject.dispatchEffects([
      {
        type: 'move_entity_to_waypoint',
        entityId: 'char_alpha',
        path: [{ waypointId: 'wp_a3', spaceId: 'space_alpha', position: [0, 0, 2.8] }],
      },
    ]);
    subject.stepFrame(1 / 60);
    const records = telemetry.query({ category: 'kinematics', action: 'locomotion_transition' });
    expect(records).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          inputs: expect.objectContaining({ outcome: 'Interrupted' }),
        }),
      ]),
    );
  });

  it('rejects non-finite frame dt', () => {
    const subject = coordinator();
    expect(() => subject.tick(Number.NaN)).toThrow(RangeError);
  });

  it('advances zero kinematic substeps while paused', () => {
    const subject = coordinator();
    subject.setPaused(true);
    const start = subject.getWorldState();
    const result = subject.tick(0.1);
    expect(result.kinematicsSteps).toBe(0);
    expect(result.cognitivePulse.promotedEntityIds).toEqual([]);
    expect(result.alpha).toBe(0);
    expect(result.state.elapsedSimulationSeconds).toBe(start.elapsedSimulationSeconds);
  });

  it('caps catch-up substeps on a large hitch under default pacing', () => {
    const subject = coordinator();
    subject.dispatchEffects(walkAlphaPath);
    const before = subject.getWorldState().elapsedSimulationSeconds;
    const result = subject.tick(2);
    expect(result.kinematicsSteps).toBe(MAX_CATCHUP_STEPS_PER_FRAME);
    const advanced = result.state.elapsedSimulationSeconds - before;
    expect(advanced).toBeCloseTo(MAX_CATCHUP_STEPS_PER_FRAME * FIXED_SIMULATION_STEP_SECONDS, 10);
  });

  it('matches elapsed simulation time for equivalent dt splits', () => {
    const subjectA = coordinator();
    const subjectB = coordinator();
    subjectA.dispatchEffects(walkAlphaPath);
    subjectB.dispatchEffects(walkAlphaPath);
    subjectA.tick(0.05);
    for (let i = 0; i < 5; i += 1) {
      subjectB.tick(0.01);
    }
    const stateA = subjectA.getWorldState();
    const stateB = subjectB.getWorldState();
    expect(stateA.elapsedSimulationSeconds).toBeCloseTo(stateB.elapsedSimulationSeconds, 10);
    expect(stateA.entities['char_alpha']?.position).toEqual(
      stateB.entities['char_alpha']?.position,
    );
  });

  it('clears fixed-step accumulator on loadFromSlot', () => {
    const partialDt = FIXED_SIMULATION_STEP_SECONDS / 2;
    const subject = coordinator();
    subject.dispatchEffects(walkAlphaPath);
    subject.tick(partialDt);
    subject.saveToSlot('slot_acc');
    subject.tick(1);
    subject.loadFromSlot('slot_acc');
    subject.tick(partialDt);
    const afterLoad = subject.tick(partialDt);

    const uninterrupted = coordinator();
    uninterrupted.dispatchEffects(walkAlphaPath);
    uninterrupted.tick(partialDt);
    uninterrupted.tick(partialDt);
    const expectedTail = uninterrupted.tick(partialDt);

    expect(afterLoad.state.elapsedSimulationSeconds).toBeCloseTo(
      uninterrupted.getWorldState().elapsedSimulationSeconds,
      10,
    );
    expect(afterLoad.state.entities['char_alpha']?.position).toEqual(
      expectedTail.state.entities['char_alpha']?.position,
    );
  });

  it('runs cognitive pulse once after kinematic substeps', () => {
    const subject = coordinator();
    subject.dispatchEffects([
      {
        type: 'enqueue_npc_stimulus',
        targetEntityId: 'char_alpha',
        stimulusId: 'stim_alpha',
        sourceEntityId: 'player',
        topic: 'audit_notice',
        cascadeHopCount: 0,
        deliberationSeconds: 4,
        dwellSeconds: 6,
        cooldownSeconds: 2,
        requiresExternalTrigger: false,
      },
    ]);
    for (let i = 0; i < 20; i += 1) {
      subject.stepFrame(0.25);
    }
    const tickResult = subject.tick(0);
    expect(tickResult.kinematicsSteps).toBe(0);
    const withMotion = subject.tick(0.01);
    expect(withMotion.cognitivePulse.state.cognitiveRoundRobinCursor).toBeGreaterThanOrEqual(0);
    expect(withMotion.fromPoses['char_alpha']).toBeDefined();
    expect(withMotion.toPoses['char_alpha']).toBeDefined();
  });
});
