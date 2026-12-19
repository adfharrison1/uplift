/** Offline blind rounds. Build: <round.json>. Reveal: reveal <round-dir> <A|B|C|D|none> --words-file <file>. */
import { Buffer } from 'node:buffer';
import { createHash, randomInt } from 'node:crypto';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import { z } from 'zod';
import { BLANK_L_THRESHOLD, greyscale, simulateCvd, srgbToOklab } from './analysis-core.mjs';
import {
  defaultDeps as analyseDeps,
  checkInputPath,
  makeDirectoryInside,
  writeAtomic,
  UsageError,
  MissingToolError,
  MAX_IMAGE_BYTES,
  MAX_INPUT_JSON_BYTES,
  probe,
  decode,
} from './analyse.mjs';

const MAX_SAVED_ROUND_BYTES = 16 * 1024 * 1024;
const number = z.number().finite();
const positive = number.positive();
const vec = z.tuple([number, number, number]);
const size = z.object({ width: positive.int().max(16000), height: positive.int().max(16000) });
const lightness = z.object({
  median: number.min(0).max(1),
  p10: number.min(0).max(1),
  p90: number.min(0).max(1),
});
const pose = z.object({
  position: vec,
  yawRadians: number,
  cameraPosition: vec,
  cameraTarget: vec,
  fovDegrees: positive,
});
const params = z.object({
  viewport: size,
  device_scale_factor: positive.max(8),
  renderer_pixel_ratio: positive.max(8),
  antialias: z.boolean(),
});
const variant = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
  description: z.string().max(10000),
  variables: z.array(z.string().min(1)).min(1).max(32),
  params: z.record(z.string(), z.unknown()),
  capture: z.string(),
  sidecar: z.string(),
  readings: z.string(),
  patch: z.string(),
  tuning_pass: z.string().min(1).optional(),
  explanation: z.string().min(1).optional(),
});
const roundFields = {
  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
  scenario: z.string().min(1),
  build_commit: z.string().regex(/^[0-9a-f]{40}$/),
  round_kind: z.enum(['single_variable', 'bundle']),
  scope: z.string().min(1),
  dry_run: z.boolean().default(false),
  screen: size,
  capture_params: params,
  pose,
  variants: z.array(variant).min(2).max(4),
};
const tolerance = number.min(0).max(1);
const targets = z.strictObject({
  reference: z.string().trim().min(1),
  lightness: lightness.refine(({ p10, median, p90 }) => p10 <= median && median <= p90),
});
const legacyRoundSchema = z
  .strictObject({
    ...roundFields,
    tolerance,
    tuning_target: z.enum(['incumbent', 'reference']),
    targets: z.object({ reference: z.string(), lightness }).optional(),
  })
  .refine((round) => round.tuning_target !== 'reference' || round.targets !== undefined);
export const RoundSchema = z.union([
  z.strictObject({
    ...roundFields,
    comparison_mode: z.literal('unconstrained').default('unconstrained'),
  }),
  z.strictObject({ ...roundFields, comparison_mode: z.literal('matched_capture'), tolerance }),
  z.strictObject({
    ...roundFields,
    comparison_mode: z.literal('reference_target'),
    tolerance,
    targets,
  }),
]);
const sidecarSchema = z.object({
  yawRadians: number,
  capture_params: params,
  summary: z.object({
    state: z.literal('drawing'),
    labMode: z.literal(false),
    paused: z.literal(true),
    packId: z.string(),
    stageId: z.string(),
    spaceId: z.string(),
    focusEntityId: z.string(),
    focusPosition: vec,
    camera: z.object({ position: vec, target: vec, fovDegrees: positive }),
    canvas: z.object({ cssWidth: positive, cssHeight: positive, pixelRatio: positive }),
  }),
});
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const keys = ['median', 'p10', 'p90'];
const delta = (a, b) => Object.fromEntries(keys.map((key) => [key, a[key] - b[key]]));

function isBlankCapture(frame) {
  const pixels = frame.width * frame.height;
  // The whole-frame p99 uses nearest rank. Stop scanning once enough visible pixels qualify.
  const minimum = pixels - Math.ceil(pixels * 0.99) + 1;
  let visible = 0;
  for (let i = 0; i < frame.data.length; i += 3) {
    const [L] = srgbToOklab(frame.data[i], frame.data[i + 1], frame.data[i + 2]);
    if (L >= BLANK_L_THRESHOLD && ++visible === minimum) return false;
  }
  return true;
}

function exceedsTolerance(reading, target, tolerance) {
  // Compare the supplied decimal values, including scientific notation, without rounding
  // an inclusive decimal boundary or widening very small positive tolerances.
  const decimals = [reading, target, tolerance].map((value) => {
    const [coefficient, exponent] = value.toExponential().split('e');
    const fraction = coefficient.split('.')[1]?.length ?? 0;
    return { digits: BigInt(coefficient.replace('.', '')), scale: Number(exponent) - fraction };
  });
  const scale = Math.min(...decimals.map((decimal) => decimal.scale));
  const [actual, expected, limit] = decimals.map(
    ({ digits, scale: places }) => digits * 10n ** BigInt(places - scale),
  );
  const difference = actual - expected;
  return difference < -limit || difference > limit;
}

/**
 * Deterministic Fisher-Yates; seed fixed on disk before publishing any pictures. Each draw is
 * a well-mixed 32-bit value (a Weyl step through the MurmurHash3 finaliser), and the swap index
 * comes from its high-order part by rejection, so every order is equally likely. A bare LCG's
 * low bits cycle with short periods and reach only half of the orders.
 */
export function shuffled(ids, seed) {
  const order = [...ids];
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x9e3779b9) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
    value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
    return (value ^ (value >>> 16)) >>> 0;
  };
  for (let i = order.length - 1; i > 0; i -= 1) {
    const span = i + 1;
    const bucket = Math.floor(0x100000000 / span);
    let value;
    do {
      value = next();
    } while (value >= bucket * span);
    const j = Math.floor(value / bucket);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

async function json(path, deps, cap = MAX_INPUT_JSON_BYTES) {
  const file = await checkInputPath(path, deps.cwd, deps.fs, cap);
  return JSON.parse(await deps.fs.readFile(file.absolute, 'utf8'));
}
async function saveRound(directory, record, deps) {
  const text = JSON.stringify(record, null, 2);
  if (Buffer.byteLength(text) > MAX_SAVED_ROUND_BYTES)
    throw new UsageError('saved round exceeds the 16 MiB cap');
  await writeAtomic(deps.fs, join(directory, 'round.json'), text, deps.pid);
}
async function bytes(path, deps, cap = MAX_IMAGE_BYTES) {
  const file = await checkInputPath(path, deps.cwd, deps.fs, cap);
  return deps.fs.readFile(file.absolute);
}
function checkSidecar(raw, round, identity) {
  const parsed = sidecarSchema.safeParse(raw);
  if (!parsed.success)
    throw new UsageError(
      `sidecar rejected: drawing, paused, lab off and complete pose required: ${parsed.error.message}`,
    );
  const { summary: s, yawRadians, capture_params: p } = parsed.data;
  const expected = round.pose;
  const yaw = Math.abs(
    Math.atan2(
      Math.sin(yawRadians - expected.yawRadians),
      Math.cos(yawRadians - expected.yawRadians),
    ),
  );
  if (
    distance(s.focusPosition, expected.position) > 0.01 ||
    yaw > Math.PI / 360 ||
    distance(s.camera.position, expected.cameraPosition) > 0.01 ||
    distance(s.camera.target, expected.cameraTarget) > 0.01 ||
    Math.abs(s.camera.fovDegrees - expected.fovDegrees) > 0.001
  )
    throw new UsageError('sidecar pose drift; recapture');
  if (
    JSON.stringify(p) !== JSON.stringify(round.capture_params) ||
    s.canvas.cssWidth !== p.viewport.width ||
    s.canvas.cssHeight !== p.viewport.height ||
    s.canvas.pixelRatio !== p.renderer_pixel_ratio
  )
    throw new UsageError('sidecar capture parameters differ; recapture');
  const current = [s.packId, s.stageId, s.spaceId, s.focusEntityId].join('/');
  if (identity !== undefined && current !== identity)
    throw new UsageError('sidecar scenario identity differs');
  return current;
}

// Minimal RGB PNG encoder. Decoding stays with the bounded stdin-only analysis tool adapter.
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
}
export function png(frame) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(frame.width);
  header.writeUInt32BE(frame.height, 4);
  header[8] = 8;
  header[9] = 2;
  const scan = Buffer.alloc((frame.width * 3 + 1) * frame.height);
  for (let y = 0; y < frame.height; y += 1)
    scan.set(
      frame.data.subarray(y * frame.width * 3, (y + 1) * frame.width * 3),
      y * (frame.width * 3 + 1) + 1,
    );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(scan)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function crop(frame) {
  const width = Math.min(frame.width, 600),
    height = Math.min(frame.height, 400);
  const x = Math.floor((frame.width - width) / 2),
    y = Math.floor((frame.height - height) / 2);
  const data = new Uint8Array(width * height * 3);
  for (let row = 0; row < height; row += 1)
    data.set(
      frame.data.subarray(
        ((y + row) * frame.width + x) * 3,
        ((y + row) * frame.width + x + width) * 3,
      ),
      row * width * 3,
    );
  return { width, height, data };
}
export function renderSheet(record, revealed = false) {
  const letters = record.shuffle.order.map((_, i) => String.fromCharCode(65 + i));
  const summaries = revealed
    ? record.variants
        .map((v) => {
          const letter = String.fromCharCode(65 + record.shuffle.order.indexOf(v.id));
          const L = v.analysis.lightness;
          const differences = record.round.targets
            ? delta(L, record.round.targets.lightness)
            : null;
          return `<section><h3>${letter}: ${escape(v.description)}</h3><p>Changed: ${escape(v.variables.join(', '))}</p><p>Brightness (0–1): dark range ${L.p10}, middle ${L.median}, bright range ${L.p90}.</p>${differences ? `<p>Reference differences: ${escape(JSON.stringify(differences))}</p>` : ''}</section>`;
        })
        .join('')
    : '';
  const fold = revealed
    ? `<details><summary>Pick recorded: ${escape(record.pick)} — descriptions and descriptive readings</summary><p>${escape(record.owner_words)}</p><p>These readings help check capture quality and brightness balance. Your preference needs no numerical justification.</p>${summaries}<details><summary>Technical details (descriptive diagnostics)</summary><pre>${escape(JSON.stringify({ comparison_mode: record.round.comparison_mode, tuning_target: record.round.tuning_target, tolerance: record.round.tolerance, targets: record.round.targets, shuffle: record.shuffle, variants: record.variants.map((v) => ({ letter: String.fromCharCode(65 + record.shuffle.order.indexOf(v.id)), description: v.description, variables: v.variables, params: v.params, readings: v.analysis, differences: record.round.targets ? delta(v.analysis.lightness, record.round.targets.lightness) : undefined })) }, null, 2))}</pre></details></details>`
    : '<p>Descriptions and readings will be available after your pick is recorded.</p>';
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; connect-src 'none'"><title>Judge sheet</title><style>
body{background:#181818;color:#eee;font:16px system-ui;margin:16px}button,a{color:inherit}button{background:#333;padding:8px}nav{display:flex;gap:10px;flex-wrap:wrap}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;max-width:${record.round.screen.width - 32}px}article{min-width:0}.viewport{overflow:auto;height:${Math.max(180, Math.floor((record.round.screen.height - 240) / 2))}px;background:#111}img{display:block;max-width:none}pre{white-space:pre-wrap;overflow-wrap:anywhere}a{margin-right:12px}h2{margin:8px 0}.crop{display:none}body.crops .full{display:none}body.crops .crop{display:block}@media(max-width:600px){main{grid-template-columns:1fr}}
</style><h1>Compare the pictures</h1><p>Choose a letter or none. Scroll each picture at captured display scale; use Full size to inspect the whole frame. 1:1 crops use one image pixel per display pixel. This ${record.round.dry_run ? 'layout dry run creates no library entry' : 'round records your preference'}.</p><nav aria-label="Views">${['colour', 'greyscale', 'deutan', 'protan'].map((v) => `<button type="button" data-view="${v}" aria-pressed="${v === 'colour'}">${v}</button>`).join('')}<button type="button" id="crops" aria-pressed="false">1:1 centre crops</button></nav><main>${letters.map((letter) => `<article><h2>${letter}</h2><div class="viewport"><img class="full" data-letter="${letter}" src="${letter}-colour.png" alt="Variant ${letter}"><img class="crop" data-letter="${letter}" src="${letter}-colour-crop.png" alt="Variant ${letter} centre crop"></div><p><a data-full="${letter}" href="${letter}-colour-view.html">Full size ${letter}</a><a data-crop="${letter}" href="${letter}-colour-crop-view.html">1:1 crop ${letter}</a></p></article>`).join('')}</main>${fold}<script>
let view='colour';function update(){document.querySelectorAll('img').forEach(img=>{const crop=img.classList.contains('crop');img.src=img.dataset.letter+'-'+view+(crop?'-crop':'')+'.png';img.onload=()=>img.style.width=img.naturalWidth/(crop?devicePixelRatio:${record.round.capture_params.device_scale_factor})+'px'});document.querySelectorAll('[data-full]').forEach(a=>a.href=a.dataset.full+'-'+view+'-view.html');document.querySelectorAll('[data-crop]').forEach(a=>a.href=a.dataset.crop+'-'+view+'-crop-view.html')}
document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{view=button.dataset.view;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b===button));update()});document.getElementById('crops').onclick=function(){document.body.classList.toggle('crops');this.setAttribute('aria-pressed',document.body.classList.contains('crops'));this.textContent=document.body.classList.contains('crops')?'Back to full pictures':'1:1 centre crops';update()};update();
</script></html>`;
}

/** Local image viewers retain an explicit route back to the comparison, including offline. */
function renderImageView(prefix, isCrop) {
  const image = `${prefix}${isCrop ? '-crop' : ''}.png`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>Capture view</title><style>body{margin:16px;background:#181818;color:#eee;font:18px system-ui}nav{position:sticky;top:0;background:#181818;padding:16px 0}a,button{color:inherit}button{background:#333;padding:8px;margin-left:8px}img{display:block;max-width:none}</style><nav><a href="sheet.html">← Back to comparison</a><button id="larger">Larger</button><button id="smaller">Smaller</button><button id="pixels">1:1 pixels</button><button id="fit">Fit window</button></nav><img src="${image}" alt="${isCrop ? 'Centre crop' : 'Full capture'} ${prefix[0]}"><script>const img=document.querySelector('img');let scale=${isCrop ? '1/devicePixelRatio' : '1'};function size(){img.style.width=img.naturalWidth*scale+'px'}img.onload=size;if(img.complete)size();document.getElementById('larger').onclick=()=>{scale=Math.min(8,scale*2);size()};document.getElementById('smaller').onclick=()=>{scale=Math.max(0.0625,scale/2);size()};document.getElementById('pixels').onclick=()=>{scale=1/devicePixelRatio;size()};document.getElementById('fit').onclick=()=>{scale=Math.max(0.01,Math.min((innerWidth-32)/img.naturalWidth,(innerHeight-100)/img.naturalHeight));size()};</script></html>`;
}

export function defaultDeps() {
  const deps = analyseDeps();
  return {
    ...deps,
    seed: () => randomInt(0x100000000),
    loadFrame: async (data, name) => {
      const { width, height } = await probe(deps, name, data);
      return {
        width,
        height,
        data: await decode(deps, name, data, width, height, { requireOpaque: true }),
      };
    },
  };
}
async function build(input, deps) {
  const result = RoundSchema.safeParse(await json(input, deps));
  if (!result.success) throw new UsageError(`invalid round: ${result.error.message}`);
  const round = result.data;
  if (new Set(round.variants.map((v) => v.id)).size !== round.variants.length)
    throw new UsageError('duplicate variant id');
  if (
    round.variants.some(
      (variant, index) =>
        variant.tuning_pass !== undefined &&
        (index === 0 || round.comparison_mode === 'unconstrained'),
    )
  )
    throw new UsageError('invalid round: a tuning pass applies only to a constrained challenger');
  if (
    round.round_kind === 'single_variable' &&
    (round.variants.some((v) => v.variables.length !== 1) ||
      new Set(round.variants.map((v) => v.variables[0])).size !== 1)
  )
    throw new UsageError('single-variable rounds require one shared named variable');
  const variants = [];
  let identity;
  for (const v of round.variants) {
    const sidecar = await json(v.sidecar, deps);
    identity = checkSidecar(sidecar, round, identity);
    const report = await json(v.readings, deps);
    const readings = lightness.safeParse(report.analysis?.lightness);
    if (!readings.success) throw new UsageError(`invalid readings for ${v.id}`);
    const flags = report.analysis.flags;
    if (flags?.blank !== false)
      throw new UsageError(`${v.id}: blank capture or missing blank reading`);
    if (typeof flags.flat !== 'boolean' || typeof flags.uniform !== 'boolean')
      throw new UsageError(`${v.id}: invalid flat/uniform readings`);
    if ((flags.flat || flags.uniform) && !v.explanation?.trim())
      throw new UsageError(`${v.id}: flat/uniform capture requires recapture or explanation`);
    const capture = await bytes(v.capture, deps);
    // Bind the descriptive readings to the exact capture, never a stale report.
    if (report.source?.sha256 !== createHash('sha256').update(capture).digest('hex'))
      throw new UsageError(`readings do not match capture ${v.id}`);
    await bytes(v.patch, deps, MAX_INPUT_JSON_BYTES);
    variants.push({
      ...v,
      capture_sha256: report.source.sha256,
      sidecar_summary: sidecar,
      analysis: report.analysis,
    });
  }
  if (round.comparison_mode !== 'unconstrained') {
    const target =
      round.comparison_mode === 'reference_target'
        ? round.targets.lightness
        : variants[0].analysis.lightness;
    const retune = variants
      .slice(1)
      .filter(
        (v) =>
          !v.tuning_pass?.trim() ||
          keys.some((key) =>
            exceedsTolerance(v.analysis.lightness[key], target[key], round.tolerance),
          ),
      );
    if (retune.length)
      throw new UsageError(
        `retune challengers before showing: ${retune.map((v) => v.id).join(', ')}`,
      );
  }
  const directory = join(deps.cwd, '.playtest', 'rounds', round.id);
  await makeDirectoryInside(
    deps.fs,
    deps.cwd,
    join(deps.cwd, '.playtest', 'rounds'),
    'rounds must remain under .playtest',
  );
  await deps.fs.mkdir(directory); // fresh directory only; never replace an existing round
  try {
    const seed = deps.seed();
    const record = {
      round,
      variants,
      shuffle: {
        seed,
        order: shuffled(
          variants.map((v) => v.id),
          seed,
        ),
      },
    };
    await saveRound(directory, record, deps);
    for (let i = 0; i < record.shuffle.order.length; i += 1) {
      const v = variants.find((v) => v.id === record.shuffle.order[i]);
      const capture = await bytes(v.capture, deps);
      if (v.capture_sha256 !== createHash('sha256').update(capture).digest('hex'))
        throw new UsageError('capture changed during build');
      const frame = await deps.loadFrame(capture, v.capture);
      await deps.fs.writeFile(
        join(directory, `${String.fromCharCode(65 + i)}.patch`),
        await bytes(v.patch, deps, MAX_INPUT_JSON_BYTES),
        { flag: 'wx' },
      );
      if (
        frame.width !==
          round.capture_params.viewport.width * round.capture_params.device_scale_factor ||
        frame.height !==
          round.capture_params.viewport.height * round.capture_params.device_scale_factor
      )
        throw new UsageError(`${v.id}: capture dimensions differ from sidecar`);
      if (frame.data.length !== frame.width * frame.height * 3 || isBlankCapture(frame))
        throw new UsageError(`${v.id}: blank or broken capture`);
      const views = {
        colour: frame,
        greyscale: greyscale(frame),
        deutan: simulateCvd(frame, 'deutan'),
        protan: simulateCvd(frame, 'protan'),
      };
      for (const [name, image] of Object.entries(views)) {
        const prefix = `${String.fromCharCode(65 + i)}-${name}`;
        await deps.fs.writeFile(join(directory, `${prefix}.png`), png(image), { flag: 'wx' });
        await deps.fs.writeFile(join(directory, `${prefix}-crop.png`), png(crop(image)), {
          flag: 'wx',
        });
        for (const isCrop of [false, true]) {
          await deps.fs.writeFile(
            join(directory, `${prefix}${isCrop ? '-crop' : ''}-view.html`),
            renderImageView(prefix, isCrop),
            { flag: 'wx' },
          );
        }
      }
    }
    await writeAtomic(deps.fs, join(directory, 'sheet.html'), renderSheet(record), deps.pid);
    deps.out(`${join(directory, 'sheet.html')}\n`);
  } catch (error) {
    await deps.fs.rm(directory, { recursive: true, force: true });
    throw error;
  }
}
async function reveal(argv, deps) {
  if (argv.length !== 5 || argv[3] !== '--words-file' || !/^(A|B|C|D|none)$/.test(argv[2]))
    throw new UsageError('reveal <round-dir> <A|B|C|D|none> --words-file <file>');
  const directory = resolve(deps.cwd, argv[1]);
  await makeDirectoryInside(deps.fs, deps.cwd, directory, 'round must remain under .playtest');
  const record = await json(join(directory, 'round.json'), deps, MAX_SAVED_ROUND_BYTES);
  const schema =
    record.round && Object.hasOwn(record.round, 'comparison_mode')
      ? RoundSchema
      : legacyRoundSchema;
  record.round = schema.parse(record.round);
  if (
    !z
      .object({
        seed: z.number().int().min(0).max(0xffffffff),
        order: z.array(z.string()).min(2).max(4),
      })
      .safeParse(record.shuffle).success ||
    new Set(record.shuffle.order).size !== record.round.variants.length ||
    record.shuffle.order.some((id) => !record.round.variants.some((v) => v.id === id))
  )
    throw new UsageError('invalid saved shuffle');
  // Refuse a second pick: the first owner record remains authoritative.
  if (argv[2] !== 'none' && argv[2].charCodeAt(0) - 65 >= record.shuffle.order.length)
    throw new UsageError('letter is not on this sheet');
  const words = await bytes(argv[4], deps, MAX_INPUT_JSON_BYTES);
  const owner_words = words.toString('utf8');
  if (!Buffer.from(owner_words).equals(words))
    throw new UsageError('owner words must be valid UTF-8');
  if (record.pick !== undefined && (record.pick !== argv[2] || record.owner_words !== owner_words))
    throw new UsageError('pick already recorded');
  const next = { ...record, pick: argv[2], owner_words };
  await saveRound(directory, next, deps);
  await writeAtomic(deps.fs, join(directory, 'sheet.html'), renderSheet(next, true), deps.pid);
  if (next.pick !== 'none' && !next.round.dry_run) {
    await writeAtomic(
      deps.fs,
      join(directory, 'entry-draft.json'),
      JSON.stringify(
        {
          ...next.round,
          variants: next.variants.map((v) => {
            const letter = String.fromCharCode(65 + next.shuffle.order.indexOf(v.id));
            return {
              ...v,
              letter,
              capture: join(directory, `${letter}-colour.png`),
              crops: [join(directory, `${letter}-colour-crop.png`)],
              patch: join(directory, `${letter}.patch`),
            };
          }),
          shuffle: next.shuffle,
          owner_pick: next.pick,
          owner_words,
          status: 'current',
          preference_kind: 'preference_among_options',
        },
        null,
        2,
      ),
      deps.pid,
    );
  }
  deps.out(`${join(directory, 'sheet.html')}\n`);
}
export async function runJudge(argv, deps = defaultDeps()) {
  try {
    if (argv[0] === 'reveal') await reveal(argv, deps);
    else if (argv.length === 1) await build(argv[0], deps);
    else
      throw new UsageError(
        'use <round.json> or reveal <round-dir> <letter|none> --words-file <file>',
      );
    return 0;
  } catch (error) {
    deps.err(`playtest:judge: ${error instanceof Error ? error.message : String(error)}\n`);
    return error instanceof UsageError ||
      error instanceof z.ZodError ||
      error instanceof SyntaxError
      ? 2
      : error instanceof MissingToolError
        ? 3
        : 1;
  }
}
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = await runJudge(process.argv.slice(2));
