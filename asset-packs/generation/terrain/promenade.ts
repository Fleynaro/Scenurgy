import type {
  Area,
  Bounds,
  Context,
  Instance,
  PageInput,
  XZ,
} from "../contracts";
import { distance, PITCH, type Knot, type LandSurface } from "./fields";
import { expand, pointBounds } from "../core/spatial";

/** The signed coordinate is interpolated over the *actual* terrain faces. A
 * local-space ring of independent blocks would gap on bends or page edges. */
type Station = Readonly<{ x: number; z: number; y: number; sea: number }>;
/** @param input - Convex source. @param level - Constant-distance bank.
 * @param keepUpper - Inside is the dry-facing half-plane.
 * @returns Clipped, winding-preserving triangle or convex fan. Always
 * interpolate from the low end to meet reversed neighbour edges exactly. */
function clip(
  input: readonly Station[],
  level: number,
  keepUpper: boolean,
): Station[] {
  const ring: Station[] = [];
  let prev = input.at(-1);
  if (!prev) return ring;
  for (const next of input) {
    if (prev.sea < level !== next.sea < level) {
      const [a, b] = prev.sea < next.sea ? [prev, next] : [next, prev];
      const t = (level - a.sea) / (b.sea - a.sea);
      ring.push({
        x: a.x + t * (b.x - a.x),
        z: a.z + t * (b.z - a.z),
        y: a.y + t * (b.y - a.y),
        sea: level,
      });
    }
    if (next.sea >= level === keepUpper) ring.push(next);
    prev = next;
  }
  return ring;
}

/** @param p - World location. @param context - Effective local override.
 * @param towns - Explicit urban/settlement rings in this page's halo.
 * @returns True for a developed coast. An inferred district, climate, or
 * uninhabited tract cannot by itself introduce seaside infrastructure. */
export function developed(p: XZ, context: Context, towns: readonly Area[]) {
  return (
    context.era !== "medieval" &&
    context.density !== 0 &&
    towns.some((f) => distance(p, f) < 48)
  );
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
): Instance | undefined {
  const { min, max } = input.bounds,
    positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const visit = (a: Knot, b: Knot, c: Knot) => {
    const lo = Math.min(a.sea, b.sea, c.sea),
      hi = Math.max(a.sea, b.sea, c.sea);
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
      const ring = clip(clip([a, b, c], low, true), high, false),
        base = positions.length / 3;
      for (const p of ring) {
        positions.push(p.x - min.x, p.y + 0.025, p.z - min.z);
        colors.push(r, g, blue, 1);
      }
      for (let k = 2; k < ring.length; k++) {
        const p = ring[0],
          q = ring[k - 1],
          v = ring[k];
        if (!p || !q || !v) continue;
        if (
          Math.abs((p.x - q.x) * (v.z - q.z) - (p.z - q.z) * (v.x - q.x)) > 1e-6
        )
          indices.push(base, base + k - 1, base + k);
      }
    }
  };
  for (let z = min.z; z < max.z; z += PITCH) {
    input.signal?.throwIfAborted();
    for (let x = min.x; x < max.x; x += PITCH) {
      const a = field.knot(x, z);
      if (a.sea < 12 || a.sea > 27) continue;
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
