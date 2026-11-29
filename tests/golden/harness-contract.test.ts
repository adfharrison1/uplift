import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { SIMULATION_TICK_PHASES, SimulationCoordinator } from '../../src/application/index.js';
import { defineStateSlice, StateSliceRegistry, StateSliceStore } from '../../src/domain/index.js';
import {
  InMemorySaveSlotRepository,
  InMemorySessionTelemetry,
} from '../../src/infrastructure/index.js';
import { makeRegistry } from '../support/makeRegistry.js';
import { createClock } from '../unit/application/SimulationCoordinator/fixtures.js';

describe('harness contracts', () => {
  it('documents tick phase order for one display frame', () => {
    expect([...SIMULATION_TICK_PHASES]).toEqual([
      'validate_frame_dt',
      'snapshot_poses_before_kinematics',
      'accumulate_wall_time',
      'kinematic_substeps',
      'cognitive_pulse',
      'snapshot_poses_after_kinematics',
      'compute_alpha',
    ]);
  });

  it('runs cognitive pulse once per tick after kinematic substeps', () => {
    const subject = new SimulationCoordinator({
      epochId: 'epoch_sim_test',
      registry: makeRegistry(),
      telemetry: new InMemorySessionTelemetry('harness_phase', createClock()),
      saveRepository: new InMemorySaveSlotRepository(),
      clock: createClock(),
    });
    subject.dispatchEffects([
      {
        type: 'move_entity_to_waypoint',
        entityId: 'char_alpha',
        path: [{ waypointId: 'wp_a2', spaceId: 'space_alpha', position: [1.4, 0, 0] as const }],
      },
    ]);
    const pulse = vi.spyOn(subject, 'pulseCognitiveScheduler');
    const result = subject.tick(0.05);

    expect(pulse).toHaveBeenCalledTimes(1);
    expect(result.kinematicsSteps).toBeGreaterThan(0);
    expect(result.fromPoses['char_alpha']).toBeDefined();
    expect(result.toPoses['char_alpha']).toBeDefined();
    pulse.mockRestore();
  });

  it('round-trips registered slices through plain JSON snapshots', () => {
    const scalarKey = defineStateSlice<number>('harness.scalar', 0);
    const tableKey = defineStateSlice(
      'harness.table',
      { rows: [] as Array<{ id: number }> },
      {
        version: 2,
        schema: z.object({ rows: z.array(z.object({ id: z.number().int() })) }),
      },
    );
    const registry = new StateSliceRegistry();
    registry.register(scalarKey);
    registry.register(tableKey);

    const store = StateSliceStore.fromSnapshot({}, registry)
      .withSlice(scalarKey, 7)
      .withSlice(tableKey, { rows: [{ id: 1 }, { id: 2 }] });
    const snapshot = store.toSnapshot();
    const versions = store.toVersionMap();

    const restored = StateSliceStore.fromSnapshot(snapshot, registry, versions);
    expect(restored.toSnapshot()).toEqual(snapshot);
    expect(restored.toVersionMap()).toEqual(versions);
    expect(restored.get(scalarKey)).toBe(7);
    expect(restored.get(tableKey)).toEqual({ rows: [{ id: 1 }, { id: 2 }] });
  });
});
