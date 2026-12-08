/**
 * Collision and bounds probe driver (D12). Reads only the development contract and acts only
 * through real keyboard and pointer input in a run-owned headed browser. Never edits content.
 */
import { join } from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import {
  actionDirections,
  atStart,
  chooseKeys,
  classifyClearance,
  classifyDoor,
  compareFootprintToMesh,
  contactClearance,
  DIAGONALS,
  facesFor,
  firstContact,
  legStop,
  limitCandidates,
  limitedByTarget,
  LATERAL_TOLERANCE_METERS,
  measureWalkSpeed,
  movementChoices,
  nearestLimit,
  nextCorrection,
  planApproach,
  PROP_LIMIT,
  renderTable,
  RETRY_LIMIT,
  SIDESTEP_METERS,
  startError,
  toLocal,
  toWorld,
  UNREACHABLE_SECONDS,
} from './probe-core.mjs';
import { defaultHost, guard, MATRIX, ORIGIN, withBrowser } from './smoke.mjs';

const DOOR_START_METERS = 1.2;
const APPROACH_TIMEOUT_MS = 4000;
const DOOR_TIMEOUT_MS = 3000;
const MAX_LEGS = 24;
/** Why no click changed a door, as table categories. */
const CLICK_CATEGORIES = {
  covered: 'click_covered',
  no_effect: 'click_no_effect',
  not_drawn: 'click_not_drawn',
};
/** A leg that moves the body less than this was blocked. */
const BLOCKED_METERS = 0.02;
/** Walk-speed guess for the unreachable budget and leg timeouts, until a leg measures it. */
const INITIAL_SPEED_GUESS = 1;

export function parseArgs(argv) {
  const options = { space: null, cursor: null, limit: PROP_LIMIT };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (flag === '--space' && value) options.space = value;
    else if (flag === '--cursor' && value) options.cursor = value;
    else if (flag === '--limit' && /^\d+$/.test(value ?? ''))
      options.limit = Math.min(PROP_LIMIT, Math.max(1, Number(value)));
    else throw new Error(`unknown or incomplete option ${flag}`);
    index += 1;
  }
  return options;
}

export function movementKeys(matrix) {
  const keys = matrix.surfaces?.find((row) => row.id === 'controls')?.movement_keys;
  const actions = ['forward', 'back', 'left', 'right'];
  if (
    keys === undefined ||
    !actions.every((action) => /^[a-z]$/.test(keys[action] ?? '')) ||
    new Set(actions.map((action) => keys[action])).size !== actions.length
  )
    throw new Error('invalid matrix controls.movement_keys');
  return keys;
}

const READ = `return await page.evaluate((a) => {
  const c = globalThis.__UPLIFT_AGENT_PLAYTEST__;
  if (!c) return { error: 'contract_missing' };
  const all = (query) => {
    const records = [];
    let cursor;
    for (let guard = 0; guard < 64; guard += 1) {
      const page = c[query](cursor === undefined ? { limit: 64 } : { limit: 64, cursor });
      if (page.error) return page;
      records.push(...page.records);
      if (page.cursor === null) return { stageId: page.stageId, generation: page.generation, records };
      cursor = page.cursor;
    }
    return { error: 'paging_overrun' };
  };
  const summary = c.summary();
  if (!a.full) return { summary };
  const page = c.props(a.cursor === null ? { limit: a.limit } : { limit: a.limit, cursor: a.cursor });
  return { summary, page, props: all('props'), entities: all('entities'), footprints: all('footprints'), doors: all('doors') };
}, args);`;

const FRAME = `const frame = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));`;
const SAMPLE = `const sample = () => page.evaluate(() => {
  const s = globalThis.__UPLIFT_AGENT_PLAYTEST__?.summary();
  return !s || s.error || s.focusPosition === null ? null : { position: s.focusPosition, seconds: s.simulationSeconds, spaceId: s.spaceId, controlYawDegrees: s.controlYawDegrees };
});`;

/**
 * The pure functions the page-side walk runs each frame, sent as source with the constants
 * they read, so the browser and the fixture tests run the same code.
 */
const HELPERS = [
  `const LATERAL_TOLERANCE_METERS = ${LATERAL_TOLERANCE_METERS};`,
  `const SIDESTEP_METERS = ${SIDESTEP_METERS};`,
  `const DIAGONALS = ${JSON.stringify(DIAGONALS)};`,
  ...[
    actionDirections,
    movementChoices,
    chooseKeys,
    startError,
    atStart,
    nextCorrection,
    legStop,
    firstContact,
    measureWalkSpeed,
  ].map((helper) => helper.toString()),
].join('\n');

/**
 * Walks to `plan.start` in continuous legs, each a fresh press and release of the keys (one,
 * or a diagonal pair) nearest the remaining offset at the current control yaw, ending on
 * arrival, when blocked or on a room change. Unreachable when walking time exceeds the
 * straight-line time plus the budget; only time spent walking counts. Mode `start` stops
 * there; `contact` and `through` then hold the keys nearest the heading until first contact
 * or a room change, which is the goal for `through` and an accident otherwise.
 */
const WALK_TO = `${FRAME} ${SAMPLE} ${HELPERS}
const ground = (position) => [position[0], position[2]];
const { plan, keys } = args;
// The measured walking speed; the caller's estimate paces legs until one is measured.
let measured = 0;
const pace = () => (measured > 0 ? measured : args.speed);
const hold = async (held, stopWhen, timeoutMs) => {
  const samples = [];
  const first = await sample();
  if (first !== null) samples.push(first);
  let stop = null;
  try {
    for (const key of held) await page.keyboard.down(key);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await frame();
      const s = await sample();
      if (s === null) continue;
      samples.push(s);
      if (s.spaceId !== samples[0].spaceId) { stop = 'space'; break; }
      stop = stopWhen(samples);
      if (stop !== null) break;
    }
  } finally { for (const key of [...held].reverse()) await page.keyboard.up(key); }
  await frame(); await frame();
  return { samples, stop, after: await sample() };
};
let s = await sample();
for (let wait = 0; wait < args.retryLimit && s === null; wait += 1) { await frame(); s = await sample(); }
if (s === null) return { outcome: 'unreachable', remaining: null, path: [], start: plan.start, speed: measured };
const home = s.spaceId;
const origin = ground(s.position);
const budget = args.unreachableSeconds + Math.hypot(origin[0] - plan.start[0], origin[1] - plan.start[1]) / args.speed;
let walked = 0;
let avoid = [];
const path = [];
let reached = false;
for (let leg = 0; leg < args.maxLegs; leg += 1) {
  if (s === null) { await frame(); s = await sample(); continue; }
  if (s.spaceId !== home) return { outcome: 'crossed', speed: measured };
  const step = nextCorrection(ground(s.position), plan, s.controlYawDegrees, keys, avoid);
  if (step.done) { reached = true; break; }
  if (walked > budget) break;
  if (step.retry) { await frame(); s = await sample(); continue; }
  path.push({ from: ground(s.position), keys: step.label, distance: step.distance });
  const result = await hold(step.keys, (samples) => legStop(samples, step.direction, step.distance), (step.distance / pace()) * 2000 + 1000);
  if (result.stop === 'space') return { outcome: 'crossed', speed: measured };
  const start = result.samples[0];
  const end = result.after ?? result.samples.at(-1);
  if (start !== undefined && end !== undefined && end !== null) {
    walked += Math.max(0, end.seconds - start.seconds);
    measured = Math.max(measured, measureWalkSpeed(result.samples));
    const moved = Math.hypot(end.position[0] - start.position[0], end.position[2] - start.position[2]);
    avoid = moved < args.blockedMeters ? [...avoid, step.label] : [];
    if (avoid.length >= 8) avoid = [];
  }
  s = await sample();
}
if (!reached) {
  const at = s === null ? null : ground(s.position);
  return { outcome: 'unreachable', path, start: plan.start, speed: measured, remaining: at === null ? null : Math.hypot(at[0] - plan.start[0], at[1] - plan.start[1]) };
}
if (args.mode === 'start') return { outcome: 'reached', speed: measured };
let choice = null;
for (let wait = 0; wait < args.retryLimit && choice === null; wait += 1) {
  const now = await sample();
  choice = now === null ? null : chooseKeys(plan.heading, now.controlYawDegrees, keys);
  if (choice === null) await frame();
}
if (choice === null) return { outcome: 'no_control_yaw', speed: measured };
const approach = await hold(choice.keys, (samples) => (firstContact(samples, plan.heading) >= 0 ? 'blocked' : null), args.timeoutMs);
measured = Math.max(measured, measureWalkSpeed(approach.samples));
if (approach.stop === 'space') return { outcome: args.mode === 'through' ? 'through' : 'crossed', speed: measured };
// A timeout neither crossed nor met the door: unassessed, never read as blocking.
if (args.mode === 'through') return { outcome: approach.stop === 'blocked' ? 'blocked' : 'timeout', speed: measured };
const contact = firstContact(approach.samples, plan.heading);
return contact >= 0 ? { outcome: 'contact', samples: approach.samples, contact, speed: measured } : { outcome: 'no_contact', speed: measured };`;

/**
 * The page adapter. Each call is one `run-code` whose source starts with a `probe:<tag>` marker
 * and a JSON `args` literal, so a test can drive the probe with an injected CLI.
 */
export function createPage(cli) {
  const code = async (tag, args, body) =>
    JSON.parse(
      await cli([
        '--raw',
        'run-code',
        `/*probe:${tag}*/ async page => { const args = ${JSON.stringify(args)}; ${body} }`,
      ]),
    );
  return {
    read: (args = { full: false }) => code('read', args, READ),
    frames: (count) =>
      code(
        'frames',
        { count },
        `${FRAME} for (let i = 0; i < args.count; i += 1) await frame(); return true;`,
      ),
    /**
     * One walk in the page: continuous legs to the plan's start, then, for `contact` or
     * `through`, the approach along its heading. See `WALK_TO`.
     */
    walkTo: (walkArgs) => code('walkTo', walkArgs, WALK_TO),
    /** A real pointer click at canvas CSS pixels; the game's own portal binding handles it. */
    click: (x, y) =>
      code(
        'click',
        { x, y },
        `${FRAME} const box = await page.locator('canvas').boundingBox();
if (box === null) throw new Error('canvas not visible');
const x = box.x + args.x;
const y = box.y + args.y;
// The dev HUD's panels take pointer events over the canvas; let this click pass through
// them, then restore the page exactly as it was.
await page.evaluate(() => {
  const style = document.createElement('style');
  style.setAttribute('data-probe-hud-pass', '');
  style.textContent = '[data-shell-layer="dev-hud"], [data-shell-layer="dev-hud"] * { pointer-events: none !important; }';
  document.head.append(style);
});
try {
  // Any other layer over the canvas would still take the click instead of the game.
  const cover = await page.evaluate(([px, py]) => {
    const element = document.elementFromPoint(px, py);
    if (element === null || element.tagName === 'CANVAS') return null;
    const layer = element.closest('[data-shell-layer]')?.getAttribute('data-shell-layer');
    return layer ? element.tagName + ' in ' + layer : element.tagName;
  }, [x, y]);
  if (cover !== null) return { clicked: false, cover };
  await page.mouse.click(x, y);
} finally {
  await page.evaluate(() => {
    for (const style of document.querySelectorAll('style[data-probe-hud-pass]')) style.remove();
  });
}
await frame(); await frame();
return { clicked: true };`,
      ),
  };
}

const ground = (position) => [position[0], position[2]];

/** One page-side walk (`WALK_TO`); carries the fastest measured speed between walks. */
async function walkTo(context, plan, mode, timeoutMs = APPROACH_TIMEOUT_MS) {
  const result = await context.page.walkTo({
    plan,
    keys: context.keys,
    mode,
    speed: context.walkSpeed ?? INITIAL_SPEED_GUESS,
    unreachableSeconds: UNREACHABLE_SECONDS,
    blockedMeters: BLOCKED_METERS,
    maxLegs: MAX_LEGS,
    retryLimit: RETRY_LIMIT,
    timeoutMs,
  });
  if (result.speed > (context.walkSpeed ?? 0)) context.walkSpeed = result.speed;
  return result;
}

/** Reads the resident room until every compared part is fresh, up to `10` attempts. */
async function numericPass(context) {
  let snapshot, results;
  for (let attempt = 0; attempt < RETRY_LIMIT; attempt += 1) {
    snapshot = await context.page.read({
      full: true,
      cursor: context.cursor,
      limit: context.limit,
    });
    if (snapshot.page?.error) throw new Error(`props page: ${snapshot.page.error}`);
    for (const query of ['props', 'entities', 'footprints', 'doors'])
      if (snapshot[query]?.error) throw new Error(`${query}: ${snapshot[query].error}`);
    const focus = snapshot.entities.records.find(
      (entity) => entity.entityId === snapshot.summary.focusEntityId,
    );
    const bodyHeight = focus?.heightRange?.max ?? null;
    results = snapshot.page.records.flatMap((prop) =>
      prop.parts.map((part) => {
        const footprint = snapshot.footprints.records.find(
          (row) => row.propId === prop.propId && row.partIndex === part.partIndex,
        );
        const result = compareFootprintToMesh({
          propId: prop.propId,
          footprint,
          part,
          summary: snapshot.summary,
          bodyHeight,
        });
        return { prop, part, footprint, result };
      }),
    );
    if (results.every((entry) => entry.result.status === 'compared')) break;
    await context.page.frames(1);
  }
  return { snapshot, results };
}

/** Names a limit candidate for the table. */
function limitName(limit) {
  return limit?.kind === 'footprint'
    ? `${limit.propId}#${limit.partIndex}`
    : limit?.kind === 'body'
      ? limit.entityId
      : (limit?.kind ?? 'none');
}

async function walkFace(context, entry, face) {
  const plan = planApproach(face);
  const base = {
    pass: 'walk',
    propId: entry.prop.propId,
    partIndex: entry.part.partIndex,
    side: face.side,
  };
  // A face flush against a wall or another part has a start no body can stand on.
  const cover = nearestLimit(plan.start, context.environment);
  if (cover !== null && cover.clearance < 0)
    return {
      ...base,
      expected: 'start',
      measured: limitName(cover),
      category: 'start_blocked',
      verdict: 'unassessed',
    };
  const home = (await context.page.read()).summary.spaceId;
  const crossed = async () => {
    await returnHome(context, home);
    return {
      ...base,
      expected: home,
      measured: 'crossed',
      category: 'crossed',
      verdict: 'unassessed',
    };
  };
  const result = await walkTo(context, plan, 'contact');
  if (result.outcome === 'crossed') return crossed();
  if (result.outcome === 'unreachable')
    return {
      ...base,
      expected: 'start',
      measured: result.remaining,
      category: 'unreachable',
      verdict: 'unassessed',
      detail: { start: result.start, path: result.path },
    };
  if (result.outcome !== 'contact')
    return {
      ...base,
      expected: 'contact',
      measured: null,
      category: result.outcome,
      verdict: 'unassessed',
    };
  // The band uses the per-frame approach samples, not the coarser leg timing.
  const walkSpeed = measureWalkSpeed(result.samples);
  const position = ground(result.samples[result.contact].position);
  const snapshot = await context.page.read({ full: true, cursor: null, limit: 1 });
  const bodyRadius = snapshot.summary.bodyRadiusMeters;
  const environment = {
    footprints: snapshot.footprints.records,
    bodies: snapshot.entities.records
      .filter((entity) => entity.entityId !== snapshot.summary.focusEntityId)
      .map((entity) => ({ entityId: entity.entityId, position: ground(entity.position) })),
    floor: snapshot.summary.walkableFloor,
    bodyRadius,
  };
  const candidates = limitCandidates(position, environment);
  if (!limitedByTarget(candidates, base)) {
    const name = limitName(nearestLimit(position, environment));
    return {
      ...base,
      expected: 'target',
      measured: name,
      category: 'obstructed',
      verdict: 'obstructed',
    };
  }
  const clearance = contactClearance(position, entry.footprint);
  const band = classifyClearance(clearance, bodyRadius, walkSpeed);
  return {
    ...base,
    expected: `${band.expectedMin.toFixed(3)}-${band.expectedMax.toFixed(3)}`,
    measured: clearance,
    category: 'contact',
    verdict: band.verdict,
  };
}

/**
 * The doorway's centre: the mean unhinged position of the door's footprints, whatever its
 * parts are. The prop position is the hinge pivot, so each footprint's current hinge rotation
 * is undone and the authored yaw re-applied.
 */
export function openingCentre(door, footprints) {
  const pivot = ground(door.position);
  const centres = footprints.map((footprint) =>
    toWorld(toLocal(footprint.center, pivot, footprint.yawRadians), pivot, door.yawRadians),
  );
  return [
    centres.reduce((sum, centre) => sum + centre[0], 0) / centres.length,
    centres.reduce((sum, centre) => sum + centre[1], 0) / centres.length,
  ];
}

/**
 * A start inside the resident room, `1.2` m from the doorway along the door's local -Z axis,
 * heading out. `interior` is the walkable floor's centre, inside the room for the shipped
 * rectangular floors (an L-shaped floor would need a better interior point). A portal crosses only when walked
 * outward from its own room, and a room's floor can extend past the doorway, so the body's
 * own side of the doorway plane is not a reliable guide.
 */
export function roomInterior(summary) {
  const floor = summary.walkableFloor;
  return floor === null
    ? ground(summary.focusPosition)
    : [(floor.minX + floor.maxX) / 2, (floor.minZ + floor.maxZ) / 2];
}

/** A start on the room's interior side of a door, heading out through it. */
export function doorPlan(door, footprints, interior, focus = interior) {
  const yaw = door.yawRadians;
  const normal = [-Math.sin(yaw), -Math.cos(yaw)];
  const centre = openingCentre(door, footprints);
  const sideOf = (point) =>
    Math.sign((point[0] - centre[0]) * normal[0] + (point[1] - centre[1]) * normal[1]);
  // A doorway through the floor's centre gives no side; fall back to the body's side.
  const side = sideOf(interior) || sideOf(focus) || 1;
  return {
    side: 'door',
    face: centre,
    start: [
      centre[0] + normal[0] * side * DOOR_START_METERS,
      centre[1] + normal[1] * side * DOOR_START_METERS,
    ],
    heading: [-normal[0] * side, -normal[1] * side],
  };
}

/** Walks to a door's start on the current side; the plan, or the distance left when unreachable. */
async function reachDoor(context, propId) {
  const { prop, snapshot } = await freshProp(context, propId);
  const parts = snapshot.footprints.records.filter((footprint) => footprint.propId === propId);
  if (prop === undefined || parts.length === 0)
    throw new Error(`${propId} is not in ${snapshot.summary.spaceId}`);
  const plan = doorPlan(
    prop,
    parts,
    roomInterior(snapshot.summary),
    ground(snapshot.summary.focusPosition),
  );
  return { plan, reach: await walkTo(context, plan, 'start') };
}

/**
 * Walks through the doorway along the plan: `true` when the room changed through it, `false`
 * when blocked, `null` when the start was lost on the way or control yaw was unavailable.
 */
async function walkThrough(context, plan) {
  const result = await walkTo(context, plan, 'through', DOOR_TIMEOUT_MS);
  return result.outcome === 'through' ? true : result.outcome === 'blocked' ? false : null;
}

/** Fresh, cursor-free reads of the resident room, as after a crossing. */
async function freshProp(context, propId) {
  const snapshot = await context.page.read({ full: true, cursor: null, limit: 1 });
  return {
    snapshot,
    prop: snapshot.props.records.find((prop) => prop.propId === propId),
    door: snapshot.doors.records.find((door) => door.propId === propId),
  };
}

/** Click points in a door's screen rectangle: the centre first, then a 3 x 3 grid. */
export function clickPoints(rect) {
  const points = [[0.5, 0.5]];
  for (const v of [0.25, 0.5, 0.75])
    for (const u of [0.25, 0.5, 0.75]) if (u !== 0.5 || v !== 0.5) points.push([u, v]);
  return points.map(([u, v]) => [rect.x + rect.width * u, rect.y + rect.height * v]);
}

/**
 * Clicks the door's screen rectangle until its state changes, retrying while it is not drawn.
 * The rectangle covers the whole prop, so an open leaf can leave its centre on the empty
 * doorway; further points are tried. Returns the new state, or the reason none was reached:
 * `covered` when every point lay under another layer, so nothing was clicked, otherwise
 * `no_effect`.
 */
async function clickDoor(context, propId) {
  for (let attempt = 0; attempt < RETRY_LIMIT; attempt += 1) {
    const { prop, door } = await freshProp(context, propId);
    const rect = prop?.screenRect ?? null;
    if (rect === null) {
      await context.page.frames(1);
      continue;
    }
    let clickedAny = false;
    for (const [x, y] of clickPoints(rect)) {
      const { clicked, cover } = await context.page.click(x, y);
      context.clicks.push({ propId, x, y, clicked, ...(cover === undefined ? {} : { cover }) });
      if (!clicked) continue;
      clickedAny = true;
      const after = (await freshProp(context, propId)).door?.portalState ?? null;
      if (after !== (door?.portalState ?? null)) return { state: after };
    }
    return { state: null, reason: clickedAny ? 'no_effect' : 'covered' };
  }
  return { state: null, reason: 'not_drawn' };
}

/**
 * Clicks a door through every state the control reaches, walking through after each click
 * from the home side, and walking back after a crossing.
 */
async function doorPass(context, doorProp) {
  const rows = [];
  const home = (await context.page.read()).summary.spaceId;
  const base = { pass: 'door', propId: doorProp.propId, partIndex: 'all' };
  const row = (side, expected, measured, category, verdict) => ({
    ...base,
    side,
    expected,
    measured,
    category,
    verdict,
  });
  for (let click = 0; click < 4; click += 1) {
    const { plan, reach } = await reachDoor(context, doorProp.propId);
    if (reach.outcome === 'crossed') {
      await returnHome(context, home);
      rows.push(row('approach', home, 'crossed', 'crossed', 'unassessed'));
      continue;
    }
    if (reach.outcome !== 'reached') {
      rows.push({
        ...row('approach', 'start', reach.remaining, 'unreachable', 'unassessed'),
        detail: { start: reach.start, path: reach.path },
      });
      break;
    }
    const { state, reason } = await clickDoor(context, doorProp.propId);
    if (state === null) {
      rows.push(row('click', 'state change', null, CLICK_CATEGORIES[reason], 'unassessed'));
      break;
    }
    const crossed = await walkThrough(context, plan);
    if (crossed === null) {
      rows.push(row(state, 'through', null, 'unassessed', 'unassessed'));
      await returnHome(context, home);
      continue;
    }
    const verdict = classifyDoor(state, crossed);
    rows.push(row(state, verdict.expected, crossed ? 'cross' : 'block', 'door', verdict.verdict));
    if (crossed) {
      // A crossing swaps the stage: restart paging in the new room, then walk back.
      context.crossings.push(doorProp.propId);
      await returnHome(context, home, doorProp.propId);
    }
  }
  return rows;
}

/**
 * Walks back into `home` through a door of the current room leading there, preferring
 * `propId`, then the nearest. Any open door can be crossed by accident while walking, so
 * every pass recovers through this rather than assuming which door it came through.
 */
async function returnHome(context, home, propId = null) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const snapshot = await context.page.read({ full: true, cursor: null, limit: 1 });
    if (snapshot.summary.spaceId === home) return;
    const focus = ground(snapshot.summary.focusPosition);
    const candidates = snapshot.doors.records
      .filter((door) => door.targetSpaceId === home)
      .map((door) => {
        const prop = snapshot.props.records.find((record) => record.propId === door.propId);
        const parts = snapshot.footprints.records.filter(
          (footprint) => footprint.propId === door.propId,
        );
        if (prop === undefined || parts.length === 0) return null;
        const plan = doorPlan(prop, parts, roomInterior(snapshot.summary), focus);
        const distance = Math.hypot(plan.start[0] - focus[0], plan.start[1] - focus[1]);
        return { door, plan, rank: door.propId === propId ? -1 : distance };
      })
      .filter((candidate) => candidate !== null)
      .sort((a, b) => a.rank - b.rank);
    const chosen = candidates[0];
    if (chosen === undefined) break;
    context.crossings.push(chosen.door.propId);
    await walkThrough(context, chosen.plan);
  }
  if ((await context.page.read()).summary.spaceId !== home)
    throw new Error(`could not walk back into ${home}`);
}

/** Crosses into a requested room through a resident door the controls can open. */
async function crossTo(context, spaceId) {
  const snapshot = await context.page.read({ full: true, cursor: null, limit: 1 });
  if (snapshot.summary.spaceId === spaceId) return;
  const door = snapshot.doors.records.find((record) => record.targetSpaceId === spaceId);
  if (door === undefined) throw new Error(`no door from ${snapshot.summary.spaceId} to ${spaceId}`);
  const { plan, reach } = await reachDoor(context, door.propId);
  if (reach.outcome !== 'reached') throw new Error(`could not reach ${door.propId}`);
  for (let click = 0; click < 4; click += 1) {
    const { door: current } = await freshProp(context, door.propId);
    if (current?.portalState === 'open' || current?.portalState === 'ajar') {
      if (await walkThrough(context, plan)) {
        context.crossings.push(door.propId);
        return;
      }
      break;
    }
    if ((await clickDoor(context, door.propId)).state === null) break;
  }
  throw new Error(`could not cross into ${spaceId}`);
}

/** Numeric, walk and door passes over one bounded page of the resident room's props. */
export async function probeRoom(context) {
  if (context.space !== null) await crossTo(context, context.space);
  const { snapshot, results } = await numericPass(context);
  // Static limits for start checks; bodies move, so they are left to the walk itself.
  context.environment = {
    footprints: snapshot.footprints.records,
    bodies: [],
    floor: snapshot.summary.walkableFloor,
    bodyRadius: snapshot.summary.bodyRadiusMeters,
  };
  // Kept on the context so a run that fails part-way still writes what it measured.
  const rows = context.rows;
  context.spaceId = snapshot.summary.spaceId;
  for (const entry of results) {
    if (entry.result.status !== 'compared') {
      rows.push({
        pass: 'numeric',
        propId: entry.prop.propId,
        partIndex: entry.part.partIndex,
        side: 'all',
        expected: 'fresh',
        measured: entry.result.reason,
        category: 'unread',
        verdict: 'unassessed',
      });
      continue;
    }
    rows.push(...entry.result.rows.map((row) => ({ pass: 'numeric', ...row })));
  }
  for (const entry of results) {
    if (entry.result.status !== 'compared' || entry.prop.isPortal) continue;
    if (entry.result.rows.some((row) => row.category === 'overhead')) continue;
    for (const face of facesFor(entry.footprint)) rows.push(await walkFace(context, entry, face));
  }
  for (const prop of snapshot.page.records.filter((record) => record.isPortal))
    rows.push(...(await doorPass(context, prop)));
  return {
    spaceId: snapshot.summary.spaceId,
    stageId: snapshot.summary.stageId,
    clicks: context.clicks,
    rows,
    cursor: snapshot.page.cursor,
    // The listing is in page order, so the unreached props follow this page's last record.
    unreached:
      snapshot.page.cursor === null
        ? []
        : snapshot.props.records
            .slice(
              snapshot.props.records.findIndex(
                (prop) => prop.propId === snapshot.page.records.at(-1)?.propId,
              ) + 1,
            )
            .map((prop) => prop.propId),
  };
}

export async function runProbe(host = defaultHost(), argv = process.argv.slice(2)) {
  const abort = new globalThis.AbortController();
  let signalName, vite, directory, failure, report;
  // Hoisted so a run that fails part-way can still write the rows it measured.
  let context = null;
  const onInterrupt = () => {
    signalName = 'SIGINT';
    abort.abort();
  };
  const onTerminate = () => {
    signalName = 'SIGTERM';
    abort.abort();
  };
  const timer = setTimeout(() => abort.abort(), 20 * 60_000);
  host.signals.on('SIGINT', onInterrupt);
  host.signals.on('SIGTERM', onTerminate);
  try {
    const options = parseArgs(argv);
    if (await host.port())
      throw new Error('127.0.0.1:5173 is occupied; existing process preserved');
    const matrix = parse(await host.fs.readFile(join(host.cwd, MATRIX), 'utf8'));
    const keys = movementKeys(matrix);
    directory = join(host.cwd, '.playtest', 'probes', `probe-${host.id()}`);
    await host.fs.mkdir(directory, { recursive: true });
    vite = host.startVite(host.cwd);
    const wait = async (predicate, timeoutMs, message) => {
      const deadline = host.now() + timeoutMs;
      while (host.now() < deadline) {
        abort.signal.throwIfAborted();
        vite.check();
        if (await predicate()) return;
        await host.sleep(100, abort.signal);
      }
      throw new Error(message);
    };
    await wait(() => host.port(), 30_000, 'Vite readiness timeout (30 s)');
    report = await withBrowser(host, directory, abort.signal, async (cli) => {
      // Offline containment, as smoke: block every request outside the game origin first.
      await cli(['run-code', guard]);
      await cli(['goto', ORIGIN]);
      let outcome, error;
      try {
        const evaluate = async (expression) => JSON.parse(await cli(['--raw', 'eval', expression]));
        await wait(
          () => evaluate('() => !!globalThis.__UPLIFT_AGENT_PLAYTEST__'),
          10_000,
          'contract polling timeout (10 s)',
        );
        const version = await evaluate('() => globalThis.__UPLIFT_AGENT_PLAYTEST__.version');
        if (version !== matrix.contract_version) throw new Error('contract version mismatch');
        const page = createPage(cli);
        await wait(
          async () => {
            const { summary } = await page.read();
            return (
              summary.state === 'drawing' &&
              summary.focusPosition !== null &&
              !summary.labMode &&
              !summary.paused
            );
          },
          10_000,
          'drawing state timeout',
        );
        context = {
          page,
          keys,
          space: options.space,
          cursor: options.cursor,
          limit: options.limit,
          walkSpeed: null,
          clicks: [],
          crossings: [],
          rows: [],
          spaceId: null,
        };
        outcome = await probeRoom(context);
      } catch (caught) {
        error = caught;
      }
      // Reset, so later rounds start from the authored world; never hide the first failure.
      try {
        await cli(['goto', ORIGIN], { signal: undefined, timeoutMs: 10_000 });
      } catch (caught) {
        error ??= caught;
      }
      if (error !== undefined) throw error;
      return outcome;
    });
    const table = join(directory, 'table.md');
    await host.fs.writeFile(join(directory, 'rows.json'), JSON.stringify(report, null, 2));
    await host.fs.writeFile(table, `# Probe ${report.spaceId}\n\n${renderTable(report.rows)}`);
    const findings = report.rows.filter((row) => row.verdict === 'finding').length;
    host.out(
      `Probe of ${report.spaceId}: ${report.rows.length} rows, ${findings} findings; inspect ${table}\n`,
    );
    if (report.cursor !== null)
      host.out(
        `Continue with: npm run playtest:probe -- --space ${report.spaceId} --cursor ${report.cursor}\nUnreached: ${report.unreached.join(', ')}\n`,
      );
  } catch (error) {
    failure = error;
  } finally {
    clearTimeout(timer);
    host.signals.off('SIGINT', onInterrupt);
    host.signals.off('SIGTERM', onTerminate);
    if (vite?.pid) {
      try {
        await host.terminate(vite.pid, { graceMs: 500 });
      } catch (error) {
        failure ??= error;
      }
    }
  }
  if (failure && context !== null && context.rows.length > 0 && directory) {
    const partial = join(directory, 'table.md');
    try {
      await host.fs.writeFile(
        join(directory, 'rows.json'),
        JSON.stringify(
          {
            failed: failure.message,
            spaceId: context.spaceId,
            clicks: context.clicks,
            rows: context.rows,
          },
          null,
          2,
        ),
      );
      await host.fs.writeFile(
        partial,
        `# Probe ${context.spaceId} (incomplete: ${failure.message})\n\n${renderTable(context.rows)}`,
      );
      host.err(`Partial table: ${partial}\n`);
    } catch {
      /* The failure below is still reported. */
    }
  }
  if (failure) host.err(`Probe failed: ${failure.message}\n`);
  return {
    exitCode: failure ? (signalName === 'SIGINT' ? 130 : signalName === 'SIGTERM' ? 143 : 1) : 0,
    directory,
    report,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const result = await runProbe();
  process.exitCode = result.exitCode;
}
