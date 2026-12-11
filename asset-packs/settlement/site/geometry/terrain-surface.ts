import type { SitePlan } from "../model";
import { mix, type SitePoint, type Stock } from "./stream";

/** Ground elevation and signed land/water field share cell centres and boundary interpolation. */
export interface GroundSample {
  readonly pos: SitePoint;
  readonly normal: SitePoint;
  readonly field: number;
  readonly tint: number;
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
 * @returns Sample with finite-difference shading normals and a slope-dependent material tint. */
export function sample(x: number, z: number, plan: SitePlan): GroundSample {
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
export function shoreEdge(a: GroundSample, b: GroundSample): readonly GroundSample[] {
  if (a.field * b.field > 0) return [a, b];
  const out: GroundSample[] = [a];
  let previous = a;
  for (let i = 1; i <= 3; i++) {
    const u = i / 3,
      p = exposed(lerp(a, b, u, smooth(u)));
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
    const colors = dry.map((p) => mix(0xbeb18b, p.tint, smooth(clamp(p.field * 1.54))));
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
    const colors = wet.map((p) => mix(0x7db6aa, 0x337f84, smooth(clamp(-p.field))));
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
/** Refine only cells intersecting water. A smooth bilinear sign field rounds corners and
 * preserves prescribed centre classifications, including a one-station-wide channel.
 * @param s - Global frame. @param a - Upper-left corner. @param b - Lower-left.
 * @param c - Lower-right. @param d - Upper-right. */
export function terrainQuad(
  s: Stock,
  a: GroundSample,
  b: GroundSample,
  c: GroundSample,
  d: GroundSample,
): void {
  if ([b, c, d].every((p) => p.field === a.field)) {
    triangle(s, [a, b, c]);
    triangle(s, [a, c, d]);
    return;
  }
  const at = (i: number, j: number) => {
    const u = i / 3,
      v = j / 3,
      f = smooth(u);
    const q = lerp(lerp(a, d, u, f), lerp(b, c, u, f), v, smooth(v));
    const y =
      u <= v
        ? a.pos[1] * (1 - v) + b.pos[1] * (v - u) + c.pos[1] * u
        : a.pos[1] * (1 - u) + c.pos[1] * v + d.pos[1] * (u - v);
    return exposed({ ...q, pos: [q.pos[0], y, q.pos[2]] });
  };
  const grid = Array.from({ length: 16 }, (_, i) => at(i % 4, Math.floor(i / 4)));
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const k = j * 4 + i,
        A = grid[k],
        B = grid[k + 4],
        C = grid[k + 5],
        D = grid[k + 1];
      if (A && B && C && D) {
        triangle(s, [A, B, C]);
        triangle(s, [A, C, D]);
      }
    }
}
