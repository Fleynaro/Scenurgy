import type { Vec3 } from "@scenurgy/contracts";
import {
  type Metal,
  type Piece,
  type Put as Assign,
  add,
  mul,
  sub,
  mid,
  across,
  up,
  front,
  tau,
} from "../../shared/sheet-metal";
import type { Finish, Role } from "./identity";
import type { Cr90Controls as P } from "./parameters";

/** +Z bow, +X starboard, +Y dorsal, zero midway down a 126.68 m drawing.
 * Stations are fitted to silhouette landmarks, not canon dimensions. */
export const signs = [-1, 1] as const,
  stern = -63.34,
  axle = -18.65,
  head = 56.35;
export type Stock = Metal<P, Finish>;
export type Owner = Piece<P, Role, Finish>;
export type Put = Assign<P, Role, Finish>;
/** @param p - Complete recipe. @returns Scales for survey, vertices, joints and contact. */
export function dimensions(p: P) {
  const k = p.length / 12668,
    x = (k * p.beam) / 100;
  return { k, x, metric: ([a, b, c]: Vec3): Vec3 => [x * a, k * b, k * c] };
}
/** @param p - Admitted controls. @returns Landmarks shared with the contact survey. */
export function frame(p: P) {
  return {
    bridge: (13.1 * p.bridge) / 100,
    shoulder: (13.65 * p.sides) / 100,
    dock: (14.65 * p.collar) / 100,
    r: (7.82 * p.spine) / 100,
    neck: (3.92 * p.neck) / 100,
    dishY: 12.45 + (2.2 * p.mast) / 100,
  };
}
export type Frame = ReturnType<typeof frame>;
/** @param sign - Transverse sign. @returns Stable prefix in both hemispheres. */
export const side = (sign: number) => (sign < 0 ? "port" : "starboard");
/** @param p - Repair pattern. @param index - Persistent panel address, never array order.
 * @returns [0,1), identical when another LOD skips a neighbouring panel. */
export function grain(p: P, index: number) {
  let n = Math.imul(index + 1, 0x9e3779b1) ^ p.detailSeed;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** @param s - Current stable owner. @param rows - Cross-sections in increasing
 * Z; each row is [z,left X,right X,bottom Y,top Y]. Wedges close on all sides;
 * retaining a narrow end avoids zero-area facets on pointed fins. */
export function wedge(
  s: Stock,
  rows: readonly (readonly [number, number, number, number, number])[],
) {
  let last: readonly [Vec3, Vec3, Vec3, Vec3] | undefined;
  for (const row of rows) {
    // Ventral drums and port sponsons mirror one or both axes. Sort
    // each station before labelling its faces so the side normals keep
    // pointing outwards after reflection, including in the cut meshes.
    const [z, a0, a1, b0, b1] = row,
      l = Math.min(a0, a1),
      r = Math.max(a0, a1),
      b = Math.min(b0, b1),
      t = Math.max(b0, b1);
    const next = [
      [l, b, z],
      [r, b, z],
      [r, t, z],
      [l, t, z],
    ] as const;
    if (!last || row === rows.at(-1)) s.sheet(mul(front, last ? 1 : -1), ...next);
    if (last) {
      const [A, B, C, D] = last,
        [a, h, c, d] = next;
      s.sheet(up, D, C, c, d);
      s.sheet(mul(up, -1), A, B, h, a);
      s.sheet(mul(across, -1), A, D, d, a);
      s.sheet(across, B, C, c, h);
    }
    last = next;
  }
}
/** @param s - Current owner. @param corners - Ordered corners of a planar quad.
 * @param depth - Extrusion from foot to face, possibly oblique on sloping decks.
 * Closes both sides and all four returns. The diagonal midpoint fixes the outward
 * side of mirrored or skewed sections, independently of vertex ordering. */
export function plate(s: Stock, corners: readonly [Vec3, Vec3, Vec3, Vec3], depth: Vec3) {
  const [a, b, c, d] = corners,
    centre = mid(a, c);
  s.sheet(mul(depth, -1), a, b, c, d);
  s.sheet(depth, add(a, depth), add(b, depth), add(c, depth), add(d, depth));
  for (const [v, w] of [
    [a, b],
    [b, c],
    [c, d],
    [d, a],
  ] as const)
    s.sheet(sub(mid(v, w), centre), v, w, add(w, depth), add(v, depth));
}
/** @param s - Current owner. @param x - Cylinder centre X. @param y - Centre Y.
 * @param z - Longitudinal limits. @param r - Installed skin radius.
 * @param arc - Start and end radians from +X towards +Y. @param count - Angular subdivision.
 * A rolled paint strip hangs on the same chart as the drum instead of cutting a flat diagonal. */
export function foil(
  s: Stock,
  x: number,
  y: number,
  z: readonly [number, number],
  r: number,
  arc: readonly [number, number],
  count: number,
) {
  const radial = (i: number): Vec3 => {
    const a = arc[0] + ((arc[1] - arc[0]) * i) / count;
    return [Math.cos(a), Math.sin(a), 0];
  };
  for (let i = 0; i < count; i++) {
    const a = radial(i),
      b = radial(i + 1),
      u: Vec3 = [x, y, z[0]],
      v: Vec3 = [x, y, z[1]];
    const A = add(u, mul(a, r)),
      D = add(v, mul(a, r));
    s.sheet(a, A, add(u, mul(b, r)), add(v, mul(b, r)), D, (q) => (q === A || q === D ? a : b));
  }
}
/** @param s - Current stock. @param x - Centre X. @param y - Centre Y.
 * @param z - Centre Z. @param r - Outside radius. @param w - Radial inset.
 * @param length - Axial width. @param n - Sampling. Rings show genuine bore
 * depth and the rear return even when viewed from inside the outlet. */
export function sleeve(
  s: Stock,
  x: number,
  y: number,
  z: number,
  r: number,
  w: number,
  length: number,
  n: number,
) {
  const a: Vec3 = [x, y, z - length / 2],
    b: Vec3 = [x, y, z + length / 2];
  s.ring(a, across, mul(up, -1), r, r - w, n);
  s.ring(b, across, up, r, r - w, n);
  s.tube(a, b, r, r, n, false);
  for (let i = 0; i < n; i++) {
    const u: Vec3 = [Math.cos((i * tau) / n), Math.sin((i * tau) / n), 0],
      v: Vec3 = [Math.cos(((i + 1) * tau) / n), Math.sin(((i + 1) * tau) / n), 0];
    const p = mul(u, r - w),
      q = mul(v, r - w);
    s.sheet(mul(u, -1), add(a, p), add(a, q), add(b, q), add(b, p));
  }
}
