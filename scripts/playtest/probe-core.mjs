/**
 * Pure collision and bounds probe functions (D12). No I/O: the driver (`probe.mjs`) reads the
 * development contract and real input, and these functions decide what the readings mean.
 */

/** Source-bound copies; `PlaytestProbeCore.test.ts` checks them against the TypeScript exports. */
export const FOOTPRINT_SLOP_METERS = 0.03;
export const MAX_SUBSTEP_SECONDS = 1 / 60;

export const SIZE_TOLERANCE_METERS = 0.01;
export const RETRY_LIMIT = 10;
export const START_OFFSET_METERS = 0.8;
export const LATERAL_TOLERANCE_METERS = 0.1;
export const CONTACT_SPEED_FRACTION = 0.1;
export const UNREACHABLE_SECONDS = 5;
export const PROP_LIMIT = 12;
/** Clearance readings are float positions; allow this much either side of the band. */
export const CLEARANCE_EPSILON_METERS = 1e-3;
const BASIS_EPSILON = 1e-9;
export const SIDESTEP_METERS = 0.4;

/** World XZ to the footprint frame, as the movement geometry measures it. */
export function toLocal(point, center, yawRadians) {
  const dx = point[0] - center[0];
  const dz = point[1] - center[1];
  const cos = Math.cos(yawRadians);
  const sin = Math.sin(yawRadians);
  return [cos * dx - sin * dz, sin * dx + cos * dz];
}

/** Footprint-frame XZ to world; local +X is world `(cos yaw, -sin yaw)`. */
export function toWorld(local, center, yawRadians) {
  const cos = Math.cos(yawRadians);
  const sin = Math.sin(yawRadians);
  return [center[0] + cos * local[0] + sin * local[1], center[1] - sin * local[0] + cos * local[1]];
}

function rotate(vector, yawRadians) {
  return toWorld(vector, [0, 0], yawRadians);
}

/** In walking order around the part, so each start is beside the previous one. */
const SIDES = [
  { side: '+x', normal: [1, 0] },
  { side: '+z', normal: [0, 1] },
  { side: '-x', normal: [-1, 0] },
  { side: '-z', normal: [0, -1] },
];

function sameBasis(footprint, bounds) {
  return (
    Math.abs(bounds.center[0] - footprint.center[0]) <= BASIS_EPSILON &&
    Math.abs(bounds.center[1] - footprint.center[1]) <= BASIS_EPSILON &&
    Math.abs(
      Math.atan2(
        Math.sin(bounds.yawRadians - footprint.yawRadians),
        Math.cos(bounds.yawRadians - footprint.yawRadians),
      ),
    ) <= BASIS_EPSILON
  );
}

/**
 * Compares one part's actual-vertex reading with its placed footprint. Returns `retry` unless
 * every reading is present, shares the footprint's basis and was drawn at the summary's tick
 * and simulation time read in the same pass; tick equality alone misses moving bodies and doors.
 */
export function compareFootprintToMesh({ propId, footprint, part, summary, bodyHeight }) {
  const bounds = part?.drawnFootprintBounds ?? null;
  if (footprint === undefined || footprint === null)
    return { status: 'retry', reason: 'footprint' };
  if (bounds === null || part.heightRange === null) return { status: 'retry', reason: 'unread' };
  if (part.drawnTick !== summary.tick || part.drawnSeconds !== summary.simulationSeconds)
    return { status: 'retry', reason: 'stale' };
  if (!sameBasis(footprint, bounds)) return { status: 'retry', reason: 'basis' };
  const base = { propId, partIndex: part.partIndex };
  if (bodyHeight !== null && part.heightRange.min > bodyHeight) {
    return {
      status: 'compared',
      rows: [
        {
          ...base,
          side: 'all',
          expected: bodyHeight,
          measured: part.heightRange.min,
          category: 'overhead',
          verdict: 'known',
        },
      ],
    };
  }
  if (footprint.kind === 'circle') {
    const measured = bounds.maxRadius + FOOTPRINT_SLOP_METERS;
    const excess = measured - footprint.radius;
    return {
      status: 'compared',
      rows: [
        {
          ...base,
          side: 'radius',
          expected: footprint.radius,
          measured,
          category: excess > SIZE_TOLERANCE_METERS ? 'undersize' : 'conservative',
          verdict: excess > SIZE_TOLERANCE_METERS ? 'finding' : 'descriptive',
        },
      ],
    };
  }
  const extents = {
    '+x': [bounds.maxX, footprint.halfExtents[0]],
    '-x': [-bounds.minX, footprint.halfExtents[0]],
    '+z': [bounds.maxZ, footprint.halfExtents[1]],
    '-z': [-bounds.minZ, footprint.halfExtents[1]],
  };
  return {
    status: 'compared',
    rows: SIDES.map(({ side }) => {
      const [reach, expected] = extents[side];
      const measured = reach + FOOTPRINT_SLOP_METERS;
      const finding = measured - expected > SIZE_TOLERANCE_METERS;
      return {
        ...base,
        side,
        expected,
        measured,
        category: finding
          ? 'undersize'
          : measured < expected - SIZE_TOLERANCE_METERS
            ? 'spare'
            : 'exact',
        verdict: finding ? 'finding' : 'clean',
      };
    }),
  };
}

/** Rectangle faces along the part's local axes; a circle's four world directions. */
export function facesFor(footprint) {
  return SIDES.map(({ side, normal }) => {
    if (footprint.kind === 'circle') {
      return {
        side,
        point: [
          footprint.center[0] + normal[0] * footprint.radius,
          footprint.center[1] + normal[1] * footprint.radius,
        ],
        normal,
      };
    }
    const local = [normal[0] * footprint.halfExtents[0], normal[1] * footprint.halfExtents[1]];
    return {
      side,
      point: toWorld(local, footprint.center, footprint.yawRadians),
      normal: rotate(normal, footprint.yawRadians),
    };
  });
}

/** A start `0.8` m out along the face normal through the face centre; approach is against it. */
export function planApproach(face) {
  return {
    side: face.side,
    face: face.point,
    start: [
      face.point[0] + face.normal[0] * START_OFFSET_METERS,
      face.point[1] + face.normal[1] * START_OFFSET_METERS,
    ],
    heading: [-face.normal[0], -face.normal[1]],
  };
}

/** Offset of a ground position from the plan's start: along the approach and across it. */
export function startError(position, plan) {
  const dx = position[0] - plan.start[0];
  const dz = position[1] - plan.start[1];
  return {
    along: dx * plan.heading[0] + dz * plan.heading[1],
    lateral: dx * -plan.heading[1] + dz * plan.heading[0],
  };
}

export function atStart(position, plan) {
  const error = startError(position, plan);
  return (
    Math.abs(error.lateral) <= LATERAL_TOLERANCE_METERS &&
    Math.abs(error.along) <= LATERAL_TOLERANCE_METERS
  );
}

/** World XZ direction of each movement action at a control yaw (`controlBasis`). */
export function actionDirections(controlYawDegrees) {
  const theta = (controlYawDegrees * Math.PI) / 180;
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  return {
    forward: [-sin, -cos],
    back: [sin, cos],
    right: [cos, -sin],
    left: [-cos, sin],
  };
}

/** Diagonals hold two keys; the input normalises their sum, as `steerFromHeld` does. */
export const DIAGONALS = [
  ['forward', 'right'],
  ['forward', 'left'],
  ['back', 'right'],
  ['back', 'left'],
];

/** Every movement the keys can make at a control yaw: four single keys and four diagonals. */
export function movementChoices(controlYawDegrees, movementKeys) {
  const directions = actionDirections(controlYawDegrees);
  const single = Object.entries(directions).map(([action, direction]) => ({
    label: action,
    keys: [movementKeys[action]],
    direction,
  }));
  const diagonal = DIAGONALS.map(([along, across]) => {
    const x = directions[along][0] + directions[across][0];
    const z = directions[along][1] + directions[across][1];
    const length = Math.hypot(x, z);
    return {
      label: `${along}+${across}`,
      keys: [movementKeys[along], movementKeys[across]],
      direction: [x / length, z / length],
    };
  });
  return [...single, ...diagonal];
}

/**
 * The validated key or diagonal key pair whose direction is nearest the heading, skipping
 * `avoid` labels, or `null` while control yaw is unavailable: an unknown heading is never
 * assumed to be zero.
 */
export function chooseKeys(heading, controlYawDegrees, movementKeys, avoid = []) {
  if (controlYawDegrees === null || !Number.isFinite(controlYawDegrees)) return null;
  const length = Math.hypot(heading[0], heading[1]);
  if (!(length > 0)) return null;
  let best = null;
  for (const choice of movementChoices(controlYawDegrees, movementKeys)) {
    if (avoid.includes(choice.label)) continue;
    const alignment =
      (choice.direction[0] * heading[0] + choice.direction[1] * heading[1]) / length;
    if (best === null || alignment > best.alignment) best = { ...choice, alignment };
  }
  return best;
}

/**
 * The next continuous leg toward the start: the keys nearest the remaining offset and the
 * distance to walk along them. Each leg is a separate press and release, so the input latches
 * the current control yaw. `avoid` names movements that just failed to move the body; when
 * only movements away from the start remain, the leg is a fixed sidestep.
 */
export function nextCorrection(position, plan, controlYawDegrees, movementKeys, avoid = []) {
  if (atStart(position, plan)) return { done: true };
  const error = [plan.start[0] - position[0], plan.start[1] - position[1]];
  const choice = chooseKeys(error, controlYawDegrees, movementKeys, avoid);
  if (choice === null) return { retry: 'control_yaw_unavailable' };
  const along = error[0] * choice.direction[0] + error[1] * choice.direction[1];
  return {
    keys: choice.keys,
    label: choice.label,
    direction: choice.direction,
    distance: along > LATERAL_TOLERANCE_METERS / 2 ? along : SIDESTEP_METERS,
  };
}

/**
 * Where a continuous leg stops: `arrived` once the next sample would reach the distance along
 * the direction, `blocked` at first contact or with no progress at all, otherwise `null`.
 * Self-contained, so the driver can inline it into the page-side sampling loop.
 */
export function legStop(samples, direction, distance) {
  const first = samples[0];
  const last = samples.at(-1);
  if (first === undefined || last === undefined) return null;
  const along = (sample) =>
    (sample.position[0] - first.position[0]) * direction[0] +
    (sample.position[2] - first.position[2]) * direction[1];
  if (distance !== null) {
    const previous = samples.at(-2);
    const step = previous === undefined ? 0 : along(last) - along(previous);
    if (along(last) + Math.max(step, 0) >= distance) return 'arrived';
  }
  // Blocked from the outset: no progress after a fifth of a second of simulation.
  if (last.seconds - first.seconds >= 0.2 && along(last) < 0.01) return 'blocked';
  let fastest = 0;
  for (let index = 1; index < samples.length; index += 1) {
    const dt = samples[index].seconds - samples[index - 1].seconds;
    if (!(dt > 0)) continue;
    const closing = (along(samples[index]) - along(samples[index - 1])) / dt;
    if (fastest > 0 && closing < 0.1 * fastest) return 'blocked';
    fastest = Math.max(fastest, closing);
  }
  return null;
}

/**
 * Largest ground speed between samples with advancing simulation time. A pair spanning a room
 * change is skipped: a portal crossing moves the body to the far landing, not by walking.
 */
export function measureWalkSpeed(samples) {
  let best = 0;
  for (let index = 1; index < samples.length; index += 1) {
    const dt = samples[index].seconds - samples[index - 1].seconds;
    if (!(dt > 0) || samples[index].spaceId !== samples[index - 1].spaceId) continue;
    const a = samples[index - 1].position;
    const b = samples[index].position;
    best = Math.max(best, Math.hypot(b[0] - a[0], b[2] - a[2]) / dt);
  }
  return best;
}

/**
 * The first sample whose speed along the heading falls below a tenth of the fastest approach
 * seen so far, once the body has moved; `-1` until then. Sliding along a face does not count.
 * Self-contained, so the driver can inline it into the page-side sampling loop.
 */
export function firstContact(samples, heading) {
  let fastest = 0;
  for (let index = 1; index < samples.length; index += 1) {
    const dt = samples[index].seconds - samples[index - 1].seconds;
    if (!(dt > 0)) continue;
    const a = samples[index - 1].position;
    const b = samples[index].position;
    const closing = ((b[0] - a[0]) * heading[0] + (b[2] - a[2]) * heading[1]) / dt;
    if (fastest > 0 && closing < 0.1 * fastest) return index;
    fastest = Math.max(fastest, closing);
  }
  return -1;
}

/** Signed clearance to a footprint, as `rectangleSignedDistance`; a circle: distance less radius. */
export function contactClearance(position, footprint) {
  if (footprint.kind === 'circle')
    return (
      Math.hypot(position[0] - footprint.center[0], position[1] - footprint.center[1]) -
      footprint.radius
    );
  const local = toLocal(position, footprint.center, footprint.yawRadians);
  const qx = Math.abs(local[0]) - footprint.halfExtents[0];
  const qz = Math.abs(local[1]) - footprint.halfExtents[1];
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}

/** Clipping is exact, so contact lands within one movement sub-step beyond the body radius. */
export function classifyClearance(clearance, bodyRadius, walkSpeed) {
  const substep = walkSpeed * MAX_SUBSTEP_SECONDS;
  const low = bodyRadius - CLEARANCE_EPSILON_METERS;
  const high = bodyRadius + substep + CLEARANCE_EPSILON_METERS;
  return {
    expectedMin: bodyRadius,
    expectedMax: bodyRadius + substep,
    verdict: clearance >= low && clearance <= high ? 'clean' : 'finding',
  };
}

/**
 * Every limit's clearance for the body at a position: each footprint (inflated by the body
 * radius), each other body's disc and the floor edge (already inset by the body radius).
 */
export function limitCandidates(position, { footprints, bodies, floor, bodyRadius }) {
  const candidates = footprints.map((footprint) => ({
    kind: 'footprint',
    propId: footprint.propId,
    partIndex: footprint.partIndex,
    clearance: contactClearance(position, footprint) - bodyRadius,
  }));
  for (const body of bodies)
    candidates.push({
      kind: 'body',
      entityId: body.entityId,
      clearance:
        Math.hypot(position[0] - body.position[0], position[1] - body.position[1]) - bodyRadius * 2,
    });
  if (floor !== null)
    candidates.push({
      kind: 'floor',
      clearance: Math.min(
        position[0] - floor.minX,
        floor.maxX - position[0],
        position[1] - floor.minZ,
        floor.maxZ - position[1],
      ),
    });
  return candidates;
}

/** The limit with the least clearance, or `null` when there is none. */
export function nearestLimit(position, environment) {
  return limitCandidates(position, environment).reduce(
    (best, candidate) => (best === null || candidate.clearance < best.clearance ? candidate : best),
    null,
  );
}

/** Whether the target part is the limit at contact, allowing a tie within the epsilon. */
export function limitedByTarget(candidates, target) {
  const limit = candidates.reduce(
    (best, candidate) => (best === null || candidate.clearance < best.clearance ? candidate : best),
    null,
  );
  if (limit === null) return false;
  const own = candidates.find(
    (candidate) =>
      candidate.kind === 'footprint' &&
      candidate.propId === target.propId &&
      candidate.partIndex === target.partIndex,
  );
  return own !== undefined && own.clearance - limit.clearance <= CLEARANCE_EPSILON_METERS;
}

/** `open` and `ajar` cross; `closed` and `barred` block and are not distinguished. */
export function classifyDoor(portalState, crossed) {
  const expectCross = portalState === 'open' || portalState === 'ajar';
  const expectBlock = portalState === 'closed' || portalState === 'barred';
  if (!expectCross && !expectBlock) return { expected: 'unknown', verdict: 'finding' };
  return {
    expected: expectCross ? 'cross' : 'block',
    verdict: crossed === expectCross ? 'clean' : 'finding',
  };
}

function format(value) {
  if (typeof value !== 'number') return String(value ?? '');
  return Number.isInteger(value) ? String(value) : value.toFixed(3);
}

/** The output table: prop, part, side, expected, measured, category and verdict. */
export function renderTable(rows) {
  const header = ['pass', 'prop', 'part', 'side', 'expected', 'measured', 'category', 'verdict'];
  const lines = [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`];
  for (const row of rows)
    lines.push(
      `| ${[row.pass, row.propId, row.partIndex, row.side, row.expected, row.measured, row.category, row.verdict].map(format).join(' | ')} |`,
    );
  return `${lines.join('\n')}\n`;
}
