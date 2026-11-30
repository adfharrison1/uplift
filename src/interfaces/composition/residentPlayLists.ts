/**
 * Resident play lists (`src/interfaces/composition/residentPlayLists.ts`).
 *
 * Waypoint commands list the focus space's waypoints, then the waypoints of
 * each connected space in authored order, cached per focus space. Focus buttons
 * name the entities in the focus entity's space, and a new world snapshot with
 * the same occupants keeps the previous array.
 */

const EMPTY_IDS: readonly string[] = [];

export interface ResidentPlayListSource {
  focusSpaceId(): string | undefined;
  entities(): Readonly<Record<string, { readonly spaceId: string }>>;
  waypointIds(spaceId: string): readonly string[] | undefined;
  connectedSpaceIds(spaceId: string): readonly string[] | undefined;
}

export interface SpaceTopologyInput {
  readonly id: string;
  readonly connectedSpaceIds: readonly string[];
  readonly waypoints: ReadonlyArray<{ readonly id: string }>;
}

/** Indexes registry spaces once so list lookups do not scan the space array. */
export function createSpaceTopology(
  spaces: ReadonlyArray<SpaceTopologyInput>,
): Pick<ResidentPlayListSource, 'waypointIds' | 'connectedSpaceIds'> {
  const byId = new Map<string, SpaceTopologyInput>();
  for (const space of spaces) {
    byId.set(space.id, space);
  }
  return {
    waypointIds: (spaceId) => byId.get(spaceId)?.waypoints.map((waypoint) => waypoint.id),
    connectedSpaceIds: (spaceId) => byId.get(spaceId)?.connectedSpaceIds,
  };
}

export interface ResidentPlayLists {
  waypointIds(): readonly string[];
  entityIds(): readonly string[];
}

export function createResidentPlayLists(source: ResidentPlayListSource): ResidentPlayLists {
  const waypointsBySpace = new Map<string, readonly string[]>();
  let entitySpaceId: string | undefined;
  let entityIds: readonly string[] = EMPTY_IDS;

  return {
    waypointIds(): readonly string[] {
      const spaceId = source.focusSpaceId();
      if (spaceId === undefined) {
        return EMPTY_IDS;
      }
      const cached = waypointsBySpace.get(spaceId);
      if (cached !== undefined) {
        return cached;
      }
      const ids = commandWaypointIds(source, spaceId);
      waypointsBySpace.set(spaceId, ids);
      return ids;
    },
    entityIds(): readonly string[] {
      const spaceId = source.focusSpaceId();
      if (spaceId === undefined) {
        entitySpaceId = undefined;
        entityIds = EMPTY_IDS;
        return EMPTY_IDS;
      }
      const next = idsInSpace(source.entities(), spaceId);
      if (spaceId === entitySpaceId && sameIds(next, entityIds)) {
        return entityIds;
      }
      entitySpaceId = spaceId;
      entityIds = next;
      return entityIds;
    },
  };
}

function commandWaypointIds(source: ResidentPlayListSource, spaceId: string): readonly string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const append = (waypointIds: readonly string[] | undefined): void => {
    for (const id of waypointIds ?? EMPTY_IDS) {
      if (!seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
  };
  append(source.waypointIds(spaceId));
  for (const connectedId of source.connectedSpaceIds(spaceId) ?? EMPTY_IDS) {
    if (connectedId !== spaceId) {
      append(source.waypointIds(connectedId));
    }
  }
  return ids.length === 0 ? EMPTY_IDS : ids;
}

function idsInSpace(
  entities: Readonly<Record<string, { readonly spaceId: string }>>,
  spaceId: string,
): readonly string[] {
  const ids: string[] = [];
  for (const id in entities) {
    if (entities[id]?.spaceId === spaceId) {
      ids.push(id);
    }
  }
  ids.sort();
  return ids;
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }
  return true;
}
