import type { LocalId } from "@scenurgy/contracts";
import type { Plot } from "./garden";
import type { loopRings } from "./grove-loop";

type Point = readonly [number, number, number];
type Rings = ReturnType<typeof loopRings>;

/** One watertight, outward-wound solid per original semantic course. The
 * same float endpoints are used on both sides of every path. No second
 * overlay, internal cross-walls or camera-dependent station resampling. */
export function loopSlab(
  id: LocalId, plot: Plot, rings: Rings, apron: number, rise: number,
) {
  const path = plot.use === "path";
  const k = plot.x < 0 ? (path ? 1 : 0) : plot.x > 0 ? (path ? 3 : 4) : 2;
  const points: number[] = [], normals: number[] = [], indices: number[] = [];
  function face(a: Point, b: Point, c: Point, d: Point) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
    const x = u[1] * v[2] - u[2] * v[1];
    const y = u[2] * v[0] - u[0] * v[2];
    const z = u[0] * v[1] - u[1] * v[0];
    const n = Math.hypot(x, y, z), i = points.length / 3;
    points.push(...a, ...b, ...c, ...d);
    for (let j = 0; j < 4; j++) normals.push(x / n, y / n, z / n);
    indices.push(i, i + 1, i + 2, i + 2, i + 3, i);
  }
  let prior: readonly [Point, Point, Point, Point] | undefined;
  for (const { edges, z } of rings) {
    const l = edges[k], r = edges[k + 1];
    if (l === undefined || r === undefined || r <= l) throw Error("Invalid loop interval");
    const row = z - apron / 2;
    const a: Point = [l, 0, row], b: Point = [l, rise, row];
    const c: Point = [r, rise, row], d: Point = [r, 0, row];
    if (!prior) face(a, b, c, d);
    else {
      const [p, q, s, t] = prior;
      face(q, b, c, s); // walking or soil surface
      face(p, t, d, a); // base
      face(p, a, b, q);
      face(t, s, c, d);
    }
    prior = [a, b, c, d];
  }
  if (prior) face(prior[3], prior[2], prior[1], prior[0]);
  return {
    positions: new Float32Array(points), normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
    surfaces: [{ part: id, slot: id, firstIndex: 0, indexCount: indices.length }],
  };
}
