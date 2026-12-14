import { appendEntry, halfEntry, NotchedStation } from "./access";
import type { DeckPlan } from "../layout";
import { type DeckStock, track } from "../stock";

/** Capsule contour: one semicircle around the pillar and the other around
 * its terminal. Both tangents are exterior, never a doubled disk overlap. */
export function stationFootprint(p: DeckPlan, side: -1 | 1) {
  return track(side * p.sx, p.sz, 0, p.recess);
}
/** A single recessed, elongated pair of connected mounting pedestals. */
export function appendStation(k: DeckStock, side: -1 | 1) {
  const { c, sx, sz: z, recess: r } = k.p,
    x = side * sx;
  const id = side < 0 ? "station.left" : "station.right";
  const loop = (radius: number) => track(x, z, 0, radius);
  const h = -c.wellDepth,
    b = c.padRadius,
    ledge = h * 0.2 + c.padLift * 0.43;
  k.datum(id, "basin", [x, h, z / 2]);
  k.ring(id, "basin", "frame", loop(r), loop(r - 0.14), 0);
  const access = k.p.layout.consoleAccess;
  const profile = access ? new NotchedStation(k, x, z) : k;
  profile.wall(id + ".lip", "riser", "inset", loop(r - 0.14), 0, h);
  profile.ring(
    id + ".well",
    "plate",
    (i) => (i % 7 === 0 ? "ochre" : i % 3 ? "inset" : "frame"),
    loop(r - 0.14),
    loop(b + 0.18),
    h,
  );
  profile.ring(id + ".skirt", "border", "seam", loop(b + 0.18), loop(b), h);
  profile.wall(id + ".base", "lift", "frame", loop(b), h, ledge);
  profile.ring(id + ".base", "lift", "brushed", loop(b), loop(b - 0.18), ledge);
  profile.wall(id + ".body", "puck", "inset", loop(b - 0.18), ledge, c.padLift);
  k.ring(id + ".body", "puck", "frame", loop(b - 0.18), loop(b - 0.27), c.padLift);
  k.flat(id + ".top", "plate", "inset", loop(b - 0.27), c.padLift, "both");
  k.support(id + ".console", [x, c.padLift, z]);
  k.support(id + ".post", [x, c.padLift, 0], 24000);
  if (access) appendEntry(k, id, x, loop(r - 0.14), loop(b), loop(b - 0.18), ledge);
  if (k.lod === 2) return;
  // Rounded diffusion lenses. Project centres onto the outer polygon
  // facets, not their circumscribed circle, then offset 4 mm towards air.
  const chord = Math.PI / 20,
    half = (ledge - h) * 0.27;
  for (let end = 0; end < 2; end++) {
    const centre = end ? z : 0;
    for (let i = 0; i < c.padSlots; i++) {
      if (k.lod === 1 && i % 2 === 1) continue;
      const a = Math.PI * (end + (i + 0.5) / c.padSlots),
        q = chord * (Math.floor(a / chord) + 0.5);
      const co = Math.cos(q),
        si = Math.sin(q),
        d = (b * Math.cos(chord / 2)) / Math.cos(a - q);
      const px = x + d * Math.cos(a) + co * 0.004,
        pz = centre + d * Math.sin(a) + si * 0.004,
        py = (h + ledge) / 2;
      if (access && end === 1 && Math.abs(px - x) < halfEntry + 0.032) continue;
      const label = id + ".lens." + String(end) + "." + String(i);
      const m = Math.min(0.025, (b / c.padSlots) * 0.63);
      const quad = (w: number, lo: number, hi: number) => {
        k.skin(
          label,
          "light",
          "white",
          [co, 0, si],
          [px - si * w, lo, pz + co * w],
          [px - si * w, hi, pz + co * w],
          [px + si * w, hi, pz - co * w],
          [px + si * w, lo, pz - co * w],
        );
      };
      if (!k.lod) {
        quad(m * 0.62, py - half, py - half * 0.8);
        quad(m * 0.62, py + half * 0.8, py + half);
        quad(m, py - half * 0.8, py + half * 0.8);
      } else quad(m, py - half, py + half);
    }
  }
  // Narrow side inset and visible warm running lights along both rails.
  for (const s of [-1, 1]) {
    const a = x + s * (b - 0.18),
      y = ledge + (c.padLift - ledge) * 0.5,
      d = s > 0 ? ".plus" : ".minus";
    const lo = Math.min(a, a + s * 0.018),
      hi = Math.max(a, a + s * 0.018);
    k.block(id + d, "ribbon", "white", lo, hi, y - 0.018, y + 0.018, z + 0.26, -0.26);
    if (!k.lod)
      for (let i = 0; i < 3; i++) {
        const px = x + s * (b + 0.45),
          cz = z * ((i + 1) / 4);
        k.tile(
          id + d + ".slot." + String(i),
          "insert",
          "seam",
          px - 0.09,
          px + 0.09,
          cz - 0.21,
          cz + 0.21,
          h + 0.003,
        );
      }
  }
}
/** Fit a 4.1 × 3.5 m table/seat envelope in the central low court. The
 * aft and forward radiused ends provide access without chair colliders. */
export const tableFootprint = () => track(0, -1.13, 1.13, 2.36);
export function appendTableCourt(k: DeckStock) {
  const h = -k.p.c.wellDepth,
    loop = (r: number) => track(0, -1.13, 1.13, r);
  k.ring("table.collar", "border", "frame", loop(2.36), loop(2.22), 0);
  k.wall("table.lip", "riser", "inset", loop(2.22), 0, h);
  k.ring(
    "table.edge",
    "border",
    (i) => (i === 10 || i === 31 ? "ochre" : "frame"),
    loop(2.22),
    loop(1.66),
    h,
  );
  k.flat("table.base", "plate", "brushed", loop(1.66), h, "both");
  k.support("table", [0, h, 0]);
  // The visible front and back edge lamps are not the walking-contact
  // datum; they sit just inside the lining, at half the true depth.
  for (let e = 0; e < 2; e++) {
    const count = k.lod === 2 ? 1 : 3;
    for (let j = 0; j < count; j++) {
      const mid = (e === 0 ? 0.5 : 1.5) * Math.PI + (j - (count - 1) / 2) * 0.42;
      const name = "well.strip." + String(e) + "." + String(j);
      const n = k.lod === 2 ? 4 : 6;
      for (let i = 0; i < n; i++) {
        const point = (idx: number, y: number): readonly [number, number, number] => {
          const a = mid + (idx / n - 0.5) * (count === 1 ? 1.07 : 0.352);
          return [2.208 * Math.cos(a), y, (e === 0 ? 1 : -1) * 1.13 + 2.208 * Math.sin(a)];
        };
        k.skin(
          name,
          "ribbon",
          "white",
          [-Math.cos(mid), 0, -Math.sin(mid)],
          point(i, h * 0.68),
          point(i, h * 0.32),
          point(i + 1, h * 0.32),
          point(i + 1, h * 0.68),
        );
      }
    }
  }
}
