/**
 * Playtest capture analysis core (`scripts/playtest/analysis-core.mjs`).
 *
 * Pure functions over decoded frames `{ width, height, data }`, where `data` is packed sRGB
 * `rgb24`. Every lightness reading is Oklab `L` (perceptual, 0 to 1). Readings are descriptive:
 * they frame a comparison for the owner and never decide taste. No palette, rectangle or room
 * value is built in; callers pass them in.
 */
import { z } from 'zod';

/** @typedef {{ width: number, height: number, data: Uint8Array }} Frame */
/** @typedef {{ x: number, y: number, width: number, height: number }} Rect */

/**
 * Calibrated on canvas captures of the three shipped rooms (3 Dec 2026, starter hold): half the
 * lowest shipped value. Every room's 99th-percentile `L` was 0.2921, giving blank 0.146; the
 * lowest `L` standard deviation was 0.0212 (record hall), giving flat 0.0106.
 */
export const BLANK_L_THRESHOLD = 0.146;
export const FLAT_STD_THRESHOLD = 0.0106;
export const HISTOGRAM_BINS = 64;
export const DOMINANT_BIN_SIZE = 0.04;
export const DOMINANT_COUNT = 8;
export const FULL_SCAN_PIXELS = 4_000_000;
export const MAX_FRAME_PIXELS = 16_000_000;

const HEX = /^#[0-9a-fA-F]{6}$/;

const RectSchema = z
  .object({
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  })
  .strict();

const NamedRectSchema = RectSchema.extend({ id: z.string().min(1) }).strict();

/** Input arrays are capped so a hostile input cannot make analysis quadratic in practice. */
export const MAX_INPUT_ENTRIES = 64;

/** The JSON analysis input; every field is optional. */
export const AnalysisInputSchema = z
  .object({
    palette: z
      .record(z.string().min(1), z.string().regex(HEX))
      .refine((palette) => Object.keys(palette).length <= MAX_INPUT_ENTRIES, 'too many roles')
      .optional(),
    rectangles: z.array(NamedRectSchema).max(MAX_INPUT_ENTRIES).optional(),
    ignore: z.array(RectSchema).max(MAX_INPUT_ENTRIES).optional(),
    bands: z.number().int().min(2).max(10).optional(),
    tiers: z.array(NamedRectSchema).max(MAX_INPUT_ENTRIES).optional(),
    reservedHues: z
      .object({
        hues: z
          .array(
            z
              .object({
                id: z.string().min(1),
                hex: z.string().regex(HEX),
                toleranceDegrees: z.number().positive().max(180),
                minChroma: z.number().nonnegative().optional(),
              })
              .strict(),
          )
          .min(1)
          .max(MAX_INPUT_ENTRIES),
        signals: z.array(RectSchema).max(MAX_INPUT_ENTRIES).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

/** Rejects rectangles that leave the frame; returns the offending field names. */
export function outsideRectangles(input, width, height) {
  const outside = [];
  const check = (rect, label) => {
    if (rect.x + rect.width > width || rect.y + rect.height > height) outside.push(label);
  };
  input.rectangles?.forEach((rect) => check(rect, `rectangles.${rect.id}`));
  input.ignore?.forEach((rect, index) => check(rect, `ignore.${index}`));
  input.tiers?.forEach((rect) => check(rect, `tiers.${rect.id}`));
  input.reservedHues?.signals?.forEach((rect, index) => check(rect, `signals.${index}`));
  return outside;
}

/** sRGB channel (0 to 255) to linear light (0 to 1). */
export function srgbToLinear(channel) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Linear light (0 to 1) to an sRGB channel (0 to 255), clamped and rounded. */
export function linearToSrgb(value) {
  const v = Math.min(1, Math.max(0, value));
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(c * 255);
}

function linearToOklab(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** sRGB bytes to Oklab `[L, a, b]`. */
export function srgbToOklab(r, g, b) {
  return linearToOklab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b));
}

export function hexToOklab(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return srgbToOklab((value >> 16) & 255, (value >> 8) & 255, value & 255);
}

function oklabToHex(L, a, b) {
  const [r, g, bl] = oklabToLinear(L, a, b);
  return `#${[r, g, bl]
    .map((channel) => linearToSrgb(channel).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Euclidean distance in Oklab, `ΔE_ok`. */
export function deltaE(first, second) {
  return Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
}

function inside(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

/** Counts, per pixel, how many of `rects` cover it, clipped to the frame. */
function coverage(rects, width, height) {
  const counts = new Uint8Array(width * height);
  for (const rect of rects) {
    const right = Math.min(width, rect.x + rect.width);
    const bottom = Math.min(height, rect.y + rect.height);
    for (let y = rect.y; y < bottom; y += 1) {
      for (let x = rect.x; x < right; x += 1) {
        const pixel = y * width + x;
        counts[pixel] = Math.min(255, counts[pixel] + 1);
      }
    }
  }
  return counts;
}

/** Nearest-rank percentile of an ascending array, or `null` when empty. */
function percentile(sorted, fraction) {
  if (sorted.length === 0) return null;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[index];
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

function bandOccupancy(lightness, count) {
  const occupancy = new Array(count).fill(0);
  for (const L of lightness) occupancy[Math.min(count - 1, Math.floor(L * count))] += 1;
  return occupancy.map((value) => (lightness.length === 0 ? 0 : value / lightness.length));
}

function round(value, digits = 4) {
  return value === null ? null : Math.round(value * 10 ** digits) / 10 ** digits;
}

/**
 * Analyses one frame. `ignore` rectangles are excluded from every reading. Rectangles must lie
 * inside the frame (see `outsideRectangles`). Every reading uses every counted pixel except the
 * dominant colours, which sample a staggered grid above 4 megapixels. Medians and percentiles
 * are nearest-rank, taking the lower middle for an even count.
 */
export function analyseFrame(frame, input = {}, options = {}) {
  const blankL = options.blankL ?? BLANK_L_THRESHOLD;
  const flatStd = options.flatStd ?? FLAT_STD_THRESHOLD;
  const fullScanPixels = options.fullScanPixels ?? FULL_SCAN_PIXELS;
  const bands = input.bands ?? 5;
  const ignore = input.ignore ?? [];
  const { width, height, data } = frame;
  const pixelCount = width * height;
  const stride = pixelCount > fullScanPixels ? Math.ceil(pixelCount / fullScanPixels) : 1;

  const ignored = coverage(ignore, width, height);
  const oklab = new Float64Array(pixelCount * 3);
  const counted = new Uint8Array(pixelCount);
  const lightness = [];
  let first = null;
  let uniform = true;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      if (ignored[pixel] !== 0) continue;
      const offset = pixel * 3;
      const r = data[offset];
      const g = data[offset + 1];
      const b = data[offset + 2];
      if (first === null) first = [r, g, b];
      else if (r !== first[0] || g !== first[1] || b !== first[2]) uniform = false;
      const [L, A, B] = srgbToOklab(r, g, b);
      oklab[offset] = L;
      oklab[offset + 1] = A;
      oklab[offset + 2] = B;
      counted[pixel] = 1;
      lightness.push(L);
    }
  }

  const sortedL = Float64Array.from(lightness).sort();
  const histogram = new Array(HISTOGRAM_BINS).fill(0);
  let sum = 0;
  for (const L of lightness) {
    histogram[Math.min(HISTOGRAM_BINS - 1, Math.floor(L * HISTOGRAM_BINS))] += 1;
    sum += L;
  }
  const mean = lightness.length === 0 ? 0 : sum / lightness.length;
  const variance =
    lightness.length === 0
      ? 0
      : lightness.reduce((total, L) => total + (L - mean) ** 2, 0) / lightness.length;
  const stdL = Math.sqrt(variance);
  const occupancy = bandOccupancy(lightness, bands);
  const p99 = percentile(sortedL, 0.99);

  // Figure-to-ground: median L inside each rectangle against a 50 % margin ring, clipped to
  // the frame and excluding the other rectangles and ignored pixels.
  const rectangles = input.rectangles ?? [];
  const covered = coverage(rectangles, width, height);
  const figureGround = rectangles.map((rect) => {
    const marginX = Math.round(rect.width * 0.5);
    const marginY = Math.round(rect.height * 0.5);
    const ring = {
      x: Math.max(0, rect.x - marginX),
      y: Math.max(0, rect.y - marginY),
      right: Math.min(width, rect.x + rect.width + marginX),
      bottom: Math.min(height, rect.y + rect.height + marginY),
    };
    const insideL = [];
    const surroundL = [];
    for (let y = ring.y; y < ring.bottom; y += 1) {
      for (let x = ring.x; x < ring.right; x += 1) {
        const pixel = y * width + x;
        if (counted[pixel] === 0) continue;
        const L = oklab[pixel * 3];
        // Outside this rectangle, any coverage belongs to another rectangle.
        if (inside(rect, x, y)) insideL.push(L);
        else if (covered[pixel] === 0) surroundL.push(L);
      }
    }
    const figure = median(insideL);
    const ground = median(surroundL);
    return {
      id: rect.id,
      insideMedianL: round(figure),
      surroundMedianL: round(ground),
      deltaL: figure === null || ground === null ? null : round(figure - ground),
      surroundPixels: surroundL.length,
    };
  });

  // Dominant colours: 0.04 Oklab bins over every pixel, or above 4 megapixels a grid whose
  // column offset steps with each row, so a stride never aliases against the row width.
  const bins = new Map();
  let sampled = 0;
  for (let index = 0; index < pixelCount; index += stride) {
    const row = Math.floor(index / width);
    const pixel = row * width + (((index % width) + row) % width);
    if (counted[pixel] === 0) continue;
    const offset = pixel * 3;
    const key = [0, 1, 2]
      .map((axis) => Math.floor(oklab[offset + axis] / DOMINANT_BIN_SIZE))
      .join();
    const bin = bins.get(key) ?? { count: 0, L: 0, a: 0, b: 0 };
    bin.count += 1;
    bin.L += oklab[offset];
    bin.a += oklab[offset + 1];
    bin.b += oklab[offset + 2];
    bins.set(key, bin);
    sampled += 1;
  }
  const palette = Object.entries(input.palette ?? {}).map(([role, hex]) => ({
    role,
    hex,
    oklab: hexToOklab(hex),
  }));
  const dominant = [...bins.values()]
    .sort((left, right) => right.count - left.count)
    .slice(0, DOMINANT_COUNT)
    .map((bin) => {
      const centroid = [bin.L / bin.count, bin.a / bin.count, bin.b / bin.count];
      const nearest = palette
        .map((entry) => ({ role: entry.role, deltaE: deltaE(centroid, entry.oklab) }))
        .sort((left, right) => left.deltaE - right.deltaE)[0];
      return {
        share: round(bin.count / sampled),
        hex: oklabToHex(...centroid),
        oklab: centroid.map((value) => round(value)),
        nearestRole: nearest?.role ?? null,
        deltaE: nearest === undefined ? null : round(nearest.deltaE),
      };
    });

  const tiers = (input.tiers ?? []).map((rect) => {
    const tierL = [];
    for (let y = rect.y; y < rect.y + rect.height; y += 1) {
      for (let x = rect.x; x < rect.x + rect.width; x += 1) {
        const pixel = y * width + x;
        if (counted[pixel] === 1) tierL.push(oklab[pixel * 3]);
      }
    }
    return {
      id: rect.id,
      pixels: tierL.length,
      threeBands: bandOccupancy(tierL, 3).map((value) => round(value)),
      medianL: round(median(tierL)),
    };
  });

  const signals = coverage(input.reservedHues?.signals ?? [], width, height);
  const reservedHues = input.reservedHues?.hues.map((hue) => {
    const target = hexToOklab(hue.hex);
    const targetHue = Math.atan2(target[2], target[1]);
    const minChroma = hue.minChroma ?? 0.04;
    let collisions = 0;
    for (let pixel = 0; pixel < pixelCount; pixel += 1) {
      if (counted[pixel] === 0 || signals[pixel] !== 0) continue;
      const a = oklab[pixel * 3 + 1];
      const b = oklab[pixel * 3 + 2];
      if (Math.hypot(a, b) < minChroma) continue;
      const angle = Math.atan2(b, a) - targetHue;
      const difference = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
      if ((difference * 180) / Math.PI <= hue.toleranceDegrees) collisions += 1;
    }
    return { id: hue.id, collisions };
  });

  return {
    descriptive: true,
    width,
    height,
    pixels: lightness.length,
    lightness: {
      histogram,
      median: round(percentile(sortedL, 0.5)),
      p10: round(percentile(sortedL, 0.1)),
      p90: round(percentile(sortedL, 0.9)),
      p99: round(p99),
      std: round(stdL),
    },
    bands: {
      count: bands,
      occupancy: occupancy.map((value) => round(value)),
      over2Percent: occupancy.filter((value) => value > 0.02).length,
      threeBands: bandOccupancy(lightness, 3).map((value) => round(value)),
    },
    figureGround,
    dominant,
    paletteRoles: palette.length,
    ...(tiers.length > 0 ? { tiers } : {}),
    ...(reservedHues === undefined ? {} : { reservedHues }),
    flags: {
      uniform: lightness.length > 0 && uniform,
      blank:
        lightness.length > 0 &&
        sortedL[Math.min(sortedL.length - 1, Math.ceil(0.99 * sortedL.length) - 1)] < blankL,
      flat: lightness.length > 0 && stdL < flatStd,
    },
    thresholds: { blankL, flatStd },
  };
}

// Machado, Oliveira and Fernandes (2009), severity 1.0, applied in linear RGB.
const CVD_MATRICES = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};

/** A colour-vision-deficiency view of a frame (`'protan'` or `'deutan'`). */
export function simulateCvd(frame, kind) {
  const matrix = CVD_MATRICES[kind];
  if (matrix === undefined) throw new RangeError(`unknown deficiency: ${kind}`);
  const out = new Uint8Array(frame.data.length);
  for (let offset = 0; offset < frame.data.length; offset += 3) {
    const linear = [0, 1, 2].map((axis) => srgbToLinear(frame.data[offset + axis]));
    for (let row = 0; row < 3; row += 1) {
      out[offset + row] = linearToSrgb(
        matrix[row][0] * linear[0] + matrix[row][1] * linear[1] + matrix[row][2] * linear[2],
      );
    }
  }
  return { width: frame.width, height: frame.height, data: out };
}

/** A greyscale view keeping only Oklab `L`. */
export function greyscale(frame) {
  const out = new Uint8Array(frame.data.length);
  for (let offset = 0; offset < frame.data.length; offset += 3) {
    const [L] = srgbToOklab(frame.data[offset], frame.data[offset + 1], frame.data[offset + 2]);
    const [r, g, b] = oklabToLinear(L, 0, 0);
    out[offset] = linearToSrgb(r);
    out[offset + 1] = linearToSrgb(g);
    out[offset + 2] = linearToSrgb(b);
  }
  return { width: frame.width, height: frame.height, data: out };
}
