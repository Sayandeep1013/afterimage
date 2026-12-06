/**
 * Colour maths: HSB ↔ RGB, sRGB → CIELAB (D65), CIEDE2000 distance,
 * plus helpers for readable overlay ink and complementary "afterimage" colours.
 */

export type HSB = { h: number; s: number; b: number }; // h 0–360, s/b 0–100
export type RGB = { r: number; g: number; b: number }; // 0–255
export type Lab = { L: number; a: number; b: number };

export function hsbToRgb({ h, s, b }: HSB): RGB {
  const hh = (((h % 360) + 360) % 360) / 60;
  const ss = s / 100;
  const vv = b / 100;
  const c = vv * ss;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const m = vv - c;
  let r = 0;
  let g = 0;
  let bl = 0;
  if (hh < 1) [r, g, bl] = [c, x, 0];
  else if (hh < 2) [r, g, bl] = [x, c, 0];
  else if (hh < 3) [r, g, bl] = [0, c, x];
  else if (hh < 4) [r, g, bl] = [0, x, c];
  else if (hh < 5) [r, g, bl] = [x, 0, c];
  else [r, g, bl] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (bl + m) * 255 };
}

export function rgbToHsb({ r, g, b }: RGB): HSB {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rr) h = 60 * (((gg - bb) / d) % 6);
    else if (max === gg) h = 60 * ((bb - rr) / d + 2);
    else h = 60 * ((rr - gg) / d + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : (d / max) * 100, b: max * 100 };
}

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

const XN = 0.95047;
const YN = 1.0;
const ZN = 1.08883;
const EPS = Math.pow(6 / 29, 3);

function labF(t: number): number {
  return t > EPS ? Math.cbrt(t) : t / (3 * Math.pow(6 / 29, 2)) + 4 / 29;
}

export function rgbToLab({ r, g, b }: RGB): Lab {
  const R = srgbToLinear(r);
  const G = srgbToLinear(g);
  const B = srgbToLinear(b);
  const X = 0.4124564 * R + 0.3575761 * G + 0.1804375 * B;
  const Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const Z = 0.0193339 * R + 0.119192 * G + 0.9503041 * B;
  const fx = labF(X / XN);
  const fy = labF(Y / YN);
  const fz = labF(Z / ZN);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

export function hsbToLab(c: HSB): Lab {
  return rgbToLab(hsbToRgb(c));
}

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const POW25_7 = Math.pow(25, 7);

/** CIEDE2000 colour difference (Sharma, Wu & Dalal 2005), kL = kC = kH = 1. */
export function ciede2000(x: Lab, y: Lab): number {
  const C1 = Math.hypot(x.a, x.b);
  const C2 = Math.hypot(y.a, y.b);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + POW25_7)));
  const a1p = (1 + G) * x.a;
  const a2p = (1 + G) * y.a;
  const C1p = Math.hypot(a1p, x.b);
  const C2p = Math.hypot(a2p, y.b);
  const hue = (bb: number, ap: number) => {
    if (bb === 0 && ap === 0) return 0;
    const h = Math.atan2(bb, ap) * DEG;
    return h < 0 ? h + 360 : h;
  };
  const h1p = hue(x.b, a1p);
  const h2p = hue(y.b, a2p);

  const dLp = y.L - x.L;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * RAD);

  const Lbarp = (x.L + y.L) / 2;
  const Cbarp = (C1p + C2p) / 2;
  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
    else hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos((hbarp - 30) * RAD) +
    0.24 * Math.cos(2 * hbarp * RAD) +
    0.32 * Math.cos((3 * hbarp + 6) * RAD) -
    0.2 * Math.cos((4 * hbarp - 63) * RAD);
  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + POW25_7));
  const lm = Math.pow(Lbarp - 50, 2);
  const SL = 1 + (0.015 * lm) / Math.sqrt(20 + lm);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(2 * dTheta * RAD) * RC;

  const l = dLp / SL;
  const c = dCp / SC;
  const h = dHp / SH;
  return Math.sqrt(l * l + c * c + h * h + RT * c * h);
}

/** Smallest angle between two hues, 0–180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

export function toCss(c: HSB): string {
  const { r, g, b } = hsbToRgb(c);
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
}

export function toHex(c: HSB): string {
  const { r, g, b } = hsbToRgb(c);
  return (
    "#" +
    [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase()
  );
}

/** WCAG relative luminance of an sRGB colour, 0–1. */
export function relativeLuminance(c: RGB): number {
  return 0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b);
}

/** Pick black or white ink for text laid over a colour field. */
export function inkOn(c: HSB): "dark" | "light" {
  const L = relativeLuminance(hsbToRgb(c));
  // Contrast against black (L+0.05)/0.05 vs white 1.05/(L+0.05): crossover near L≈0.179
  return L > 0.2 ? "dark" : "light";
}

/**
 * The complementary afterimage of a colour: what the eye "sees" after staring
 * at it. Opposite hue, softened saturation, dim, so it reads as a ghost.
 */
export function afterimageOf(c: HSB): HSB {
  return { h: (c.h + 180) % 360, s: Math.min(70, 35 + c.s * 0.4), b: 38 + c.b * 0.22 };
}
