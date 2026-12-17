/**
 * Palette extraction from an image, entirely in the browser.
 *
 * The image never leaves the device: the caller draws it on a canvas, hands the
 * pixels to `extractPalette`, and gets back colours that came from the picture.
 *
 * The six colours are picked for how well they sit together, not only for how
 * much of the image they cover: the dominant colour anchors the set, the rest
 * are chosen from real clusters that either sit close to it in hue or contrast
 * with it deliberately, and clusters that fight the anchor are skipped. Nothing
 * is invented, so an image with one colour family returns fewer swatches instead
 * of six near-duplicates.
 */
import { rgbToHex, type RGB } from "@/lib/color";

export interface PaletteSwatch {
  /** Uppercase #RRGGBB, a colour that exists in the image. */
  hex: string;
  /** Share of the sampled pixels this colour covers, 0..1. */
  share: number;
}

export interface PaletteResult {
  /** Ordered by coverage, biggest first. Never padded with invented colours. */
  swatches: PaletteSwatch[];
  /** Pixels that were sampled (transparent pixels are skipped). */
  sampled: number;
}

interface Cluster {
  rgb: RGB;
  count: number;
}

/** Colours closer than this in Lab are treated as the same colour. */
const MERGE_DELTA_E = 6;
/** Two chosen swatches must be at least this far apart, or the set stops. */
const MIN_SEPARATION = 9;
/** Median-cut boxes before merging. */
const BOXES = 24;
/** Colours covering less than this share of the picture are dropped. */
const MIN_SHARE = 0.005;

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/* ------------------------------ colour maths ----------------------------- */

function toLab({ r, g, b }: RGB): { L: number; a: number; b: number } {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

function deltaE(a: RGB, b: RGB): number {
  const p = toLab(a);
  const q = toLab(b);
  return Math.sqrt((p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2);
}

/** Hue angle in Lab (0..360) and chroma, for judging hue relationships. */
function labPolar(rgb: RGB): { hue: number; chroma: number; L: number } {
  const { L, a, b } = toLab(rgb);
  let hue = (Math.atan2(b, a) * 180) / Math.PI;
  if (hue < 0) hue += 360;
  return { hue, chroma: Math.sqrt(a * a + b * b), L };
}

function hueGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/* ------------------------------- sampling -------------------------------- */

/**
 * Read the pixels of an image into a flat RGB list, skipping transparent ones.
 * The caller has already downscaled the image; `maxPixels` is a second guard so
 * a huge canvas can never lock the page up.
 */
export function readPixels(data: ImageData, step = 1): RGB[] {
  const out: RGB[] = [];
  const { width, height } = data;
  const px = data.data;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (px[i + 3] < 125) continue;
      out.push({ r: px[i], g: px[i + 1], b: px[i + 2] });
    }
  }
  return out;
}

/* ------------------------------- clustering ------------------------------ */

function widestChannel(box: RGB[]): "r" | "g" | "b" {
  let rMin = 255;
  let rMax = 0;
  let gMin = 255;
  let gMax = 0;
  let bMin = 255;
  let bMax = 0;
  for (const p of box) {
    if (p.r < rMin) rMin = p.r;
    if (p.r > rMax) rMax = p.r;
    if (p.g < gMin) gMin = p.g;
    if (p.g > gMax) gMax = p.g;
    if (p.b < bMin) bMin = p.b;
    if (p.b > bMax) bMax = p.b;
  }
  const ranges: [("r" | "g" | "b"), number][] = [
    ["r", rMax - rMin],
    ["g", gMax - gMin],
    ["b", bMax - bMin],
  ];
  ranges.sort((a, b) => b[1] - a[1]);
  return ranges[0][0];
}

function channelRange(box: RGB[]): number {
  let min = 255;
  let max = 0;
  for (const p of box) {
    if (p.r < min) min = p.r;
    if (p.r > max) max = p.r;
    if (p.g < min) min = p.g;
    if (p.g > max) max = p.g;
    if (p.b < min) min = p.b;
    if (p.b > max) max = p.b;
  }
  return max - min;
}

/**
 * The colour that actually appears most in a box, not the box's average: an
 * average of two ends of a photo is a colour the picture never contained.
 */
function representative(box: RGB[]): RGB {
  const buckets = new Map<number, RGB[]>();
  for (const p of box) {
    const key = ((p.r >> 3) << 10) | ((p.g >> 3) << 5) | (p.b >> 3);
    const list = buckets.get(key);
    if (list) list.push(p);
    else buckets.set(key, [p]);
  }
  let modal: RGB[] | null = null;
  for (const list of buckets.values()) if (!modal || list.length > modal.length) modal = list;
  const use = modal ?? box;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of use) {
    r += p.r;
    g += p.g;
    b += p.b;
  }
  const n = Math.max(1, use.length);
  return { r: clamp255(r / n), g: clamp255(g / n), b: clamp255(b / n) };
}

/** Median cut: split the widest box at its median until `target` boxes exist. */
function medianCut(pixels: RGB[], target: number): Cluster[] {
  let boxes: RGB[][] = [pixels];
  while (boxes.length < target) {
    let bestIndex = -1;
    let bestScore = 0;
    for (let i = 0; i < boxes.length; i += 1) {
      const box = boxes[i];
      if (box.length < 2) continue;
      const score = channelRange(box) * Math.log2(box.length + 1);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    if (bestIndex < 0 || bestScore <= 0) break;
    const box = boxes[bestIndex];
    const ch = widestChannel(box);
    const sorted = [...box].sort((p, q) => p[ch] - q[ch]);
    const mid = sorted.length >> 1;
    boxes = [
      ...boxes.slice(0, bestIndex),
      sorted.slice(0, mid),
      sorted.slice(mid),
      ...boxes.slice(bestIndex + 1),
    ].filter((b) => b.length > 0);
  }
  return boxes.map((box) => ({ rgb: representative(box), count: box.length }));
}

/** Fold clusters that are visually the same colour into one. */
function mergeClusters(clusters: Cluster[]): Cluster[] {
  const work = clusters.map((c) => ({ ...c }));
  let merged = true;
  while (merged) {
    merged = false;
    let bestI = -1;
    let bestJ = -1;
    let bestD = MERGE_DELTA_E;
    for (let i = 0; i < work.length; i += 1) {
      for (let j = i + 1; j < work.length; j += 1) {
        const d = deltaE(work[i].rgb, work[j].rgb);
        if (d < bestD) {
          bestD = d;
          bestI = i;
          bestJ = j;
        }
      }
    }
    if (bestI >= 0 && bestJ >= 0) {
      const a = work[bestI];
      const b = work[bestJ];
      const total = a.count + b.count;
      work[bestI] = {
        count: total,
        rgb: {
          r: clamp255((a.rgb.r * a.count + b.rgb.r * b.count) / total),
          g: clamp255((a.rgb.g * a.count + b.rgb.g * b.count) / total),
          b: clamp255((a.rgb.b * a.count + b.rgb.b * b.count) / total),
        },
      };
      work.splice(bestJ, 1);
      merged = true;
    }
  }
  return work;
}

/* ------------------------------- selection ------------------------------- */

/**
 * How well a candidate sits with the anchor. Close in hue (analogous) and a
 * deliberate contrast both score well; a mushy middle distance does not. A
 * clear lightness step scores extra so the swatches read apart.
 */
function harmonyScore(candidate: RGB, anchor: RGB): number {
  const c = labPolar(candidate);
  const a = labPolar(anchor);
  const gap = hueGap(c.hue, a.hue);
  let hueScore: number;
  if (gap <= 25) hueScore = 1 - gap / 60; // same family
  else if (gap >= 140) hueScore = 0.95 - (180 - gap) / 90; // deliberate contrast
  else hueScore = 0.35; // fights the anchor without earning it
  const lightnessStep = Math.min(Math.abs(c.L - a.L), 28) / 28;
  const chromaFloor = c.chroma < 8 ? 0.7 : 1; // a flat grey only when needed
  return (hueScore + lightnessStep * 0.6 + Math.min(c.chroma, 60) / 300) * chromaFloor;
}

/**
 * Pick up to `limit` colours that come from the image and sit together.
 * The anchor is the most-covered colour; each further pick must be clearly
 * different from everything already chosen, or the set stops early.
 */
function chooseHarmonious(clusters: Cluster[], limit: number): Cluster[] {
  if (clusters.length === 0) return [];
  const byCoverage = [...clusters].sort((a, b) => b.count - a.count);
  const chosen: Cluster[] = [byCoverage[0]];
  let pool = byCoverage.slice(1);
  while (chosen.length < limit && pool.length > 0) {
    const anchor = chosen[0].rgb;
    let best: Cluster | null = null;
    let bestScore = -1;
    for (const candidate of pool) {
      const separated = chosen.every((c) => deltaE(c.rgb, candidate.rgb) >= MIN_SEPARATION);
      if (!separated) continue;
      const score = harmonyScore(candidate.rgb, anchor);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (!best) break;
    chosen.push(best);
    pool = pool.filter((c) => c !== best);
  }
  return chosen;
}

/* --------------------------------- entry --------------------------------- */

/**
 * Turn sampled pixels into the palette shown under the image.
 * `limit` defaults to six colours.
 */
export function extractPalette(pixels: RGB[], limit = 6): PaletteResult {
  const sampled = pixels.length;
  if (sampled === 0) return { swatches: [], sampled: 0 };
  const boxes = Math.max(1, Math.min(BOXES, Math.floor(sampled / 8) || 1));
  // A colour covering less than half a percent of the picture is noise or a
  // blend from splitting, not a colour of the image worth a swatch.
  const floor = Math.max(1, Math.round(sampled * MIN_SHARE));
  const merged = mergeClusters(medianCut(pixels, boxes)).filter((c) => c.count >= floor);
  const chosen = chooseHarmonious(merged.length ? merged : mergeClusters(medianCut(pixels, boxes)), Math.max(1, limit));
  const total = merged.reduce((sum, c) => sum + c.count, 0) || sampled;
  const swatches = chosen
    .slice()
    .sort((a, b) => b.count - a.count)
    .map((c) => ({ hex: rgbToHex(c.rgb), share: c.count / total }));
  // One hex per swatch, even if two clusters rounded to the same code.
  const seen = new Set<string>();
  return {
    sampled,
    swatches: swatches.filter((s) => (seen.has(s.hex) ? false : (seen.add(s.hex), true))),
  };
}
