import type { Area, Bounds, Line, Surface, VectorMap, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "../core/index";

/** Fixed across all workers and visible levels: support, shorelines and first
 * derivative samples never depend on which side of a page is currently near. */
export const PITCH = 4;
export const APRON = 5;
export const STAGE = 0;
const min = Math.min,
  max = Math.max;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** @returns C1 influence across a width in metres; the flat ends are exact. */
export const fade = (d: number, width: number) =>
  d <= 0 ? 1 : d >= width ? 0 : 1 - smooth(d / width);

/** A sample address is a signed world lattice coordinate, not an array offset.
 * Mix the seed, coordinate pair and channel with 32-bit integer arithmetic;
 * no advancing stream or allocation per noise corner. */
function corner(seed: number, x: number, z: number): number {
  let n = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
}

/** @param scale - Distance between value-noise stations, in metres.
 * @returns Signed smooth interpolation at an absolute metre address. */
export function noise(seed: number, x: number, z: number, scale: number): number {
  const u = x / scale,
    v = z / scale,
    a = Math.floor(u),
    b = Math.floor(v);
  const s = smooth(u - a);
  return mix(
    mix(corner(seed, a, b), corner(seed, a + 1, b), s),
    mix(corner(seed, a, b + 1), corner(seed, a + 1, b + 1), s),
    smooth(v - b),
  );
}

/** @returns Euclidean separation outside the rectangle, zero inside it. */
export function outside(p: XZ, b: Bounds): number {
  const dx = max(0, b.min.x - p.x, p.x - b.max.x);
  const dz = max(0, b.min.z - p.z, p.z - b.max.z);
  return Math.sqrt(dx * dx + dz * dz);
}

/** Closed slab/segment intersection. For a concave ring, testing the four
 * proposed corners alone would miss a notch reaching into the passage. */
export function cuts(a: XZ, b: XZ, box: Bounds, padding = 0): boolean {
  let lo = 0,
    hi = 1;
  for (const axis of ["x", "z"] as const) {
    const d = b[axis] - a[axis],
      left = box.min[axis] - padding - a[axis],
      right = box.max[axis] + padding - a[axis];
    if (d === 0) {
      if (left > 0 || right < 0) return false;
      continue;
    }
    const u = left / d,
      v = right / d;
    lo = Math.max(lo, Math.min(u, v));
    hi = Math.min(hi, Math.max(u, v));
    if (lo > hi) return false;
  }
  return true;
}

/** Unsampled dry/wet distances are useful for protected-column reservations
 * before any terrain mesh exists. A negative polygon distance is interior. */
export function distance(p: XZ, feature: Area | Line): number {
  const points = feature.points;
  let prev = feature.kind === "area" ? points.at(-1) : undefined;
  let closest = Infinity;
  for (const v of points) {
    if (prev) closest = min(closest, segmentDistance(p, prev, v));
    prev = v;
  }
  if (feature.kind === "line")
    return closest - (feature.width ?? (feature.role === "road" ? 7 : 18)) / 2;
  return pointInPolygon(p, points) ? -closest : closest;
}

/** Continuous masks plus signed nearest bank. Keep independent channels:
 * newly wooded mountains must not cease to be mountains. */
interface Survey {
  wet: number;
  road: number;
  city: number;
  urban: number;
  /** Signed distance tapered to the scale of each polygon before union. */
  urbanity: number;
  settlement: number;
  mountain: number;
  forest: number;
  field: number;
}

/** The caller has already queried the finite feature halo. Test each local
 * AABB before touching its source edges. No enumeration by polygon area or
 * road length, even for a stroke joining opposite ends of the supported map. */
export class Landscape {
  private readonly forms;
  readonly seed: number;
  constructor(map: VectorMap) {
    this.seed = map.seed;
    this.forms = map.features
      .filter(
        (f): f is Area | Line => f.kind !== "point" && f.role !== "context" && f.role !== "cave",
      )
      .map((f) => {
        const bounds = boundsOf(f.points);
        // About one and a half blocks in a metropolis. Scale down at small
        // sites so a compact centre is not all fringe. Never use page size.
        const band = min(
          146,
          max(32, 0.23 * min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z)),
        );
        return {
          f,
          bounds,
          band,
          margin: f.kind === "line" ? (f.width ?? (f.role === "road" ? 7 : 18)) / 2 : 0,
        };
      });
  }

  /** @returns Signed metres for use in exact water/road queries and grading. */
  survey(p: XZ): Survey {
    let wet = Infinity,
      road = Infinity,
      city = Infinity,
      urban = Infinity,
      settlement = Infinity,
      urbanity = 0,
      mountain = Infinity,
      forest = Infinity,
      field = Infinity;
    for (const { f, bounds, margin, band } of this.forms) {
      const wetFeature = f.role === "lake" || f.role === "river";
      const lower = outside(p, bounds) - margin;
      // Interior polygons still require a winding test: zero distance to the
      // box is NOT a lower bound on signed distance to an enclosing polygon.
      if (lower > 0 && lower > (wetFeature ? wet : 96)) continue;
      const d = distance(p, f);
      switch (f.role) {
        case "river":
        case "lake":
          wet = min(wet, d);
          break;
        case "mountain":
          mountain = min(mountain, d);
          break;
        case "forest":
          forest = min(forest, d);
          break;
        case "field":
          field = min(field, d);
          break;
        case "district":
        case "city":
          urban = min(urban, d);
          // Influence reaches a short way past the authored boundary.
          // Terrain, voluntary infill and planting all read this same field.
          // Mandatory pins and prescribed roads never pass through it.
          urbanity = max(urbanity, fade(d + 0.82 * band, band));
          city = min(city, d);
          break;
        case "settlement":
          settlement = min(settlement, d);
          city = min(city, d);
          break;
        case "road":
          road = min(road, d);
          break;
      }
    }
    return { wet, road, city, urban, urbanity, settlement, mountain, forest, field };
  }

  /** @returns Metres above datum. Dry columns remain positive unless a wet
   * source owns them. Grade after relief but before incision so a street
   * crossing the water cannot dam it or lift the lake. */
  elevation(p: XZ, s: Survey): number {
    const { x, z } = p,
      seed = this.seed;
    const paved = max(fade(s.road - 8, 26), fade(s.city - 6, 48));
    let height = APRON;
    if (paved < 1) {
      const broad = noise(seed ^ 13, x, z, 250);
      const hills = noise(seed ^ 29, x, z, 66);
      const detail = noise(seed ^ 47, x, z, 18);
      const upland = fade(s.mountain, 84);
      // The two warps bend the ridge axis independently. Raised crests and
      // eroded side valleys cross rather than tracing the polygon boundary.
      const wx = x + 44 * noise(seed ^ 31, x, z, 119);
      const wz = z + 37 * noise(seed ^ 17, x, z, 143);
      const ridge = 1 - Math.abs(noise(seed ^ 37, wx + wz * 0.4, wz, 82));
      const spur = 1 - Math.abs(noise(seed ^ 79, wx, wz - wx * 0.6, 31));
      const base = 12 + 6 * broad + 4 * hills + 1.1 * detail;
      const relief = mix(base, 7 + 2 * broad + hills, fade(s.field, 28));
      height = mix(
        relief + upland * (11 + 49 * ridge ** 3 + 9 * spur ** 2 + 3 * detail),
        APRON,
        paved,
      );
    }
    // 6 m > sqrt(2)*PITCH. Every triangle crossing the shoreline therefore
    // interpolates exactly the same affine sign for bed, bank and wetDistance.
    if (s.wet <= 6) return max(-6, 0.625 * s.wet);
    const bank = mix(APRON, height, 1 - fade(s.wet - 9, 36));
    return s.wet >= 9 ? bank : mix(0.625 * s.wet, bank, 1 - fade(s.wet - 6, 3));
  }
}

export interface Knot extends Survey, XZ {
  readonly y: number;
}

/** Optional physical works alter the same samples used by occupancy queries,
 * renderer and neighbouring normals. Their influence must vanish before water. */
export interface Grading {
  readonly bounds: Bounds;
  grade(p: XZ, original: number): number;
  floor(p: XZ, surface: LandSurface): number | undefined;
}

/** Pure single-job elevation source. Memoized lattice knots never contain
 * transferred buffers or worker-local mutable state visible to another job. */
export class LandSurface implements Surface {
  private readonly knots = new Map<number, Knot>();
  constructor(
    readonly landscape: Landscape,
    readonly works: readonly Grading[] = [],
  ) {}

  readonly urbanityAt = (p: XZ) => this.landscape.survey(p).urbanity;

  /** @param x - Global X on the four-metre lattice. @param z - Lattice Z.
   * @returns Float32-exact elevation reused by queries and native geometry. */
  knot(x: number, z: number): Knot {
    // In the admitted ±1,048,576m frame plus its halo, this stride is
    // injective and exactly representable even well beyond the world edge.
    const key = z * 4194304 + x;
    const old = this.knots.get(key);
    if (old) return old;
    const p = { x, z };
    const s = this.landscape.survey(p);
    let y = this.landscape.elevation(p, s);
    if (s.wet > 6)
      for (const work of this.works) {
        const gap = outside(p, work.bounds);
        if (gap < 24) {
          const altered = work.grade(p, y);
          // A shoulder near (but not inside) an excavation remains graded
          // for traffic. The verified interior of the collar is never blended.
          y = gap === 0 ? altered : mix(altered, y, max(fade(s.road - 8, 12), fade(s.wet - 6, 8)));
        }
      }
    const sample = { ...p, ...s, y: Math.fround(y) };
    this.knots.set(key, sample);
    return sample;
  }

  /** Interpolate on the same NW–SE diagonal as the mesh, never bilinearly.
   * The reflected upper triangle uses the opposite cell corner as its base. */
  private interpolate(p: XZ, channel: "wet" | "y"): number {
    const x = PITCH * Math.floor(p.x / PITCH),
      z = PITCH * Math.floor(p.z / PITCH);
    const u = (p.x - x) / PITCH,
      v = (p.z - z) / PITCH;
    const far = u + v > 1;
    const a = this.knot(far ? x + PITCH : x, far ? z + PITCH : z)[channel];
    if (!Number.isFinite(a)) return Infinity;
    return (
      a +
      (this.knot(x + PITCH, z)[channel] - a) * (far ? 1 - v : u) +
      (this.knot(x, z + PITCH)[channel] - a) * (far ? 1 - u : v)
    );
  }

  readonly groundAt = (p: XZ) => {
    for (const work of this.works) {
      if (outside(p, work.bounds) > 0) continue;
      const level = work.floor(p, this);
      if (level !== undefined) return level;
    }
    return this.interpolate(p, "y");
  };
  readonly waterAt = (p: XZ) => (this.interpolate(p, "y") < STAGE ? STAGE : undefined);
  readonly wetDistance = (p: XZ) => this.interpolate(p, "wet");
}
