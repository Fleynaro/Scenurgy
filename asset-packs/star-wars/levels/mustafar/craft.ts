import type { Vec3 } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import { writer } from "../death-star/shared/casting";
import {
  Y,
  dir,
  scale,
  shift,
  minus,
  cross,
  type Role,
  type Coat,
} from "../death-star/station/writer";
import type { Settings, Detail } from "./recipe";

export { dir, scale, shift, minus, cross, Y };
export type { Role, Coat, Vec3 };
export type Shop = ReturnType<typeof writer>;
export const sides = [-1, 1] as const;
export type Hand = -1 | 1;
export const rightAngle = Math.PI / 2;

/** @param lod - Mesh budget. @param c - Enamel, alloy and optics.
 * @returns The existing architectural writer without the Death Star decal.
 * The common Star Wars inspection decorator applies metre-space PBR once,
 * after assembly, preserving the shared Eco/Standard/HD/Ultra budget. */
export function shop(lod: Detail, c: Settings) {
  return writer(lod, c, () => ({}));
}

/** Local X points along a fascia; Z is its front. This bearing is measured
 * from +X towards +Z, i.e. the opposite sign from a Y-axis quaternion. */
export class Frame {
  constructor(
    readonly origin: Vec3 = [0, 0, 0],
    readonly yaw = 0,
  ) {}
  at(x: number, y: number, z: number): Vec3 {
    return shift(shift(shift(this.origin, dir(this.yaw), x), Y, y), dir(this.yaw + rightAngle), z);
  }
  moved(x: number, y: number, z: number, yaw = 0) {
    return new Frame(this.at(x, y, z), this.yaw + yaw);
  }
}

/** @param p - Feet centre. @param bearing - Outward Levels angle.
 * @returns A walk opening, never a material slot or viewing aperture. */
export function mouth(via: string, p: Vec3, bearing: number, c?: Settings): Socket {
  return {
    via,
    at: p,
    yaw: bearing,
    profile: "square",
    width: c?.gateWidth ?? 3.2,
    height: c?.gateHeight ?? 3,
  };
}

/** @param outline - Ordered, convex plan corners on the finished top.
 * @param thickness - Vertical extrusion downwards. @param physical - Register
 * the same convex surface in static contact; decorations deliberately opt out. */
export function plate(
  w: Shop,
  id: string,
  role: Role,
  coat: Coat,
  outline: readonly Vec3[],
  thickness: number,
  physical = false,
) {
  const centre: Vec3 = scale(
    outline.reduce<Vec3>((a, b) => shift(a, b), [0, 0, 0]),
    1 / outline.length,
  );
  const down = (p: Vec3) => shift(p, Y, -thickness);
  w.partAt(id, role, centre);
  for (const [i, a] of outline.entries()) {
    const b = outline[(i + 1) % outline.length];
    if (!b) throw RangeError("Incomplete profile");
    w.facet(id, role, coat, Y, centre, a, b, undefined, physical);
    w.facet(id, role, coat, scale(Y, -1), down(centre), down(a), down(b), undefined, physical);
    w.facet(id, role, coat, minus(a, centre), a, b, down(b), down(a), physical);
  }
}

/** Eight-corner blank with a controlled corner relief. The same operation
 * forms the table, hex-control housings and recessed docking platform. */
export function octagon(f: Frame, x: number, z: number, k: number): Vec3[] {
  return [
    [-x + k, -z],
    [x - k, -z],
    [x, -z + k],
    [x, z - k],
    [x - k, z],
    [-x + k, z],
    [-x, z - k],
    [-x, -z + k],
  ].map(([u = 0, v = 0]) => f.at(u, 0, v));
}

/** Make a sloping beam without axis-aligned overhangs. @param u - Half width
 * vector. @param v - Half height vector. @param d - Half depth vector.
 * Contact is deliberately authored only on load-bearing skins. */
export function beam(
  w: Shop,
  id: string,
  role: Role,
  coat: Coat,
  p: Vec3,
  u: Vec3,
  v: Vec3,
  d: Vec3,
  solid = false,
) {
  w.partAt(id, role, p);
  for (const s of sides) {
    w.panel(id, role, coat, shift(p, u, s), v, d, scale(u, s), solid);
    w.panel(id, role, coat, shift(p, v, s), u, d, scale(v, s), solid);
    w.panel(id, role, coat, shift(p, d, s), u, v, scale(d, s), solid);
  }
}

/** @returns Ordered, periodic directions. Use only decoration on a variable
 * tessellation, never the collision surface or the reference point of a rail. */
export function radial(n: number) {
  return Array.from({ length: n }, (_, i) => (2 * Math.PI * i) / n);
}
