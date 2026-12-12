import type { Point } from "../core/index";
import type { RouteFinish, RouteSkin } from "../core/skin";
import { mix, random } from "./alignment";
import type { Course } from "./alignment";
import type { PedestrianValues } from "./controls";

/** @param colour - Packed sRGB8. @param gain - Linear per-channel factor
 * in display space. @returns Saturated colour; no overflow into the next byte. */
function tint(colour: number, gain: number) {
  const channel = (n: number) => Math.min(255, Math.round(((colour >> n) & 255) * gain));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
/** @param v - Resolved design. @returns Bounded response batches shared
 * by all unit IDs. Finish and stock are separate: e.g. wet glazed ceramic
 * does not become metal just because it reflects as strongly. */
export function pathPalette(v: PedestrianValues): Record<string, RouteFinish> {
  const top: RouteFinish = {
    color: v.surface,
    substance: v.stock,
    roughness: v.roughness,
    metallic: v.metal,
    weathering: v.wear,
  };
  const stain = (color: number, substance: string, roughness: number): RouteFinish => ({
    color,
    substance,
    roughness,
    weathering: v.wear,
  });
  return {
    top,
    shade: { ...top, color: tint(v.surface, 1 - v.scatter * 0.28) },
    pale: { ...top, color: tint(v.surface, 1 + v.scatter * 0.22) },
    accent: { ...top, color: v.accent },
    bedding: stain(v.bed, v.tiled ? "mortar" : "aggregate", 0.92),
    curb: stain(v.rim, "stone", 0.71),
    shoulder: stain(v.earth, "earth", 0.94),
    stone: stain(v.gravel, "stone", 0.85),
    dark: stain(tint(v.gravel, 0.68), "stone", 0.82),
    stripe: {
      color: v.stripe,
      substance: v.glow ? "polymer" : "paint",
      emission: v.glow,
      roughness: 0.4,
      weathering: v.wear * 0.45,
    },
  };
}
/** @param v - Resolved colours. @param i - Geometric row. @param j - Unit.
 * @returns An address-seeded finish; changing damage never reshuffles hues. */
export function topFinish(v: PedestrianValues, i: number, j: number) {
  if ((v.band && i % v.band === 0) || ((i + j) % 2 === 1 && random(v.seed, i, j + 400) < v.check))
    return "accent";
  const rank = random(v.seed, i, j + 600);
  return rank < 0.25 ? "shade" : rank > 0.75 ? "pale" : "top";
}

/** Local chart [left→right fraction, front→back fraction, plumb relief (m)].
 * These are coordinates in the course, not model-space points. */
export type Chart = readonly [number, number, number];
/** @param polygon - Convex chart face in outward winding.
 * @param distance - Affine signed distance; nonnegative is retained.
 * @returns A convex fragment. Interpolate height too: bevels must hit the
 * SAME break line as their supporting triangles when the substrate folds. */
function cut(polygon: readonly Chart[], distance: (p: Chart) => number): Chart[] {
  const result: Chart[] = [];
  let prev = polygon.at(-1);
  for (const p of polygon) {
    if (!prev) break;
    const a = distance(prev),
      b = distance(p);
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
      const f = a / (a - b);
      result.push([mix(prev[0], p[0], f), mix(prev[1], p[1], f), mix(prev[2], p[2], f)]);
    }
    if (b >= 0) result.push(p);
    prev = p;
  }
  return result;
}
/** @param deck - Ordered clear-width samples. @param i - Local node.
 * @returns A required vertex. Missing indices indicate a plan/writer bug. */
export function knot(deck: readonly Point[], i: number): Point {
  const q = deck[i];
  if (!q) throw new Error("Missing walking-surface knot");
  return q;
}
/** Shared support chart, also used for inlaid strips on the raised curbs. */
export interface Panel {
  /** Leading transverse line. */ readonly front: readonly Point[];
  /** Trailing transverse line, same knot count and direction. */ readonly back: readonly Point[];
}
/** @param row - One fitted course. @returns Its exact contact chart. */
export const floor = (row: Course): Panel => ({ front: row.a.deck, back: row.b.deck });

/** @param p - Contact chart. @param i - Current interval on [0,N).
 * @param upper - True for the triangle with two vertices at the trailing line.
 * @param q - Surface coordinate and relief.
 * @returns Piecewise affine projection on physical diagonal A–C. Bilinear
 * interpolation would create a saddle and bury portions of long thin tiles. */
function project(p: Panel, i: number, upper: boolean, q: Chart): Point {
  const a = knot(p.front, i),
    c = knot(p.back, i + 1),
    k = upper ? knot(p.back, i) : knot(p.front, i + 1);
  const u = q[0] * (p.front.length - 1) - i,
    t = q[1];
  const x = upper ? u : t,
    y = upper ? t : u;
  const component = (j: 0 | 1 | 2) => a[j] * (1 - y) + k[j] * (y - x) + c[j] * x;
  return [component(0), component(1) + q[2], component(2)];
}
/** @param p - Contact chart. @param u - Width fraction. @param v - Run fraction.
 * @returns Exact centre of a loose surface feature at zero relief. */
export function anchor(p: Panel, u: number, v: number) {
  const k = u * (p.front.length - 1),
    i = Math.min(p.front.length - 2, Math.floor(k));
  return project(p, i, v >= k - i, [u, v, 0]);
}
/**
 * @param skin - Shared range writer. @param panel - Exact support section.
 * @param id - Occurrence. @param paint - Finish. @param poly - Convex patch.
 * @returns After clipping to the physical contact triangulation. The two
 * contact faces for a transverse interval meet at x=t in local coordinates.
 * A single straight tile may span several such intervals but never floats
 * over a crowned centre line or cuts through the outside of a turning ramp.
 */
export function drape(
  skin: RouteSkin,
  panel: Panel,
  id: string,
  paint: string,
  poly: readonly Chart[],
) {
  const n = panel.front.length - 1;
  let lo = 1,
    hi = 0;
  for (const q of poly) {
    lo = Math.min(lo, q[0]);
    hi = Math.max(hi, q[0]);
  }
  for (let i = Math.max(0, Math.floor(lo * n)); i < Math.min(n, Math.ceil(hi * n)); i++) {
    const strip = cut(
      cut(poly, (q) => q[0] * n - i),
      (q) => i + 1 - q[0] * n,
    );
    if (strip.length < 3) continue;
    for (const upper of [true, false]) {
      const side = cut(strip, (q) => (upper ? 1 : -1) * (q[1] - q[0] * n + i));
      const a = side[0];
      if (!a || side.length < 3) continue;
      const A = project(panel, i, upper, a);
      let prev: Point | undefined;
      for (let j = 1; j < side.length; j++) {
        const q = side[j];
        if (!q) continue;
        const next = project(panel, i, upper, q);
        if (prev) skin.tri(id, paint, A, prev, next);
        prev = next;
      }
    }
  }
}

/** @param skin - Output writer. @param panel - A strip.
 * @param id - Physical owner. @param paint - Substrate.
 * @param a - Left side of outer domain. @param b - Right side.
 * @param dx - Symmetric horizontal inset. @param dz - Symmetric longitudinal inset.
 * @returns A mortar or curb border with a real opening in the middle.
 * Splitting the area avoids depth fighting even at grazing angles. */
export function surround(
  skin: RouteSkin,
  panel: Panel,
  id: string,
  paint: string,
  a: number,
  b: number,
  dx: number,
  dz: number,
) {
  const rect = (l: number, r: number, z: number, w: number) => {
    drape(skin, panel, id, paint, [
      [l, z, 0],
      [l, w, 0],
      [r, w, 0],
      [r, z, 0],
    ]);
  };
  if (dx) {
    rect(a, a + dx, 0, 1);
    rect(b - dx, b, 0, 1);
  }
  if (dz) {
    rect(a + dx, b - dx, 0, dz);
    rect(a + dx, b - dx, 1 - dz, 1);
  }
}
