import type { Vec3 } from "@scenurgy/contracts";
import type { HallSurface } from "./surface";
import { tau } from "./surface";
import type { HallPlan } from "./plan";

/** @param n - Seed combined with absolute feature indices. @returns Addressed
 * non-cryptographic fraction; changes in unrelated panels never shift a streak. */
export function noise(n: number) {
  let k = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}
/** @param w - CPU mesh owner. @param plan - Ring centres shared with the deck
 * builder. @returns Light skins and recessed lens collars. The optical
 * cylinders are independent draws: Babylon can sort them separately when the
 * camera walks around the ring, rather than clamping all layers to one centre.
 * Neither a translucent cylinder nor its glints enter the collision soup. */
export function lightColumns(w: HallSurface, plan: HallPlan) {
  const { c, lod } = w,
    r = c.beamRadius,
    lo = -c.depth,
    hi = c.height;
  const n = lod === 0 ? 32 : lod === 1 ? 20 : 12;
  for (const [i, { x, z }] of plan.axes.entries()) {
    const id = "axis." + String(i);
    for (const end of ["foot", "crown"] as const) {
      const top = end === "crown",
        sy = top ? -1 : 1,
        y = top ? hi : lo;
      w.section = top ? "hall.roof" : "hall.sump";
      const band = (
        name: string,
        paint: "rib" | "silver" | "core",
        a: number,
        b: number,
        radius: number,
      ) => {
        w.tube(
          id + "." + end + "." + name,
          paint,
          x,
          z,
          y + (top ? -b : a),
          y + (top ? -a : b),
          r * radius,
          n,
        );
      };
      band("socket", "rib", 0, 0.48, 1.55);
      if (lod < 2) band("flange", "silver", 0.36, 0.47, 1.6);
      if (c.beams) band("lens", "core", 0.48, 0.52, 1.07);
      if (lod === 0)
        for (let j = 0; j < 8; j++) {
          const angle = (tau * j) / 8;
          w.box(
            id + "." + end + ".clamp." + String(j),
            "aluminum",
            [x + 1.52 * r * Math.cos(angle), y + sy * 0.28, z + 1.52 * r * Math.sin(angle)],
            [0.31 * r, 0.45, 0.17 * r],
            angle,
          );
        }
    }
    if (!c.beams) continue;
    w.section = "hall." + id;
    w.tube(id + ".shaft", "core", x, z, lo + 0.5, hi - 0.5, r, n, false);
    if (lod === 2) continue;
    w.tube(id + ".halo", "veil", x, z, lo + 0.45, hi - 0.45, 1.16 * r, n, false);
    for (let j = 0; j < c.filaments; j += lod === 0 ? 1 : 3) {
      const key = c.seed + 7919 * i + 113 * j,
        a = tau * noise(key),
        s = Math.sin(a),
        co = Math.cos(a);
      const radius = r * (1.01 + 0.14 * noise(key + 1));
      // Alternate long hairlines with short brighter fragments; keep every
      // point inside the declared 1.17r envelope and clear of the ring.
      const p = (y: number, t: number): Vec3 => [
        x + co * radius - t * s,
        y,
        z + s * radius + t * co,
      ];
      const y = lo + 0.6 + (hi - lo - 1.4) * noise(key + 2),
        h = Math.min(hi - 0.55, y + (0.05 + 0.67 * noise(key + 3)) * (hi - lo));
      const d = r * (0.006 + 0.012 * noise(key + 4));
      const streak = id + ".streak." + String(j);
      w.face(streak, "glint", p(y, -d), p(h, -d), p(h, d), p(y, d));
      // Tiny tilted flecks travel in the same tangential chart as the vertical
      // filaments. Their jitter is tied to the shaft, not to mesh draw order.
      if (lod === 0)
        for (let k = 0; k < 5; k++) {
          const g = key + 1703 * k,
            start = lo + 0.67 + (hi - lo - 1.4) * noise(g + 5),
            offset = r * 0.11 * (noise(g + 6) - 0.5),
            width = r * (0.02 + 0.07 * noise(g + 7));
          w.face(
            streak,
            "veil",
            p(start, offset - width),
            p(start + d * 2, offset - width),
            p(start + d * 4, offset + width),
            p(start + d * 2, offset + width),
          );
        }
    }
  }
}
