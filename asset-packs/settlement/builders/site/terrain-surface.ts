import type { RunnelCut } from "./runnel";
import { contourFan, exposedTint } from "./contour";
import { spillSheet, type SpillReach } from "./cascade";
import type { SitePlan } from "../../site/model";
import type { SiteGroundProvider } from "../../site/relief";
import { habitatFinish } from "@scenurgy/nature-pack/landscape";
import { mix, type SitePoint, type Stock } from "./stream";

/** Ground elevation and signed land/water field share cell centres and boundary interpolation. */
export interface GroundSample {
  readonly pos: SitePoint;
  readonly normal: SitePoint;
  readonly field: number;
  readonly tint: number;
  /** When present, the connected field's deep-water sRGB substrate. */
  readonly water?: number;
  /** Hydraulic elevation and barycentric wet mass. Dry ground contributes
   * no head, even where a high rock dominates the geometric normal. */
  readonly head?: number;
  readonly mass?: number;
  /** Continuous contour tension, absent for both historical surfaces. */
  readonly erosion?: number;
  /** Versioned clipping contract; not a per-frame quality switch. */
  readonly spaced?: true;
}
/** @param i - Fractional cell index. @param plan - Survey. @returns Centred metre coordinate. */
export function metres(i: number, plan: SitePlan): number {
  return (i + 0.5 - plan.size / 2) * plan.cellSize;
}
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (v: number) => v * v * (3 - 2 * v);
const unit = (x: number, y: number, z: number): SitePoint => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};
/** @param x - Fractional column including edge halo. @param z - Fractional row. @param plan - Survey.
 * @param finish - Optional installed watershed shading and shoreline edition.
 * @param baseX - Signed column of local zero. @param baseZ - Signed row of local zero.
 * @param drainage - Installed bank silhouette, distinct from the material schedule.
 * @param contour - Optional dry slope treatment pinned in the same installation.
 * @returns Sample with finite-difference shading normals and a slope-dependent material tint. */
export function sample(
  x: number,
  z: number,
  plan: SitePlan,
  finish?: SiteGroundProvider["finish"],
  baseX = 0,
  baseZ = 0,
  drainage?: SiteGroundProvider["drainage"],
  contour?: number,
): GroundSample {
  const limit = (n: number) => Math.min(plan.size - 1, Math.max(0, Math.round(n))),
    i = limit(x),
    j = limit(z);
  const read = (a: number, b: number) => {
    const t = plan.tiles[limit(b) * plan.size + limit(a)];
    if (!t) throw Error("Missing terrain sample");
    return t;
  };
  const t = read(i, j),
    normal = unit(
      read(i - 1, j).y - read(i + 1, j).y,
      2 * plan.cellSize,
      read(i, j - 1).y - read(i, j + 1).y,
    );
  const slope = clamp((1 - normal[1]) * 4.2),
    high = clamp((t.y / plan.cellSize - 1) / 3);
  if (finish) {
    const f = habitatFinish(plan.seed, i + baseX, j + baseZ, plan.cellSize, t.y);
    // Blend dry straw into moss on wetter soils. A hard forest painting still
    // closes the canopy even when the surrounding regional climate is arid.
    const heath = mix(0x978450, 0x596632, f.moisture * 0.77 + f.patch * 0.36);
    const loam = mix(mix(heath, 0xb6a174, f.grit), 0x31482b, t.vegetation * 0.83);
    const talus = mix(0x555858, 0x95836c, f.patch * 0.78);
    const stone = mix(loam, talus, Math.max(t.rock * 0.9, slope * 0.86));
    const tint = mix(stone, 0xd6dada, f.ice * (1 - 0.54 * slope));
    // Keep the already surveyed deck and its two bearing edges unchanged.
    // Elsewhere only the wet *magnitude* varies, never the station or datum.
    let field = t.water ? -(t.bridge ? 0.985 : f.width) : 1;
    let erosion = 0;
    if (drainage && !t.road) {
      const l = read(i - 1, j),
        r = read(i + 1, j),
        u = read(i, j - 1),
        d = read(i, j + 1);
      if (!l.bridge && !r.bridge && !u.bridge && !d.bridge) {
        // Two perpendicular arms squeeze the outside of a bend while its
        // inner dry corner recedes. A straight reach instead borrows the
        // slowly varying soil field for unequal banks. All dry fields stay
        // above 1/1.85 so a painted dry centre retains its exact elevation.
        const x = Number(l.water) + Number(r.water),
          z = Number(u.water) + Number(d.water);
        if (t.water && x === 1 && z === 1) field *= 0.36;
        if (!t.water && (x || z)) field = x && z ? 0.5487 : 0.6 + 0.92 * f.patch;
        erosion = 0.87;
      }
    }
    return {
      pos: [metres(x, plan), t.y, metres(z, plan)],
      normal,
      field,
      tint: contour ? exposedTint(plan, i, j, contour, normal[1], tint, f.patch) : tint,
      water: mix(0x274854, 0x396256, f.moisture * 0.62 + f.patch * 0.32),
      ...(t.water && t.y > 0 && { head: t.y, mass: 1 }),
      ...(drainage && { erosion }),
      ...(drainage === "headwaters/v2" && { spaced: true as const }),
    };
  }
  const lawn = mix(mix(0x96a66b, 0x688457, 0.18 + 0.65 * t.vegetation), 0xb0a877, 0.29 * high);
  const tint = mix(lawn, 0x919387, Math.max(slope, t.rock * 0.76));
  return {
    pos: [metres(x, plan), t.y, metres(z, plan)],
    normal,
    field: t.water ? -0.985 : 1,
    tint,
  };
}
/** A bedrock step is steeper than any free grade. Spend its head in the
 * centre 13% of the reach so the crest and plunge pool stay distinct.
 * @param a - Start. @param b - End. @returns Whether this edge contains a fall. */
function fall(a: GroundSample, b: GroundSample): boolean {
  return (
    (a.mass ?? Number(a.field < 0)) > 0 &&
    (b.mass ?? Number(b.field < 0)) > 0 &&
    (a.head !== undefined || b.head !== undefined) &&
    Math.abs((a.head ?? 0) - (b.head ?? 0)) >
      0.2 * Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2])
  );
}
/** @param a - First sample. @param b - Second sample. @param u - Linear position.
 * @param field - Smoothed water interpolation coordinate. @param flow - Active hydrograph.
 * @returns Readback between two centres. */
function lerp(
  a: GroundSample,
  b: GroundSample,
  u: number,
  field: number,
  flow = false,
): GroundSample {
  const v = 1 - u,
    n = a.normal,
    m = b.normal;
  // The two tensor passes carry unnormalised wet mass through *dry* nodes.
  // Interpolating elevations alone would pull the river up a mountainside.
  const elevated = flow || a.head !== undefined || b.head !== undefined;
  const w = flow && fall(a, b) ? smooth(clamp((u - 0.435) / 0.13)) : u;
  const wa = (a.mass ?? Number(a.field < 0)) * (1 - w),
    wb = (b.mass ?? Number(b.field < 0)) * w;
  const mass = wa + wb;
  // Zero tangents at every grid line force a staircase. Let the signed
  // contour keep a nonzero tangent except against a surveyed deck socket.
  const erosion = (a.erosion ?? 0) * v + (b.erosion ?? 0) * u;
  const curve = field + erosion * (u - field);
  return {
    ...(erosion && { erosion }),
    ...(a.spaced && b.spaced && { spaced: true as const }),
    ...(elevated && { mass, head: mass ? ((a.head ?? 0) * wa + (b.head ?? 0) * wb) / mass : 0 }),
    pos: [a.pos[0] * v + b.pos[0] * u, a.pos[1] * v + b.pos[1] * u, a.pos[2] * v + b.pos[2] * u],
    normal: unit(n[0] * v + m[0] * u, n[1] * v + m[1] * u, n[2] * v + m[2] * u),
    field: a.field * (1 - curve) + b.field * curve,
    tint: mix(a.tint, b.tint, u),
    ...(a.water !== undefined && b.water !== undefined && { water: mix(a.water, b.water, u) }),
  };
}
/** @param p - Interpolated relief. @returns A wet surface at datum or the limited nearshore slope. */
function exposed(p: GroundSample): GroundSample {
  const h = p.head ?? 0;
  // Opposite traversals of a mathematically exact zero can round either way.
  // Resolve this tie on the dry side before clipping; a zero is otherwise
  // neither a negative neighbour nor a sign-crossing pair.
  const field = p.spaced && Math.abs(p.field) < 1e-12 ? 1e-12 : p.field;
  return {
    ...p,
    field,
    pos: [p.pos[0], h + Math.max(0, p.pos[1] - h) * clamp(field * 1.85), p.pos[2]],
  };
}
/** @param a - Sample. @param b - Opposite-sign neighbour. @returns Identical zero-level join from either face. */
function crossing(a: GroundSample, b: GroundSample): GroundSample {
  const exact = a.field / (a.field - b.field);
  // Clipping arbitrarily close to a corner produces a microscopic triangle
  // that can collapse under Float32 upload or hit the mesh area guard. Split
  // the *shared* edge symmetrically instead of throwing away either triangle.
  // At the minimum 1 m pitch even two half-quad 0.065 lip intervals give
  // (0.5 * 0.065 / 512)^2 > 4e-9 m² projected double area. The shear, if
  // present, applies to one axis only and the other spacing is >= 1/6.
  const t = a.spaced && b.spaced ? Math.min(511 / 512, Math.max(1 / 512, exact)) : exact;
  const p = lerp(a, b, t, t);
  return { ...p, field: 0, pos: [p.pos[0], p.head ?? 0, p.pos[2]] };
}
const dropCuts = [0, 1 / 3, 0.435, 0.5, 0.565, 2 / 3, 1];
/** The true side section goes through the same zero field as the water surface.
 * @param a - Edge start. @param b - Endpoint. @returns Closed exterior profile from a to b. */
export function shoreEdge(
  a: GroundSample,
  b: GroundSample,
  bed?: (point: SitePoint) => SitePoint,
  mixed = false,
): readonly GroundSample[] {
  const steep = fall(a, b);
  if (a.field * b.field > 0 && !bed && !mixed && !steep) return [a, b];
  const clampBed = (v: GroundSample) => (bed ? { ...v, pos: bed(v.pos) } : v);
  const out: GroundSample[] = [clampBed(a)];
  let previous = a;
  for (const u of steep
    ? dropCuts.slice(1)
    : mixed || a.field * b.field < 0
      ? [1 / 3, 0.5, 2 / 3, 1]
      : [0.5, 1]) {
    const p = clampBed(exposed(lerp(a, b, u, smooth(u), steep)));
    if (p.field * previous.field < 0) out.push(crossing(previous, p));
    out.push(p);
    previous = p;
  }
  return out;
}
/** Emit true wet and dry polygons separately. @param s - Global frame. @param nodes - CCW planar support triangle.
 * @param spill - Optional interior transition; only receives clipped water. */
function triangle(s: Stock, nodes: readonly GroundSample[], spill?: SpillReach): void {
  const dry: GroundSample[] = [],
    wet: GroundSample[] = [];
  for (let i = 0; i < 3; i++) {
    const a = nodes[i],
      b = nodes[(i + 1) % 3];
    if (!a || !b) continue;
    (a.field < 0 ? wet : dry).push(a);
    if (a.field * b.field < 0) {
      const bank = crossing(a, b);
      dry.push(bank);
      wet.push(bank);
    }
  }
  if (dry.length >= 3) {
    // Incised cuts expose rock, not a continuation of the horizontal grass
    // normal. Use the same physical facet as the wall for close witnesses.
    const cliff = dry.some((p, i) => {
      const a = dry[(i + 1) % dry.length];
      return (
        p.head !== undefined &&
        a &&
        Math.abs(p.pos[1] - a.pos[1]) > 1.3 * Math.hypot(p.pos[0] - a.pos[0], p.pos[2] - a.pos[2])
      );
    });
    const colors = dry.map((p) =>
      cliff
        ? mix(0x504c44, 0x817869, clamp(p.field))
        : mix(p.water === undefined ? 0xbeb18b : 0x807456, p.tint, smooth(clamp(p.field * 1.54))),
    );
    s.mesh.face(
      null,
      wet.length ? "bank" : "ground",
      "earth",
      0,
      dry.map((p) => p.pos),
      cliff ? undefined : dry.map((p) => p.normal),
      colors,
    );
  }
  if (wet.length >= 3) {
    // Clip ONCE. The shared bank positions above remain authoritative,
    // including for bank support and the opaque boundary of the water.
    if (spill) {
      spillSheet(s, spill, wet);
      return;
    }
    // Aeration belongs to the steep *indexed* face, not a transparent
    // billboard. The material remains observable but is never a floor.
    const cascade = wet.some((p, i) => {
      const a = wet[(i + 1) % wet.length];
      return (
        a && Math.abs(p.pos[1] - a.pos[1]) > Math.hypot(p.pos[0] - a.pos[0], p.pos[2] - a.pos[2])
      );
    });
    const colors = wet.map((p) => {
      const base = mix(
        p.water === undefined ? 0x7db6aa : 0x638079,
        p.water ?? 0x337f84,
        smooth(clamp(-p.field)),
      );
      return cascade ? mix(base, 0xb9d1c6, 0.44 + 0.27 * clamp(-p.field)) : base;
    });
    s.mesh.face(
      null,
      cascade ? "cascade" : dry.length ? "shallows" : "water",
      "water",
      0,
      wet.map((p) => p.pos),
      undefined,
      colors,
    );
  }
}
/** Refine quads intersecting water or bounded transport cuts. A smooth bilinear sign
 * field rounds shores while preserving the classification at each declared station.
 * @param s - Global frame. @param a - Upper-left corner. @param b - Lower-left.
 * @param c - Lower-right. @param d - Upper-right. @param bed - Optional cut beneath walking surfaces.
 * @param spill - Optional paired interior reach, never a road or rim.
 * @param lift - Signed centre correction for one complete dry quad.
 * @param incision - Optional dry-sector profile, never applied to clipped quads. */
export function terrainQuad(
  s: Stock,
  a: GroundSample,
  b: GroundSample,
  c: GroundSample,
  d: GroundSample,
  bed?: (point: SitePoint) => SitePoint,
  spill?: SpillReach,
  lift?: number,
  incision?: RunnelCut,
): void {
  // A change in width within open water must not subdivide an entire lake.
  const uniform = [b, c, d].every((p) => p.field * a.field > 0);
  const flow = [a, b, c, d].some((p) => p.head !== undefined);
  const sx = flow && (fall(a, d) || fall(b, c)),
    sz = flow && (fall(a, b) || fall(d, c));
  if (lift) {
    if (!uniform || a.field < 0 || bed || flow || spill) throw Error("Unsupported dry contour");
    contourFan(s, a, b, c, d, lift, incision);
    return;
  }
  if (uniform && !bed && !sx && !sz) {
    triangle(s, [a, b, c]);
    triangle(s, [a, c, d]);
    return;
  }
  // A road cut can change at the boundary between two station tiles, halfway
  // across this quad. Split there before capping; neighbouring faces share
  // their section coordinates, including mixed shorelines and untouched banks.
  const cuts = uniform ? [0, 0.5, 1] : [0, 1 / 3, 0.5, 2 / 3, 1];
  // Refine only the fall axis. The other two edges must continue to use
  // exactly the ordinary bank cuts shared by their upstream/downstream faces.
  const xCuts = sx ? dropCuts : cuts,
    zCuts = sz ? dropCuts : cuts;
  const at = (u: number, v: number) => {
    const f = smooth(u);
    const q = lerp(lerp(a, d, u, f, flow), lerp(b, c, u, f, flow), v, smooth(v), flow);
    const y =
      u <= v
        ? a.pos[1] * (1 - v) + b.pos[1] * (v - u) + c.pos[1] * u
        : a.pos[1] * (1 - u) + c.pos[1] * v + d.pos[1] * (u - v);
    // Let an eroded rock lip project farther on one bank. This shear is
    // zero on all four shared edges and its axial derivative has magnitude
    // <= 4 * .14, so it cannot turn the crest inside out. No support or
    // deck quad is warped. Water and the cut wall share the same operation.
    const lip = (along: number, cross: number) =>
      4 * along * (1 - along) * cross * (1 - cross) * (1 - 2 * cross) * 1.4;
    const x = sx && !sz && !bed ? q.pos[0] + lip(u, v) * (d.pos[0] - a.pos[0]) : q.pos[0];
    const z = sz && !sx && !bed ? q.pos[2] + lip(v, u) * (b.pos[2] - a.pos[2]) : q.pos[2];
    const sample = exposed({ ...q, pos: [x, y, z] });
    return bed ? { ...sample, pos: bed(sample.pos) } : sample;
  };
  const grid = zCuts.flatMap((v) => xCuts.map((u) => at(u, v)));
  const count = xCuts.length;
  for (let i = 0; i < count - 1; i++)
    for (let j = 0; j < zCuts.length - 1; j++) {
      const k = j * count + i,
        A = grid[k],
        B = grid[k + count],
        C = grid[k + count + 1],
        D = grid[k + 1];
      if (A && B && C && D) {
        triangle(s, [A, B, C], spill);
        triangle(s, [A, C, D], spill);
      }
    }
}
