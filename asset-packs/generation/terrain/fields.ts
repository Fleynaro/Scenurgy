import { Littoral, type Bank } from "./littoral";
import type { WaterOptics } from "./coastal-water";
import { riverfrontFor, terraceHeight } from "./riverfront";
import { reliefBorder, reliefPatches, shoulderVetoes } from "./relief-context";
import { featureWidth } from "../core/spatial";
import { fringeReach } from "../core/fringe";
import type { Area, Bounds, Line, Surface, VectorMap, XZ } from "../contracts";
import { boundsOf, segmentDistance } from "../core/index";
import { signedPolygonDistance } from "../core/geometry";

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

/** @param density - Authoring fraction. @returns Low-rise terrain permission. */
const urbanDensity = (density: number) => fade(density - 0.47, 0.11);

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
export function noise(
  seed: number,
  x: number,
  z: number,
  scale: number,
): number {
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

/** @param p - World position in metres.
 * @param feature - The authored area or centreline, never an approximate mesh.
 * @returns Signed support or shoreline distance. Areas use their winding
 * classification; a line keeps the declared half-width on either side. */
export function distance(p: XZ, feature: Area | Line): number {
  if (feature.kind === "area") return signedPolygonDistance(p, feature.points);
  let prev: XZ | undefined;
  let closest = Infinity;
  for (const v of feature.points) {
    if (prev) closest = min(closest, segmentDistance(p, prev, v));
    prev = v;
  }
  return closest - featureWidth(feature) / 2;
}

/** Continuous masks plus signed nearest bank. Keep independent channels:
 * newly wooded mountains must not cease to be mountains. */
interface Survey {
  wet: number;
  /** Signed saltwater distance after subtracting explicitly surveyed islands. */
  sea: number;
  /** Independent fresh channels, including ones crossing dry islands. */
  fresh: number;
  /** A wet sample owned by an admitted coastal basin/connected source,
   * for display only. Never used by water-depth or contact decisions. */
  coastalFresh?: true;
  /** Only a literal lake/river owns the nearest freshwater margin; never coastal fill. */
  literalMargin?: true;
  /** Optional authored-bank signal; absent on ordinary terrain. */
  riverfront?: number;
  road: number;
  city: number;
  urban: number;
  /** Signed distance tapered to the scale of each polygon before union. */
  urbanity: number;
  /** Gentle relief strength for explicitly opted-in low-rise planning. */
  relief: number;
  /** Preserve existing structure/socket datum at major explicit routes. */
  major: number;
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
  /** Broad phase for beach planning; never infer beaches at a river or pond. */
  readonly marine: boolean;
  /** Optional, local cache over the original signed contours, not a mesh. */
  readonly shoreline: Littoral | undefined;
  readonly hasSeasonalSnow: boolean;
  readonly seed: number;
  private readonly relief: number;
  private readonly localRelief: ReturnType<typeof reliefPatches>;
  private readonly fillVeto: ReturnType<typeof shoulderVetoes>;
  private readonly density: number;
  /** Reject unrequested regional finishes before any per-station context lookup. */
  private readonly canHaveRussianBank: boolean;
  private readonly embankment: ReturnType<typeof riverfrontFor>;
  constructor(map: VectorMap, private readonly optics?: WaterOptics) {
    this.seed = map.seed;
    this.relief = map.context?.urbanRelief ?? 0;
    this.localRelief = reliefPatches(map, urbanDensity);
    this.fillVeto = map.features.some((f) => f.role === "mountain")
      ? shoulderVetoes(map, this.localRelief) : [];
    this.density = map.context?.density ?? 0.5;
    this.embankment = riverfrontFor(map);
    this.canHaveRussianBank = map.mode === "exterior" && (
      map.context?.region === "russia" || map.features.some(f => f.context?.region === "russia")
    );
    this.marine = map.features.some((f) => f.role === "sea");
    this.shoreline = this.marine
      ? new Littoral((p) => this.survey(p))
      : undefined;
    this.hasSeasonalSnow =
      (map.context?.snow ?? 0) > 0 ||
      map.features.some((f) => (f.context?.snow ?? 0) > 0);
    this.forms = map.features
      .filter(
        (f): f is Area | Line =>
          f.kind !== "point" &&
          f.role !== "context" &&
          f.role !== "cave" &&
          (this.marine || f.role !== "land"),
      )
      .map((f) => {
        const bounds = boundsOf(f.points);
        // About one and a half blocks in a metropolis. Scale down at small
        // sites so a compact centre is not all fringe. Never use page size.
        const band = min(
          146,
          max(
            32,
            0.23 *
              min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z),
          ),
        );
        return {
          f,
          bounds,
          band,
          reach: fringeReach(f, bounds, map.context),
          margin: f.kind === "line" ? featureWidth(f) / 2 : 0,
        };
      });
  }

  /** @returns Signed metres for use in exact water/road queries and grading. */
  survey(p: XZ): Survey {
    const embankment = this.embankment;
    let coastalFresh = false;
    let river = Infinity,
      lake = Infinity,
      fresh = Infinity,
      authoredFresh = Infinity,
      sea = Infinity,
      island = Infinity,
      road = Infinity,
      city = Infinity,
      urban = Infinity,
      settlement = Infinity,
      urbanity = 0,
      relief = 0,
      major = Infinity,
      mountain = Infinity,
      forest = Infinity,
      field = Infinity;
    for (const { f, bounds, margin, band, reach } of this.forms) {
      const wetFeature = f.role === "lake" || f.role === "river";
      const lower = outside(p, bounds) - margin;
      // Interior polygons still require a winding test: zero distance to the
      // box is NOT a lower bound on signed distance to an enclosing polygon.
      if (
        lower > 0 &&
        lower >
          (wetFeature
            ? (embankment ? max(fresh, 36) : fresh)
            : f.role === "sea" ? sea : max(96, reach + 54))
      )
        continue;
      const d = distance(p, f);
      if (wetFeature && d <= 0 && !coastalFresh && this.optics?.(f)) coastalFresh = true;
      if (this.canHaveRussianBank && wetFeature && !f.id.startsWith("~auto:")) authoredFresh = min(authoredFresh, d);
      if (
        (f.role === "city" || f.role === "settlement") &&
        !f.id.startsWith("~auto:")
      ) {
        const requested = f.context?.urbanRelief ?? this.relief;
        const density = f.context?.density ?? this.density;
        // Never send a highly dense city to a low-rise foundation solver.
        // Blend the outer margin rather than jumping at the authored outline.
        const eligible = urbanDensity(density) * fade(d, 96);
        relief = max(relief, requested * eligible);
      }
      // A land ring is a coastline, not a zoning request. It must not
      // raise urbanity, flatten hills, erase forests or imply frontages.
      // Preserve direct city/settlement-on-sea drawing as a shorthand.
      // Inferred towns, districts, bridges and fringes are never fill.
      if (
        this.marine &&
        (f.role === "land" || f.role === "city" || f.role === "settlement") &&
        !f.id.startsWith("~auto:")
      )
        island = min(island, d);
      switch (f.role) {
        case "sea":
          sea = min(sea, d);
          break;
        case "river":
          fresh = min(fresh, d);
          if (embankment && !f.id.startsWith("~auto:")) river = min(river, d);
          break;
        case "lake":
          fresh = min(fresh, d);
          if (embankment) lake = min(lake, d);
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
          city = min(city, d - reach);
          break;
        case "settlement":
          settlement = min(settlement, d);
          city = min(city, d);
          break;
        case "tram":
        case "road":
          road = min(road, d);
          if (f.role === "tram" || featureWidth(f) >= 17) major = min(major, d);
          break;
      }
    }
    // Local requests replace only the additive hill signal, not the signed
    // apron, hydrology, or the existing corridor veto below. Evaluate area
    // masks from broad to narrow after the authored host union. Exact zero
    // is a replacement, not a no-op or another positive contribution.
    if (this.localRelief) {
      for (const patch of this.localRelief) {
        if (outside(p, patch.bounds) > 0) continue;
        const d = distance(p, patch.area);
        if (d < 0) relief = mix(relief, patch.strength, fade(d + reliefBorder, reliefBorder));
      }
    }
    // Negative = water. Subtract the *union* of authored islands once,
    // then incise real rivers and lakes. Never depend on feature order.
    sea = max(sea, -island);
    const work = river === fresh ? embankment?.(p, { river, lake, sea, road }) : undefined;
    return {
      wet: min(fresh, sea),
      ...(fresh > -6 && fresh < 18 && sea > 65 && fresh === authoredFresh &&
        { literalMargin: true as const }),
      fresh,
      ...(coastalFresh && { coastalFresh: true as const }),
      ...(work && { riverfront: work }),
      sea,
      road,
      city,
      urban,
      urbanity,
      relief,
      major,
      settlement,
      mountain,
      forest,
      field,
    };
  }

  riverfrontAt(p: XZ): number {
    return this.embankment ? (this.survey(p).riverfront ?? 0) : 0;
  }

  /** @param s - Survey at the same address as the ground sample.
   * @returns Authorized low-rise hill influence, excluding banks and all
   * major corridor envelopes. No effect on ordinary legacy worlds. */
  urbanRelief(s: Survey): number {
    return s.relief * (1 - fade(s.major - 16, 52)) * (1 - fade(s.wet - 84, 70));
  }

  /** @param p - Absolute planar metres shared by terrain and road vertices.
   * @param s - Hydrology and eligibility sampled at p.
   * @returns Signed additive lift, independent of ungraded natural land. */
  urbanLift(p: XZ, s: Survey): number {
    const roll = this.urbanRelief(s);
    if (roll === 0) return 0;
    // Two low bands create variation across lots without steepening a
    // straight road at terrain-sample frequency or tracing polygon edges.
    return (
      roll *
      (2.2 * noise(this.seed ^ 101, p.x, p.z, 280) +
        0.45 * noise(this.seed ^ 173, p.x, p.z, 115))
    );
  }

  private massif(x:number,z:number,s:Survey,detail:number):number {
    const seed=this.seed;
    const upland = fade(s.mountain, 84);
    let massif = 0;
    if (upland > 0) {
      // A large mountain ring can hold a spine with several shoulders.
      // A small isolated hill should NOT climb to the same height just
      // because the fine noise reaches its local maximum. Keep the long
      // carrier well above the 64 m outer sample pitch; high-frequency
      // detail shapes the flanks rather than placing the actual summits.
      const wx = x + 44 * noise(seed ^ 31, x, z, 119);
      const wz = z + 37 * noise(seed ^ 17, x, z, 143);
      const ridge = 1 - Math.abs(noise(seed ^ 37, wx + wz * 0.4, wz, 82));
      const spur = 1 - Math.abs(noise(seed ^ 79, wx, wz - wx * 0.6, 31));
      const interior = 1 - fade(-s.mountain, 374);
      // An oblique drainage divide and a longer modulation break up the
      // apparent rim of identical conical hilltops. Absolute coordinates
      // keep the same crest under every resident owner and apron.
      const spine =
        1 -
        Math.abs(
          noise(seed ^ 1013, wx * 0.72 - wz * 0.42, wz + wx * 0.38, 378),
        );
      const chain = 0.5 + 0.5 * noise(seed ^ 519, x, z, 527);
      const uplift = (0.18 + 0.82 * chain) * spine ** 2;
      const shoulder = 6 + 21 * ridge ** 3 + 6 * spur ** 2 + 2.4 * detail;
      massif =
        upland * (shoulder + interior * (16 + (166 + 26 * ridge) * uplift));
    }
    return massif;
  }

  /** @param p - Absolute integer-lattice terrain station.
   * @returns True if an adjacent native triangle could enter a literal
   * zero-relief consent mask. The underlying 88 m base-grade transition
   * remains unchanged; this veto is only for the optional restored fill.
   * An authorized positive patch must contain the complete triangle support
   * to reopen the station. */
  private declinesInlandFill(p: XZ): boolean {
    // The farthest point of a triangle incident to this 4 m terrain knot
    // is its opposite diagonal corner. Masking only inside knots leaves
    // interpolation from a nearby lifted corner inside the protected area.
    const support = Math.SQRT2 * PITCH;
    for (const zero of this.fillVeto) {
      if (outside(p, zero.bounds) > support || distance(p, zero.area) > support) continue;
      const reopened = zero.reopening.some((grant) =>
        outside(p, grant.bounds) === 0 && distance(p, grant.area) < -support,
      );
      if (!reopened) return true;
    }
    return false;
  }

  /** Recover only the part of a genuine massif which broad urban
   * flattening suppressed. This is a positive hint, not a planning datum;
   * the signed occupancy filter later chooses eligible open soil. */
  inlandHint(p:XZ):number {
    const s=this.survey(p);
    if(this.marine || s.mountain>=-12 || s.road<=35 || s.wet<48 || this.urbanRelief(s)<=0)return 0;
    if(this.declinesInlandFill(p))return 0;
    const fraction=Math.max(0,fade(s.city-6,48)-fade(s.road-8,26));
    if(!fraction)return 0;
    return .16*fraction*this.massif(p.x,p.z,s,noise(this.seed^47,p.x,p.z,18));
  }


  /** @param p - World address. @param s - Survey at the same address.
   * @returns Local nearshore profile, only within the exposed band. */
  shore(p: XZ, s: Survey) {
    return s.sea >= -8 && s.sea < 36 && s.sea - s.wet <= 11
      ? this.shoreline?.at(p)
      : undefined;
  }
  /** @returns Metres above datum. Dry columns remain positive unless a wet
   * source owns them. Grade after relief but before incision so a street
   * crossing the water cannot dam it or lift the lake. */
  elevation(p: XZ, s: Survey, bankProfile = this.shore(p, s)): number {
    const { x, z } = p,
      seed = this.seed;
    const paved = max(fade(s.road - 8, 26), fade(s.city - 6, 48));
    let height = APRON;
    if (paved < 1) {
      const broad = noise(seed ^ 13, x, z, 250);
      const hills = noise(seed ^ 29, x, z, 66);
      const detail = noise(seed ^ 47, x, z, 18);
      const massif = this.massif(x,z,s,detail);
      const base = 12 + 6 * broad + 4 * hills + 1.1 * detail;
      const relief = mix(base, 7 + 2 * broad + hills, fade(s.field, 28));
      height = mix(relief + massif, APRON, paved);
    }
    height += this.urbanLift(p, s);
    // 6 m > sqrt(2)*PITCH. Every triangle crossing the shoreline therefore
    // interpolates exactly the same affine sign for bed, bank and wetDistance.
    const bank = mix(APRON, height, 1 - fade(s.wet - 9, 36));
    const inland =
      s.wet <= 6
        ? max(-6, 0.625 * s.wet)
        : s.wet >= 9
          ? bank
          : mix(0.625 * s.wet, bank, 1 - fade(s.wet - 6, 3));
    // The inner beach is gently sloped; ease into a level dry terrace for
    // amenities and up to the building datum before the 32 m road setback.
    // Blend marine influence at an estuary so the freshwater profile does
    // not cliff or overtake the zero contour. Preserve the same first six
    // metres on either side of an ordinary marine shoreline.
    if (s.sea < 52) {
      const marine = fade(max(0, s.sea - s.wet), 14);
      // The intertidal grade stays anchored at the exact zero so authored
      // islands neither grow nor shrink. Warp only the foredune: leave the
      // amenity bench, shore crossings and building grade untouched.
      const crest =
        s.wet > 20 && s.wet < 28
          ? noise(this.seed ^ 911, p.x, p.z, 12) *
            0.58 *
            Math.sin((Math.PI * (s.wet - 20)) / 8) ** 2
          : 0;
      const surf =
        s.wet <= 6
          ? max(-8, s.wet * 0.125)
          : s.wet < 10
            ? 1 - (10 - s.wet) ** 2 / 64
            : mix(1, APRON, 1 - fade(s.wet - 20, 8)) + crest;
      // Leave a perfectly affine +/- 6 m contact zone. A remote cape
      // rises before the former beach shelf, but never changes the sea
      // datum, developed frontage or a surveyed road approach.
      const lift =
        bankProfile && bankProfile.rock > 0 && s.wet > 6 && s.wet < 28
          ? bankProfile.rock *
            (1 - fade(Math.min(s.urban, s.settlement) - 53, 22)) *
            (1 - fade(s.road - 12, 13)) *
            (1 - fade(s.wet - 6, 9)) *
            fade(s.wet - 18, 10) *
            (4.25 +
              1.7 * noise(this.seed ^ 779, p.x, p.z, 16) +
              3.25 *
                Math.abs(
                  noise(this.seed ^ 1801, p.x + p.z * 0.45, 1.3 * p.z, 8),
                ))
          : 0;
      return mix(inland, surf + lift, marine * fade(s.sea - 28, 24));
    }
    return s.riverfront ? terraceHeight(inland, s.fresh, s.riverfront) : inland;
  }
}

export interface Knot extends Survey, XZ {
  readonly bankProfile?: Bank;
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
    private readonly inlandLift?: (x:number,z:number)=>number,
    readonly inlandApronDetail?: (p:XZ)=>boolean,
  ) {}

  /** @param p - World metres. @returns Signed to the marine field only;
   * freshwater outlets remain independent obstacles. */
  readonly seaDistance = (p: XZ) => this.landscape.survey(p).sea;
  readonly urbanityAt = (p: XZ) => this.landscape.survey(p).urbanity;
  /** Same surveyed station used by optional fixtures and the native bank. */
  readonly riverfrontAt = (p: XZ) => this.landscape.riverfrontAt(p);
  readonly urbanReliefAt = (p: XZ) =>
    this.landscape.urbanRelief(this.landscape.survey(p));
  readonly urbanLiftAt = (p: XZ) =>
    this.landscape.urbanLift(p, this.landscape.survey(p));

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
    const bankProfile = this.landscape.shore(p, s);
    let y = this.landscape.elevation(p, s, bankProfile);
    if (s.wet > 6)
      for (const work of this.works) {
        const gap = outside(p, work.bounds);
        if (gap < 24) {
          const altered = work.grade(p, y);
          // A shoulder near (but not inside) an excavation remains graded
          // for traffic. The verified interior of the collar is never blended.
          y =
            gap === 0
              ? altered
              : mix(altered, y, max(fade(s.road - 8, 12), fade(s.wet - 6, 8)));
        }
      }
    const rise = this.inlandLift?.(x,z);
    if(rise)y+=rise;
    const sample: Knot = {
      ...p,
      ...s,
      y: Math.fround(y),
      ...(bankProfile && { bankProfile }),
    };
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
  readonly waterAt = (p: XZ) =>
    this.interpolate(p, "y") < STAGE ? STAGE : undefined;
  readonly wetDistance = (p: XZ) => {
    const d = this.interpolate(p, "wet");
    // Where a saltwater and freshwater triangle meet, different slopes
    // can move the piecewise-linear zero slightly. The physical sheet is
    // authoritative for half-open membership at that junction.
    if (!this.landscape.marine || Math.abs(d) > 6) return d;
    const y = this.interpolate(p, "y");
    return y === 0 ? 0 : Math.sign(y) * (Math.abs(d) || Math.abs(y));
  };
}
