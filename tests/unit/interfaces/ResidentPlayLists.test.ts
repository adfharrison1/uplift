import { describe, expect, it } from 'vitest';
import {
  createResidentPlayLists,
  createSpaceTopology,
} from '../../../src/interfaces/composition/residentPlayLists.js';

describe('resident play lists', () => {
  it('caches waypoint ids per space and lists only the entities in the focus space', () => {
    let focusSpaceId: string | undefined = 'space_room';
    let entities: Readonly<Record<string, { readonly spaceId: string }>> = {
      char_here: { spaceId: 'space_room' },
      char_away: { spaceId: 'space_yard' },
    };
    let waypointReads = 0;
    const lists = createResidentPlayLists({
      focusSpaceId: () => focusSpaceId,
      entities: () => entities,
      waypointIds: (spaceId) => {
        waypointReads += 1;
        return spaceId === 'space_room' ? ['wp_hearth', 'wp_door'] : ['wp_gate'];
      },
      connectedSpaceIds: () => [],
    });

    const roomWaypoints = lists.waypointIds();
    expect(lists.waypointIds()).toBe(roomWaypoints);
    expect(waypointReads).toBe(1);
    expect(roomWaypoints).toEqual(['wp_hearth', 'wp_door']);

    const roomEntities = lists.entityIds();
    expect(roomEntities).toEqual(['char_here']);
    entities = {
      char_here: { spaceId: 'space_room' },
      char_away: { spaceId: 'space_yard' },
    };
    expect(lists.entityIds()).toBe(roomEntities);

    entities = {
      char_here: { spaceId: 'space_room' },
      char_guest: { spaceId: 'space_room' },
      char_away: { spaceId: 'space_yard' },
    };
    expect(lists.entityIds()).toEqual(['char_guest', 'char_here']);

    focusSpaceId = 'space_yard';
    expect(lists.waypointIds()).toEqual(['wp_gate']);
    expect(lists.entityIds()).toEqual(['char_away']);
    expect(waypointReads).toBe(2);
    focusSpaceId = 'space_room';
    expect(lists.waypointIds()).toBe(roomWaypoints);
    expect(waypointReads).toBe(2);

    focusSpaceId = undefined;
    expect(lists.waypointIds()).toEqual([]);
    expect(lists.entityIds()).toEqual([]);
  });

  it('lists the focus space waypoints, then each connected space in authored order', () => {
    let focusSpaceId = 'space_yard';
    const topology = createSpaceTopology([
      {
        id: 'space_yard',
        connectedSpaceIds: ['space_chambers', 'space_cellar', 'space_missing', 'space_yard'],
        waypoints: [{ id: 'wp_gate' }, { id: 'wp_threshold' }],
      },
      {
        id: 'space_chambers',
        connectedSpaceIds: ['space_yard'],
        waypoints: [{ id: 'wp_hearth' }, { id: 'wp_threshold' }],
      },
      { id: 'space_cellar', connectedSpaceIds: ['space_yard'], waypoints: [{ id: 'wp_vat' }] },
    ]);
    let waypointReads = 0;
    const lists = createResidentPlayLists({
      focusSpaceId: () => focusSpaceId,
      entities: () => ({}),
      waypointIds: (spaceId) => {
        waypointReads += 1;
        return topology.waypointIds(spaceId);
      },
      connectedSpaceIds: topology.connectedSpaceIds,
    });

    const yardCommands = lists.waypointIds();
    expect(yardCommands).toEqual(['wp_gate', 'wp_threshold', 'wp_hearth', 'wp_vat']);
    const readsAfterYard = waypointReads;
    expect(lists.waypointIds()).toBe(yardCommands);
    expect(waypointReads).toBe(readsAfterYard);

    focusSpaceId = 'space_chambers';
    const chambersCommands = lists.waypointIds();
    expect(chambersCommands).not.toBe(yardCommands);
    expect(chambersCommands).toEqual(['wp_hearth', 'wp_threshold', 'wp_gate']);
  });

  it('adds nothing for an unknown connected space or an unknown focus space', () => {
    const topology = createSpaceTopology([
      { id: 'space_room', connectedSpaceIds: ['space_gone'], waypoints: [{ id: 'wp_inside' }] },
    ]);
    let focusSpaceId = 'space_room';
    const lists = createResidentPlayLists({
      focusSpaceId: () => focusSpaceId,
      entities: () => ({}),
      ...topology,
    });
    expect(lists.waypointIds()).toEqual(['wp_inside']);
    focusSpaceId = 'space_nowhere';
    expect(lists.waypointIds()).toEqual([]);
    expect(topology.connectedSpaceIds('space_nowhere')).toBeUndefined();
  });
});
