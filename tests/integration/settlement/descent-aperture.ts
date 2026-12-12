import { expect } from "vitest";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

/** @param g - The assembled local packet, not a contour.
 * @returns Clear span across the first half neck. Intersect the real
 * horizontal section with each triangle, then interpolate the first
 * contact on either side. This does not import the producer's projected
 * column, radius model or throat warp. These fixtures have a sufficiently
 * long approach for the full nominal fall at the door. */
export function throatWidth(g: SiteGeometry): number {
  const height = 1.1 - (4.25 + (4.7 * 4.25) / 4.94) / 2;
  let neg = Infinity,
    pos = Infinity;
  for (const b of g.batches) {
    const p = b.positions;
    for (let i = 0; i < b.indices.length; i += 3) {
      const section: { x: number; z: number }[] = [];
      for (let j = 0; j < 3; j++) {
        const a = 3 * Number(b.indices[i + j]),
          c = 3 * Number(b.indices[i + ((j + 1) % 3)]);
        const h0 = Number(p[a + 1]) - height,
          h1 = Number(p[c + 1]) - height;
        if (h0 > 0 === h1 > 0) continue;
        const t = h0 / (h0 - h1);
        const mix = (k: number) => Number(p[a + k]) * (1 - t) + Number(p[c + k]) * t;
        section.push({ x: mix(0), z: mix(2) + 0.75 });
      }
      const [v, w] = section;
      if (!v || !w || v.z > 0 === w.z > 0) continue;
      const x = v.x + ((w.x - v.x) * v.z) / (v.z - w.z);
      if (x > 0) pos = Math.min(pos, x);
      else neg = Math.min(neg, -x);
    }
  }
  expect(Math.min(neg, pos)).toBeGreaterThan(0.337);
  expect(Number.isFinite(neg + pos)).toBe(true);
  return neg + pos;
}

type Sample = readonly [number, number];
type Window = readonly [Sample, Sample, Sample];

/** @param a - First projected corner. @param b - Second corner.
 * @param c - Third point. @returns Signed area scaled by two. */
const side = (a: Sample, b: Sample, c: Sample) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** @param a - First positive-orientation triangle.
 * @param b - Potential neighbour. @returns Whether any side of a
 * separates its interior from b. Exact shared edges are permitted. */
function outside(a: Window, b: Window) {
  const edge = (v: Sample, w: Sample) =>
    side(v, w, b[0]) <= 0 && side(v, w, b[1]) <= 0 && side(v, w, b[2]) <= 0;
  return edge(a[0], a[1]) || edge(a[1], a[2]) || edge(a[2], a[0]);
}

/** @param g - The actual packed local cook.
 * @returns Least projected altitude, in metres. Independent of the
 * production reader: instead of perimeter winding, test all projected
 * triangle pairs by separating axes after an AABB sweep. An old pilot
 * passed every step and still exposed backwards facets above the door. */
export function apertureSheets(g: SiteGeometry) {
  let altitude = Infinity;
  for (const slot of ["mantle", "approach", "floor", "arch"]) {
    const list: { t: Window; lo: number; hi: number; bottom: number; top: number }[] = [];
    for (const b of g.batches)
      for (const range of b.parts) {
        if (range.part !== slot) continue;
        const p = b.positions;
        const corner = (i: number): Sample => {
          const start = 3 * Number(b.indices[i]);
          return slot === "arch"
            ? [Number(p[start]), Number(p[start + 1])]
            : [Number(p[start + 2]), Number(p[start])];
        };
        const length = (a: Sample, b: Sample) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        for (let i = range.firstFace * 3; i < (range.firstFace + range.faceCount) * 3; i += 3) {
          const a = corner(i),
            v = corner(i + 1),
            c = corner(i + 2);
          const height = side(a, v, c) / Math.max(length(a, v), length(v, c), length(c, a));
          if (!(height > 0)) throw Error("Folded " + slot);
          altitude = Math.min(altitude, height);
          list.push({
            t: [a, v, c],
            lo: Math.min(a[0], v[0], c[0]),
            hi: Math.max(a[0], v[0], c[0]),
            bottom: Math.min(a[1], v[1], c[1]),
            top: Math.max(a[1], v[1], c[1]),
          });
        }
      }
    expect(list.length).toBeGreaterThan(1);
    list.sort((a, b) => a.lo - b.lo);
    const active: typeof list = [];
    for (const t of list) {
      for (let j = active.length - 1; j >= 0; j--) {
        const s = active[j];
        if (!s) throw Error("Unpaired sweep event");
        if (s.hi <= t.lo) {
          active.splice(j, 1);
          continue;
        }
        if (s.bottom >= t.top || s.top <= t.bottom) continue;
        if (!outside(s.t, t.t) && !outside(t.t, s.t)) throw Error("Overlapping " + slot);
      }
      active.push(t);
    }
  }
  return altitude;
}

/** @param g - Original packet. @returns A closed, still labelled
 * mantle folded over the far side of the pad. Move every occurrence
 * of one welded corner so edge closure and the walking strip survive. */
export function foldedMantle(g: SiteGeometry) {
  const b = structuredClone(g);
  const earth = b.batches.find((e) => e.material === "earth");
  const part = earth?.parts.find((e) => e.part === "mantle");
  if (!earth || !part) throw Error("Missing exterior");
  const p = earth.positions;
  const crown = 3 * Number(earth.indices[3 * part.firstFace + 2]);
  const [x, y, z] = [p[crown], p[crown + 1], p[crown + 2]];
  if (!x || !y || !z) throw Error("Missing interior rake");
  for (let i = 0; i < p.length; i += 3)
    if (p[i] === x && p[i + 1] === y && p[i + 2] === z) p[i + 2] = z * 2.5;
  return b;
}
