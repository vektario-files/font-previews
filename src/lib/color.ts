export type RGB = { r: number; g: number; b: number };
export type HSL = { h: number; s: number; l: number };

const clamp = (v: number, min = 0, max = 100) => Math.min(max, Math.max(min, v));

export function hexToRgb(hex: string): RGB | null {
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const p = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, "0");
  return `#${p(r)}${p(g)}${p(b)}`.toUpperCase();
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s) / 100;
  const ln = clamp(l) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let [r, g, b] = [0, 0, 0];
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

export const hslToHex = (hsl: HSL) => rgbToHex(hslToRgb(hsl));
export const hexToHsl = (hex: string): HSL | null => {
  const rgb = hexToRgb(hex);
  return rgb ? rgbToHsl(rgb) : null;
};

export const rgbString = (hex: string) => {
  const c = hexToRgb(hex);
  return c ? `rgb(${c.r}, ${c.g}, ${c.b})` : "";
};
export const hslString = (hex: string) => {
  const c = hexToHsl(hex);
  return c ? `hsl(${c.h}, ${c.s}%, ${c.l}%)` : "";
};

export const readableOn = (hex: string) => {
  const c = hexToRgb(hex);
  if (!c) return "#FFFFFF";
  const lum = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  return lum > 0.6 ? "#101828" : "#FFFFFF";
};

export type HarmonyKind =
  | "complementary"
  | "analogous"
  | "triadic"
  | "split"
  | "tetradic"
  | "monochromatic";

export function harmony(base: HSL, kind: HarmonyKind, count = 5): string[] {
  const mk = (h: number, s = base.s, l = base.l) => hslToHex({ h, s, l });
  let list: string[];
  switch (kind) {
    case "complementary":
      list = [mk(base.h), mk(base.h + 180), mk(base.h, base.s, clamp(base.l + 18)), mk(base.h + 180, base.s, clamp(base.l - 15)), mk(base.h, clamp(base.s - 25), clamp(base.l + 30))];
      break;
    case "analogous":
      list = [mk(base.h - 60), mk(base.h - 30), mk(base.h), mk(base.h + 30), mk(base.h + 60)];
      break;
    case "triadic":
      list = [mk(base.h), mk(base.h + 120), mk(base.h + 240), mk(base.h, clamp(base.s - 20), clamp(base.l + 22)), mk(base.h + 120, base.s, clamp(base.l - 18))];
      break;
    case "split":
      list = [mk(base.h), mk(base.h + 150), mk(base.h + 210), mk(base.h, base.s, clamp(base.l + 20)), mk(base.h + 150, clamp(base.s - 15), clamp(base.l - 12))];
      break;
    case "tetradic":
      list = [mk(base.h), mk(base.h + 90), mk(base.h + 180), mk(base.h + 270), mk(base.h, clamp(base.s - 20), clamp(base.l + 20))];
      break;
    default:
      list = [
        mk(base.h, base.s, clamp(base.l - 28)),
        mk(base.h, base.s, clamp(base.l - 14)),
        mk(base.h, base.s, base.l),
        mk(base.h, clamp(base.s - 8), clamp(base.l + 15)),
        mk(base.h, clamp(base.s - 16), clamp(base.l + 30)),
      ];
  }
  return list.slice(0, count);
}

export const shades = (base: HSL, n = 6) =>
  Array.from({ length: n }, (_, i) => hslToHex({ ...base, l: clamp(base.l - ((i + 1) * base.l) / (n + 1)) }));

export const tints = (base: HSL, n = 6) =>
  Array.from({ length: n }, (_, i) => hslToHex({ ...base, l: clamp(base.l + ((i + 1) * (100 - base.l)) / (n + 1)) }));

export const tones = (base: HSL, n = 6) =>
  Array.from({ length: n }, (_, i) => hslToHex({ ...base, s: clamp(base.s - ((i + 1) * base.s) / (n + 1)), l: clamp(base.l + i * 2) }));

export type ProjectKind = "branding" | "uiux" | "web" | "social" | "marketing" | "poster" | "presentation";

const PROJECT_RULES: Record<ProjectKind, { kind: HarmonyKind; s: [number, number]; l: [number, number] }> = {
  branding: { kind: "complementary", s: [55, 85], l: [38, 62] },
  uiux: { kind: "analogous", s: [30, 65], l: [30, 70] },
  web: { kind: "split", s: [40, 75], l: [35, 68] },
  social: { kind: "triadic", s: [65, 92], l: [45, 68] },
  marketing: { kind: "tetradic", s: [60, 90], l: [42, 65] },
  poster: { kind: "complementary", s: [70, 95], l: [35, 60] },
  presentation: { kind: "monochromatic", s: [25, 55], l: [30, 75] },
};

/** Deterministic-per-call harmonious palette for a project type. */
export function generatePalette(kind: ProjectKind, count: number, seedHue?: number): string[] {
  const rule = PROJECT_RULES[kind];
  const h = seedHue ?? Math.floor(Math.random() * 360);
  const s = rule.s[0] + Math.random() * (rule.s[1] - rule.s[0]);
  const l = rule.l[0] + Math.random() * (rule.l[1] - rule.l[0]);
  const base: HSL = { h, s: Math.round(s), l: Math.round(l) };
  const colors = harmony(base, rule.kind, Math.max(count, 5)).slice(0, count);
  return colors;
}

/* ---------------- Curated palette sets (Palettes section) ---------------- */

const norm = (h: number) => ((h % 360) + 360) % 360;
const mkHex = (h: number, s: number, l: number) =>
  hslToHex({ h: norm(h), s: clamp(s), l: clamp(l) });

/** Analogous ramp: neighbouring hues, rising lightness. */
const analogousSet = (h: number): string[] =>
  [0, 14, 28, 42, 56].map((d, i) => mkHex(h + d, 70 - i * 5, 30 + i * 12));

/** Complementary: base tints + the opposite hue as accent. */
const complementarySet = (h: number): string[] => [
  mkHex(h, 72, 30),
  mkHex(h, 64, 46),
  mkHex(h, 48, 68),
  mkHex(h + 180, 70, 52),
  mkHex(h + 180, 52, 72),
];

/** Triadic: three evenly spaced hues plus two soft supports. */
const triadicSet = (h: number): string[] => [
  mkHex(h, 68, 42),
  mkHex(h, 38, 80),
  mkHex(h + 120, 62, 50),
  mkHex(h + 240, 62, 48),
  mkHex(h + 120, 32, 84),
];

/** Neutral scale + one saturated accent. */
const neutralAccentSet = (h: number): string[] => [
  mkHex(h, 12, 14),
  mkHex(h, 10, 30),
  mkHex(h, 7, 55),
  mkHex(h, 5, 86),
  mkHex(h + 28, 84, 54),
];

/** 4 harmonious, non-random-looking palettes of 5 colors each. */
export function generatePaletteSets(seedHue?: number): string[][] {
  const base = seedHue ?? Math.floor(Math.random() * 360);
  const spread = seedHue === undefined ? 55 + Math.floor(Math.random() * 45) : 72;
  return [
    analogousSet(base),
    complementarySet(base + spread),
    triadicSet(base + spread * 2),
    neutralAccentSet(base + spread * 3),
  ];
}
