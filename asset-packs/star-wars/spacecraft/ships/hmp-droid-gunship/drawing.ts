import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  type Metal, type Piece, type Put as Assign,
  add, mul, sub, cross, mid, tau, radians, across, front, up,
} from "../../shared/sheet-metal";
import type { Role, Finish } from "./identity";
import type { HmpControls as P } from "./parameters";

export type Pen = Metal<P, Finish>;
export type Part = Piece<P, Role, Finish>;
export type Put = Assign<P, Role, Finish>;
export const signs = [-1, 1] as const;
export const side = (sign: number) => sign < 0 ? "port" : "starboard";
export const unit = (v: Vec3) => mul(v, 1 / Math.hypot(...v));

/** +Y up, +Z towards the face. Disc origin; the end of the chin and
 * aft rim are 12.46 metres apart in the neutral kit. Scale once only. */
export function dimensions(p: P) {
  const k = p.length / 1246, x = (k * p.beam) / 100;
  return { k, x, metric: ([a,b,c]: Vec3): Vec3 => [x*a, k*b, k*c] };
}
/** A bounded sampling budget for curved skins. No semantic or contact
 * decisions are conditional on this presentation-only choice. */
export function tier(quality: GalleryGeometryQuality) {
  return {eco: 0, standard: 1, high: 2, ultra: 3}[quality];
}
export const drum = (s: Pen, t: number) => s.n(14 + 6*t, 12, 8);
export const grain = (p: P, index: number) => {
  const n = Math.imul(p.detailSeed ^ Math.imul(index + 1, 0x9e3779b9), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

/** Extrude a convex perimeter as a closed, chamfer-ready part, in an
 * arbitrary local frame. The two cross sections must correspond 1:1.
 * @param w - Surface writer. @param a - Lower loop. @param b - Upper loop. */
export function skin(w: Pen, a: readonly Vec3[], b: readonly Vec3[]) {
  const average = (v: readonly Vec3[]) => mul(v.reduce(add), 1 / v.length);
  const p = average(a), q = average(b), c = mid(p,q), outward = sub(q,p);
  for (const [i, v] of a.entries()) {
    const j = (i + 1) % a.length;
    const next = a[j], over = b[i], last = b[j];
    if (!next || !over || !last) throw Error("Incomplete HMP section");
    w.sheet(sub(mid(v,last),c), v, next, last, over);
    w.sheet(outward, q, over, last);
    w.sheet(mul(outward,-1), p, next, v);
  }
}
/** @param w - Surface writer. @param start - Profile centre.
 * @param end - End centre. @param widths - Paired half widths.
 * @param height - Half thickness. @param normal - Reference upward axis.
 * A flat tapered stay, panel rib or thin cover, never a camera-facing card. */
export function stay(
  w: Pen, start: Vec3, end: Vec3,
  widths: readonly [number, number], height: number, normal: Vec3 = up,
) {
  const u = unit(cross(normal,sub(end,start))), v = mul(unit(cross(sub(end,start),u)),height);
  const loop = (p: Vec3, r: number) => [
    add(add(p,mul(u,r)),v), add(sub(p,mul(u,r)),v),
    sub(sub(p,mul(u,r)),v), sub(add(p,mul(u,r)),v),
  ];
  skin(w,loop(start,widths[0]),loop(end,widths[1]));
}
/** @param w - Surface writer. @param p - Centre. @param scale - Half axes.
 * @param n - Circumferential segments. Closed ellipsoid with analytic normals
 * at both poles and a single, shared meridian, including at Far. */
export function orb(w: Pen, p: Vec3, scale: Vec3, n: number) {
  const [x,y,z] = scale;
  const sample = (a: number, b: number): Vec3 =>
    add(p,[x*Math.cos(b)*Math.sin(a),y*Math.sin(b),z*Math.cos(b)*Math.cos(a)]);
  const normal = (v: Vec3): Vec3 =>
    [(v[0]-p[0])/(x*x),(v[1]-p[1])/(y*y),(v[2]-p[2])/(z*z)];
  const rings = Math.max(4, Math.floor(n/2));
  for (let i=0;i<n;i++) {
    const left = i*tau/n, right = (i+1)*tau/n;
    for (let j=0;j<rings;j++) {
      const low = Math.PI*(j/rings-0.5), high = low+Math.PI/rings;
      const a = sample(left,low), b = sample(right,low), c = sample(right,high), d = sample(left,high);
      const out = normal(mid(a,c));
      if (j===0) w.sheet(out,a,c,d,undefined,normal);
      else if (j===rings-1) w.sheet(out,a,b,c,undefined,normal);
      else w.sheet(out,a,b,c,d,normal);
    }
  }
}
/** The drawing and the retained pose use the same hinge and the very
 * same initial angle. The fold transforms only the outer tip assembly. */
export function wing(sign: number, p: P) {
  const a = radians(p.deflection), u: Vec3 = [sign*Math.sin(a), -Math.cos(a),0],
    v: Vec3 = [sign*Math.cos(a), Math.sin(a),0], pivot: Vec3 = [sign*4.88,0.04,0];
  const at = (down: number,out: number,z: number) =>
    add(pivot,add(mul(u,down),add(mul(v,out),mul(front,z))));
  return { pivot, u, v, at };
}
export const bearing = (sign: number): Vec3 => [sign*0.94,-1.21,5.03];
export const lightAxis = (sign: number): Vec3 => unit(add(front,mul(across,0.65*sign)));
