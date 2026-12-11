import type { SitePlacement } from "../model";
import type { Palette } from "./palette";
import { beam, column, slab, turned } from "./solids";
import { mix, type Stock } from "./stream";

/** Legs are slightly splayed on traditional stock; contemporary stock uses
 * inset frames and plated feet. @param s - Object frame. @param w - Top width.
 * @param d - Top depth. @param h - Height to underside. @param p - Colours.
 * @param period - Fabrication style. @param unit - Proportion scale. */
function legs(
  s: Stock,
  w: number,
  d: number,
  h: number,
  p: Palette,
  period: number,
  unit: number,
): void {
  const mat = period > 0.5 ? "metal" : "wood",
    tint = mat === "metal" ? p.metal : p.wood;
  for (const k of [-1, 1])
    for (const l of [-1, 1]) {
      const x = k * w * 0.39,
        z = l * d * 0.36;
      beam(
        s,
        "leg",
        mat,
        tint,
        [x * (period < 0.5 ? 1.1 : 1), 0, z * 1.08],
        [x, h, z],
        unit * 0.085,
        unit * 0.105,
      );
    }
  for (const k of [-1, 1])
    slab(
      s,
      "apron",
      mat,
      tint,
      [0, h - 0.13 * unit, k * d * 0.35],
      w * 0.86,
      0.14 * unit,
      0.065 * unit,
    );
}
/** Planked seat/tabletop or a continuous molded modern slab. @param s - Object frame.
 * @param part - Construction source. @param w - Width. @param d - Depth.
 * @param y - Base. @param thick - Thickness. @param p - Palette. @param period - Structural style. */
function deck(
  s: Stock,
  part: string,
  w: number,
  d: number,
  y: number,
  thick: number,
  p: Palette,
  period: number,
): void {
  const n = period < 0.42 && s.fine ? Math.max(2, Math.min(8, Math.round(d / 0.18))) : 1;
  for (let i = 0; i < n; i++)
    slab(
      s,
      part,
      period > 0.68 ? "metal" : "wood",
      mix(p.cut, period > 0.68 ? 0xbbc9cd : p.wood, period > 0.68 ? 0.77 : 0.05 * (i % 3)),
      [0, y, ((i + 0.5) / n - 0.5) * d],
      w,
      thick,
      (d / n) * (n === 1 ? 1 : 0.975),
      Math.min(w, d) * 0.055,
    );
}
/** Human-scale furnished stock uses joins and independent support, storage and contact surfaces.
 * @param s - Placed owner. @param item - Resolved design. @param width - Surveyed width.
 * @param depth - Surveyed depth. @param p - Material family. */
export function furniture(
  s: Stock,
  item: SitePlacement,
  width: number,
  depth: number,
  p: Palette,
): void {
  const period = item.style.period;
  const u = Math.min(
    1,
    (width * 0.88) / (item.form === "table" || item.form === "bench" ? 1.4 : 0.61),
    (depth * 0.9) / (item.form === "bed" ? 2.05 : 0.66),
  );
  if (item.form === "shelf") {
    const w = Math.min(width * 0.83, 1.85),
      d = Math.min(depth * 0.85, 0.54 * u),
      h = 1.86 * u,
      thin = 0.065 * u;
    for (const side of [-1, 1])
      slab(
        s,
        "upright",
        period > 0.62 ? "metal" : "wood",
        p.wood,
        [(side * (w - thin)) / 2, 0, 0],
        thin,
        h,
        d,
        thin * 0.24,
      );
    const back = period > 0.62 ? mix(p.metal, 0x536e73, 0.45) : mix(p.cut, p.wood, 0.38);
    slab(
      s,
      "back-panel",
      period > 0.62 ? "metal" : "wood",
      back,
      [0, thin, -d * 0.375],
      w - thin * 2,
      h - thin * 1.8,
      thin * 0.58,
      thin * 0.21,
    );
    for (let i = 0; i <= 4; i++) {
      const y = (0.06 + i * 0.44) * u;
      deck(s, "shelf", w, d, y, thin, p, period);
      slab(
        s,
        "edge-band",
        period > 0.62 ? "metal" : "wood",
        period > 0.62 ? mix(p.metal, p.accent, 0.55) : p.cut,
        [0, y - thin * 0.22, d * 0.474],
        w * 0.97,
        thin * 1.24,
        thin * 0.61,
        thin * 0.13,
      );
    }
    for (const side of [-1, 1])
      beam(
        s,
        "back-brace",
        "metal",
        p.metal,
        [-0.46 * w, (side === 1 ? 0.1 : 1.7) * u, -d * 0.44],
        [0.46 * w, (side === 1 ? 1.7 : 0.1) * u, -d * 0.44],
        0.027 * u,
      );
    return;
  }
  if (item.form === "bed") {
    const w = Math.min(width * 0.83, 1.43 * u),
      d = Math.min(depth * 0.87, 2.12 * u);
    legs(s, w, d, 0.31 * u, p, period, u);
    deck(s, "bedstead", w, d, 0.3 * u, 0.12 * u, p, period);
    slab(
      s,
      "mattress",
      "cloth",
      0xdbcfaa,
      [0, 0.42 * u, 0],
      w * 0.96,
      0.18 * u,
      d * 0.95,
      0.09 * u,
    );
    slab(
      s,
      "quilt",
      "cloth",
      p.cloth,
      [0, 0.58 * u, d * 0.12],
      w * 0.97,
      0.095 * u,
      d * 0.65,
      0.07 * u,
    );
    slab(
      s,
      "pillow",
      "cloth",
      0xf0e6cf,
      [0, 0.6 * u, -d * 0.32],
      w * 0.78,
      0.13 * u,
      d * 0.19,
      0.1 * u,
    );
    slab(
      s,
      "headboard",
      period > 0.67 ? "metal" : "wood",
      p.wood,
      [0, 0.29 * u, -d * 0.47],
      w,
      0.67 * u,
      0.085 * u,
      0.03 * u,
    );
    return;
  }
  const seat = item.form !== "table",
    w = Math.min(width * 0.86, (item.form === "bench" ? 1.9 : seat ? 0.56 : 1.65) * u),
    d = Math.min(depth * 0.85, (seat ? 0.57 : 0.91) * u);
  // The grid constrains plan dimensions, while seated reach remains in metres.
  // Uniformly shrinking the height would put a narrow worktop below a full-size seat.
  const h = seat ? 0.45 : 0.76;
  legs(s, w, d, h - 0.07 * u, p, period, u);
  deck(s, seat ? "seat" : "worktop", w, d, h - 0.07 * u, 0.09 * u, p, period);
  if (seat) {
    const high = (item.form === "bench" ? 0.38 : 0.43) * u;
    for (const sign of [-1, 1])
      beam(
        s,
        "back-post",
        period > 0.53 ? "metal" : "wood",
        p.wood,
        [sign * w * 0.4, h, -d * 0.4],
        [sign * w * 0.4, h + high, -d * 0.49],
        0.06 * u,
      );
    for (let i = 0; i < (period > 0.67 ? 1 : 2); i++)
      slab(
        s,
        "backrest",
        period > 0.67 ? "metal" : "wood",
        period > 0.67 ? p.metal : p.cut,
        [0, h + high * (i === 0 ? 0.34 : 0.78), -d * 0.48],
        w * 0.98,
        high * (period > 0.67 ? 0.65 : 0.23),
        0.076 * u,
        0.025 * u,
      );
    if (item.style.richness > 0.56)
      slab(
        s,
        "upholstery",
        "cloth",
        p.cloth,
        [0, h + 0.015 * u, 0],
        w * 0.95,
        0.064 * u,
        d * 0.91,
        0.065 * u,
      );
  }
}
/** Lantern bracket or sealed street luminaire. @param s - Owner/frame. @param p - Palette.
 * @param unit - Size. @param period - Fabrication style. */
export function lamp(s: Stock, p: Palette, unit: number, period: number): void {
  const u = unit,
    metal = period > 0.55 ? p.metal : 0x585c50;
  turned(
    s,
    "base",
    "stone",
    p.stone,
    [0, 0, 0],
    [
      { y: 0, x: 0.28 * u, z: 0.28 * u },
      { y: 0.16 * u, x: 0.25 * u, z: 0.25 * u },
      { y: 0.39 * u, x: 0.15 * u, z: 0.15 * u },
    ],
    8,
  );
  column(s, "shaft", "metal", metal, [0, 0.34 * u, 0], 2.32 * u, 0.083 * u, 0.055 * u);
  const x = period > 0.38 ? 0.48 * u : 0;
  if (x > 0) beam(s, "arm", "metal", metal, [0, 2.55 * u, 0], [x, 2.87 * u, 0], 0.08 * u);
  const y = x > 0 ? 2.54 * u : 2.65 * u;
  column(s, "lantern-foot", "metal", metal, [x, y, 0], 0.1 * u, 0.18 * u, 0.25 * u, 6);
  column(
    s,
    "lens",
    "light",
    period > 0.67 ? 0xadf0df : 0xffdf99,
    [x, y + 0.1 * u, 0],
    0.39 * u,
    0.18 * u,
    0.235 * u,
    6,
  );
  column(s, "lantern-cap", "metal", metal, [x, y + 0.49 * u, 0], 0.16 * u, 0.3 * u, 0.105 * u, 6);
  if (period < 0.38 && s.fine)
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      beam(
        s,
        "cage",
        "metal",
        metal,
        [Math.cos(a) * 0.18 * u, y + 0.1 * u, Math.sin(a) * 0.18 * u],
        [Math.cos(a) * 0.235 * u, y + 0.49 * u, Math.sin(a) * 0.235 * u],
        0.035 * u,
      );
    }
}
