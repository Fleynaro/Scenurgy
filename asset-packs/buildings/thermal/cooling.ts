import { Flue, type Outlet } from "../industrial/chimneys/stock";
import type { Thermal } from "./parameters";

/** @param u - Tower station. @param p - Shape and material controls.
 * @param h - Installed elevation. @returns One optional pale vapour source.
 * Exterior silhouette uses two hyperbolic arcs with a common tangent at
 * the neck. Both sides use y as the parameter: the profile does not fold
 * over even with a very high neck or a squat, wide tower. These are
 * architectural forms, not specifications for operating industrial plant. */
export function cooling(u: Flue, p: Thermal, h: number): Outlet[] {
  const { d, id, x, z } = u;
  const r = p.diameter / 2;
  const sill = Math.min(4.5, h * 0.12),
    deck = 0.42,
    head = h - 0.7;
  const neck = r * p.waist,
    mouth = neck + (r - neck) * (0.08 + 0.64 * p.flare);
  // Samples include the throat exactly, at every distance LOD. The square
  // root solves radius² = throat² + (end² - throat²) × distance².
  const height = (t: number) => sill + (head - sill) * t;
  const radius = (t: number) => {
    const low = t < p.neck,
      end = low ? r : mouth;
    const f = (t - p.neck) / (low ? p.neck : 1 - p.neck);
    return Math.sqrt(neck * neck + (end * end - neck * neck) * f * f);
  };
  d.group(id, "CoolingTower", [x, 0, z], "building");
  const parent = { parent: id };
  u.shell(".pad", "Foundation", "floor", 0, deck, r + 0.8, r + 0.8, true);
  // Open, crossed leg ring at street scale. In the distance a narrow
  // inset drum retains the gap in value without one draw per support.
  if (d.level === 2) u.shell(".inlet", "TowerLeg", "dark", deck, sill - deck, r * 0.89, r);
  else {
    const n = d.level ? 12 : 24;
    for (let i = 0; i < n; i++) {
      const a = (i * u.sides) / n,
        axis = u.at(a, deck, r + 0.16);
      for (const side of [-1, 1])
        d.beam(
          id + ".leg" + String(i) + (side < 0 ? ".l" : ".r"),
          "TowerLeg",
          "floor",
          axis,
          u.at(a + (side * 0.5 * u.sides) / n, sill, r - 0.09),
          0.35,
          0.35,
          parent,
        );
    }
  }
  const waistRows = d.level === 2 ? 3 : d.level === 1 ? 5 : 8,
    flareRows = d.level === 2 ? 2 : d.level === 1 ? 3 : 4;
  const at = (j: number) =>
    j <= waistRows
      ? (p.neck * j) / waistRows
      : p.neck + ((1 - p.neck) * (j - waistRows)) / flareRows;
  // The inside is intentionally visible through both ends. Match the
  // outer stations to form a continuous lining without a top disk.
  const thickness = Math.min(0.38, 0.05 * r);
  for (let i = 0; i < waistRows + flareRows; i++) {
    const a = at(i),
      b = at(i + 1),
      rise = height(b) - height(a);
    u.shell(".shell", "TowerShell", "floor", height(a), rise, radius(a), radius(b));
    u.shell(
      ".liner",
      "TowerShell",
      "stone",
      height(a),
      rise,
      radius(a) - thickness,
      radius(b) - thickness,
      false,
      true,
    );
  }
  u.ring(".shell", "floor", sill, r - thickness, r, true);
  const inner = mouth - thickness;
  u.shell(".rim", "TowerRim", "plaster", head, h - head, mouth + 0.17, mouth + 0.17);
  u.shell(".return", "TowerRim", "stone", head, h - head, inner, inner, false, true);
  u.ring(".rim", "plaster", h, inner, mouth + 0.17);
  u.ring(".rim", "plaster", head, mouth, mouth + 0.17, true);
  return u.outlets(h, inner, p.steam, p.shade * 0.19, p.drift);
}
