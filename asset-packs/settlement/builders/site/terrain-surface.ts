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
 * @returns Sample with finite-difference shading normals and a slope-dependent material tint. */
export function sample(
  x: number,
  z: number,
  plan: SitePlan,
  finish?: SiteGroundProvider["finish"],
  baseX = 0,
  baseZ = 0,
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
    const field = t.water ? -(t.bridge ? 0.985 : f.width) : 1;
    return {
      pos: [metres(x, plan), t.y, metres(z, plan)],
      normal,
      field,
      tint,
      water: mix(0x274854, 0x396256, f.moisture * 0.62 + f.patch * 0.32),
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
/** @param a - First sample. @param b - Second sample. @param u - Linear position.
 * @param field - Smoothed water interpolation coordinate. @returns Readback between two centres. */
function lerp(a: GroundSample, b: GroundSample, u: number, field: number): GroundSample {
  const v = 1 - u,
    n = a.normal,
    m = b.normal;
  return {
    pos: [a.pos[0] * v + b.pos[0] * u, a.pos[1] * v + b.pos[1] * u, a.pos[2] * v + b.pos[2] * u],
    normal: unit(n[0] * v + m[0] * u, n[1] * v + m[1] * u, n[2] * v + m[2] * u),
    field: a.field * (1 - field) + b.field * field,
    tint: mix(a.tint, b.tint, u),
    ...(a.water !== undefined && b.water !== undefined && { water: mix(a.water, b.water, u) }),
  };
}
/** @param p - Interpolated relief. @returns A wet surface at datum or the limited nearshore slope. */
function exposed(p: GroundSample): GroundSample {
  return { ...p, pos: [p.pos[0], p.pos[1] * clamp(p.field * 1.85), p.pos[2]] };
}
/** @param a - Sample. @param b - Opposite-sign neighbour. @returns Identical zero-level join from either face. */
function crossing(a: GroundSample, b: GroundSample): GroundSample {
  const t = a.field / (a.field - b.field);
  const p = lerp(a, b, t, t);
  return { ...p, field: 0, pos: [p.pos[0], 0, p.pos[2]] };
}
/** The true side section goes through the same zero field as the water surface.
 * @param a - Edge start. @param b - Endpoint. @returns Closed exterior profile from a to b. */
export function shoreEdge(
  a: GroundSample,
  b: GroundSample,
  bed?: (point: SitePoint) => SitePoint,
  mixed = false,
): readonly GroundSample[] {
  if (a.field * b.field > 0 && !bed && !mixed) return [a, b];
  const clampBed = (v: GroundSample) => (bed ? { ...v, pos: bed(v.pos) } : v);
  const out: GroundSample[] = [clampBed(a)];
  let previous = a;
  for (const u of mixed || a.field * b.field < 0 ? [1 / 3, 0.5, 2 / 3, 1] : [0.5, 1]) {
    const p = clampBed(exposed(lerp(a, b, u, smooth(u))));
    if (p.field * previous.field < 0) out.push(crossing(previous, p));
    out.push(p);
    previous = p;
  }
  return out;
}
/** Emit true wet and dry polygons separately. @param s - Global frame. @param nodes - CCW planar support triangle. */
function triangle(s: Stock, nodes: readonly GroundSample[]): void {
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
    const colors = dry.map((p) =>
      mix(p.water === undefined ? 0xbeb18b : 0x807456, p.tint, smooth(clamp(p.field * 1.54))),
    );
    s.mesh.face(
      null,
      wet.length ? "bank" : "ground",
      "earth",
      0,
      dry.map((p) => p.pos),
      dry.map((p) => p.normal),
      colors,
    );
  }
  if (wet.length >= 3) {
    const colors = wet.map((p) =>
      mix(
        p.water === undefined ? 0x7db6aa : 0x638079,
        p.water ?? 0x337f84,
        smooth(clamp(-p.field)),
      ),
    );
    s.mesh.face(
      null,
      dry.length ? "shallows" : "water",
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
 * @param c - Lower-right. @param d - Upper-right. @param bed - Optional cut beneath walking surfaces. */
export function terrainQuad(
  s: Stock,
  a: GroundSample,
  b: GroundSample,
  c: GroundSample,
  d: GroundSample,
  bed?: (point: SitePoint) => SitePoint,
): void {
  // A change in width within open water must not subdivide an entire lake.
  const uniform = [b, c, d].every((p) => p.field * a.field > 0);
  if (uniform && !bed) {
    triangle(s, [a, b, c]);
    triangle(s, [a, c, d]);
    return;
  }
  // A road cut can change at the boundary between two station tiles, halfway
  // across this quad. Split there before capping; neighbouring faces share
  // their section coordinates, including mixed shorelines and untouched banks.
  const cuts = uniform ? [0, 0.5, 1] : [0, 1 / 3, 0.5, 2 / 3, 1];
  const at = (u: number, v: number) => {
    const f = smooth(u);
    const q = lerp(lerp(a, d, u, f), lerp(b, c, u, f), v, smooth(v));
    const y =
      u <= v
        ? a.pos[1] * (1 - v) + b.pos[1] * (v - u) + c.pos[1] * u
        : a.pos[1] * (1 - u) + c.pos[1] * v + d.pos[1] * (u - v);
    const sample = exposed({ ...q, pos: [q.pos[0], y, q.pos[2]] });
    return bed ? { ...sample, pos: bed(sample.pos) } : sample;
  };
  const grid = cuts.flatMap((v) => cuts.map((u) => at(u, v)));
  const count = cuts.length;
  for (let i = 0; i < count - 1; i++)
    for (let j = 0; j < count - 1; j++) {
      const k = j * count + i,
        A = grid[k],
        B = grid[k + count],
        C = grid[k + count + 1],
        D = grid[k + 1];
      if (A && B && C && D) {
        triangle(s, [A, B, C]);
        triangle(s, [A, C, D]);
      }
    }
}
