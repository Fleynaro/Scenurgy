import type { Triangle } from "../cavern-check";
import type { SitePoint } from "../stream";

/** @param v - Position along a monotone unit taper.
 * @returns Zero slope at each fixed end. */
const fade = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v * v * (3 - 2 * v));

/** @param half - Half-width inside the dry ring. @param run - Horizontal
 * ramp length. @param phase - One geology phase across both mouths.
 * @param sign - Local outward axis. @param axis - Lintel datum in metres.
 * @returns A continuous exterior bedding profile plus one bounded sampler.
 * Keep the actual aperture, vault and bottom edge. Cut the rock *between*
 * them instead of adding unmeasured slabs on top of the traffic surface. */
export function outcrop(half: number, run: number, phase: number, sign: 1 | -1, axis: number) {
  // A Nature aperture may recede by 1.35 canonical metres towards
  // daylight. All new samples stay inside that same measured sky bound.
  const scale = Math.min(1.45, run / 16);
  const bed = (x: number, y: number) => {
    const ledge = 0.5 + 0.5 * Math.cos(2.53 * y + 0.48 * x + 0.53 * Math.sin(1.3 * x) + phase);
    const joint = 0.5 + 0.5 * Math.sin(1.63 * x - 0.34 * y + phase * sign);
    return scale * (1 - 0.76 * (x / half) ** 2) * (0.12 + 0.71 * ledge + 0.46 * joint);
  };
  /** @param p - Original in-plane interpolant.
   * @returns Normal-axis relief. Taper before the foot of the face,
   * where a protrusion could intersect the existing sloping approach. */
  const relief = ([x, y, z]: SitePoint): SitePoint => {
    const blend = fade((y + 1.83) / 1.74) * fade((half - Math.abs(x)) / (0.38 * half));
    return [x, y, z + blend * (axis + sign * bed(x, y) - z)];
  };
  return {
    /** @param x - Transverse coordinate. @param y - Rock elevation.
     * @param t - Zero at the high lip, one at the shared crest.
     * @returns Offset applied identically to both sheets meeting on
     * the lip. The shared summit, outer ring and all grades stay fixed. */
    roll(x: number, y: number, t: number) {
      return t >= 0 && y > 0 ? sign * fade(y / 1.2) * fade(1 - t) * bed(x, y) : 0;
    },
    /** @param planes - Oriented facade after closure and profile transport.
     * @returns At most six triangles for each original. A shared interior
     * edge has two opposite directions; its midpoint gets the exact same
     * sample on either side. Never split a boundary shared with a different
     * surface. Each inserted vertex keeps the projected (X,Y) barycentrics.
     * The independent reader checks this property after Float32 encoding. */
    split(planes: readonly Triangle[]) {
      const edges = new Set<string>();
      const key = (a: SitePoint, b: SitePoint) => a.join("/") + ";" + b.join("/");
      for (const [a, b, c] of planes) {
        edges.add(key(a, b));
        edges.add(key(b, c));
        edges.add(key(c, a));
      }
      const result: Triangle[] = [];
      for (const [a, b, c] of planes) {
        const core = relief([
          (a[0] + b[0] + c[0]) / 3,
          (a[1] + b[1] + c[1]) / 3,
          (a[2] + b[2] + c[2]) / 3,
        ]);
        for (const [p, q] of [
          [a, b],
          [b, c],
          [c, a],
        ] as const) {
          if (!edges.has(key(q, p))) {
            result.push([p, q, core]);
            continue;
          }
          const mid = relief([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]);
          result.push([p, mid, core], [mid, q, core]);
        }
      }
      return result;
    },
  };
}
