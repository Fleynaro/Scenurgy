import type { Area, Bounds, Instance, PageInput } from "../contracts";
import { developed, gapToWalk, lateral, type Approach } from "./access";
import { outside, PITCH, type Knot, type LandSurface } from "./fields";
import { expand, pointBounds } from "../core/spatial";

/** The signed coordinate is interpolated over the *actual* terrain faces. A
 * local-space ring of independent blocks would gap on bends or page edges. */
export type Station = Readonly<{
  x: number;
  z: number;
  y: number;
  sea: number;
}>;
/** @param input - Convex source. @param level - Constant-distance bank.
 * @param keepUpper - Inside is the dry-facing half-plane.
 * @returns Clipped, winding-preserving triangle or convex fan. Always
 * interpolate from the low end to meet reversed neighbour edges exactly. */
export function clip(
  input: readonly Station[],
  level: number,
  keepUpper: boolean,
  measure?: (p: Station) => number,
): Station[] {
  const ring: Station[] = [];
  let prev = input.at(-1);
  if (!prev) return ring;
  for (const next of input) {
    const v = measure ? measure(prev) : prev.sea,
      w = measure ? measure(next) : next.sea;
    if (v < level !== w < level) {
      const [a, b] = v < w ? [prev, next] : [next, prev];
      const t = (level - Math.min(v, w)) / Math.abs(w - v);
      ring.push({
        x: a.x + t * (b.x - a.x),
        z: a.z + t * (b.z - a.z),
        y: a.y + t * (b.y - a.y),
        sea: measure ? a.sea + t * (b.sea - a.sea) : level,
      });
    }
    if (w >= level === keepUpper) ring.push(next);
    prev = next;
  }
  return ring;
}

/** Seaward footpath, narrow concrete joint and muted cycle course. Their
 * combined width fits within the three-metre back-beach easement. */
const courses = [
  [17.95, 18.11, 0.56, 0.49, 0.41],
  [18.11, 19.62, 0.32, 0.315, 0.29],
  [19.62, 19.73, 0.79, 0.75, 0.65],
  [19.73, 20.9, 0.22, 0.109, 0.071],
  [20.9, 21.06, 0.56, 0.49, 0.41],
] as const;

/** @param input - Native, non-cropped survey. @param field - Physical samples.
 * @param towns - Developed shoreline sources. @param blockers - Prior claims,
 * including bridge approaches and authored objects. @returns One indexed draw
 * per inhabited stretch, never a draped line crossing wet or excavated land. */
export function promenade(
  input: PageInput,
  field: LandSurface,
  towns: readonly Area[],
  blockers: (bounds: Bounds) => readonly string[],
  access: Approach,
): Instance | undefined {
  const { min, max } = input.bounds,
    positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const push = (ring: Station[], r: number, g: number, blue: number) => {
    if (ring.length < 3) return;
    const base = positions.length / 3;
    for (const p of ring) {
      positions.push(p.x - min.x, p.y + 0.025, p.z - min.z);
      colors.push(r, g, blue, 1);
    }
    for (let k = 2; k < ring.length; k++) {
      const p = ring[0],
        q = ring[k - 1],
        v = ring[k];
      if (!p || !q || !v) continue;
      if (Math.abs((p.x - q.x) * (v.z - q.z) - (p.z - q.z) * (v.x - q.x)) > 1e-6)
        indices.push(base, base + k - 1, base + k);
    }
  };
  const visit = (a: Knot, b: Knot, c: Knot) => {
    const lo = Math.min(a.sea, b.sea, c.sea),
      hi = Math.max(a.sea, b.sea, c.sea);
    if (hi > 21.06 && access.runs.length) {
      const cen = { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 };
      for (const run of access.runs) {
        if (hi <= run.a.depth || lo >= run.b.depth || outside(cen, run.bounds) > 5.7) continue;
        const segment = clip(clip([a, b, c], run.a.depth, true), run.b.depth, false);
        // Divide one strip into left edging, core and right edging. Both
        // sides interpolate the *same* edge addresses, even at a turn.
        const left = (p: Station) => {
          const { v, w } = lateral(p, run);
          return v + w;
        };
        const right = (p: Station) => {
          const { v, w } = lateral(p, run);
          return v - w;
        };
        const outer = clip(clip(segment, 0, true, left), 0, false, right);
        const emit = (part: Station[], r: number, g: number, blue: number) => {
          if (!run.kerb) {
            push(part, r, g, blue);
            return;
          }
          const edge = run.kerb;
          const gap = (p: Station) => gapToWalk(p, edge);
          const clipped = clip(part, 0, true, gap);
          // A shallow 5.5 m grade finishes exactly on the 150 mm kerb.
          // Clip before raising, so a skew landing touches both outer
          // corners without a floating ledge or ink across the road.
          push(clip(clipped, 5.5, true, gap), r, g, blue);
          push(
            clip(clipped, 5.5, false, gap).map((p) => ({
              ...p,
              y: p.y + (edge.top - 0.025 - p.y) * (1 - Math.max(0, gap(p)) / 5.5),
            })),
            r,
            g,
            blue,
          );
        };
        emit(clip(outer, 0.17, false, left), 0.29, 0.21, 0.13);
        emit(clip(outer, -0.17, true, right), 0.29, 0.21, 0.13);
        emit(clip(clip(outer, 0.17, true, left), -0.17, false, right), 0.67, 0.54, 0.39);
      }
    }
    if (
      hi < 17.95 ||
      lo > 21.06 ||
      Math.min(a.road, b.road, c.road) < 3 ||
      Math.min(a.fresh, b.fresh, c.fresh) < 29
    )
      return;
    const center = { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 };
    if (
      !developed(center, input.contextAt(center), towns) ||
      Math.min(a.forest, b.forest, c.forest) < 0 ||
      blockers(expand(pointBounds(center), 4)).length
    )
      return;
    for (const [low, high, r, g, blue] of courses) {
      if (hi <= low || lo >= high) continue;
      push(clip(clip([a, b, c], low, true), high, false), r, g, blue);
    }
  };
  for (let z = min.z; z < max.z; z += PITCH) {
    input.signal?.throwIfAborted();
    for (let x = min.x; x < max.x; x += PITCH) {
      const a = field.knot(x, z);
      if (a.sea < 12 || a.sea > (access.runs.length ? 100 : 27)) continue;
      const b = field.knot(x, z + PITCH),
        c = field.knot(x + PITCH, z),
        d = field.knot(x + PITCH, z + PITCH);
      visit(a, b, c);
      visit(c, b, d);
    }
  }
  if (!indices.length) return;
  return {
    id: JSON.stringify(["shore-walk", min.x, min.z]),
    classId: "public-paving",
    providerId: "generation:relief",
    at: { ...min, y: 0 },
    yaw: 0,
    meshes: [
      {
        part: "promenade",
        material: "paving",
        stock: "paving",
        color: [1, 1, 1],
        roughness: 0.86,
        positions: new Float32Array(positions),
        indices: new Uint32Array(indices),
        colors: new Float32Array(colors),
      },
    ],
  };
}
