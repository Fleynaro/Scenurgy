import type { Vec3 } from "@scenurgy/contracts";
import { block, mapProfile, slab, turned, type Point, type Profile } from "../shared/profiles";

/** All design coordinates are fractions of the three model dimensions. A section
 * is convex so the shared writer can cap it without introducing fake diagonals. */
export function side(points: readonly Point[], left: number, right: number): Profile {
  return mapProfile(slab(points, left, right), ([z, y, x]) => [x, y, z]);
}
/** Extrude an XZ plan between two deck elevations. */
export function plan(points: readonly Point[], bottom: number, top: number): Profile {
  return mapProfile(slab(points, bottom, top), ([x, z, y]) => [x, y, z]);
}
/** A constant-section upright, optionally offset from the centre. */
export function post(x: number, z: number, rx: number, rz: number, lo: number, hi: number, n = 16) {
  return turned(
    [
      [lo, rx, rz, x, z],
      [hi, rx, rz, x, z],
    ],
    n,
  );
}
/** A cuboid tilted up the face of a gauge bank. The supplied origin is ON the
 * panel surface. u runs across, v runs up the panel, lift is normal to it.
 * A column-major basis avoids skew when the screen is sloped AND splayed. */
export function inFrame(origin: Vec3, u: Vec3, v: Vec3, out: Vec3) {
  const at = ([a, b, c]: Vec3): Vec3 => [
    origin[0] + a * u[0] + b * v[0] + c * out[0],
    origin[1] + a * u[1] + b * v[1] + c * out[1],
    origin[2] + a * u[2] + b * v[2] + c * out[2],
  ];
  return (p: Profile) => mapProfile(p, at);
}
/** The beam is a closed rectangular prism along an arbitrary spine.
 * In these profiles the feet and struts lie in one elevation, so one basis
 * vector can remain parallel to the transverse axis even when tilted. */
export function strut(a: Vec3, b: Vec3, w: number, d: number): Profile {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    len = Math.hypot(dx, dy, dz),
    r = Math.hypot(dx, dz);
  const along: Vec3 = [dx / len, dy / len, dz / len];
  // If vertical, choose +X as the reference horizontal instead of dividing by zero.
  const cross: Vec3 = r > 1e-9 ? [dz / r, 0, -dx / r] : [1, 0, 0];
  const normal: Vec3 = [
    -cross[2] * along[1],
    cross[2] * along[0] - cross[0] * along[2],
    cross[0] * along[1],
  ];
  return inFrame(a, cross, along, normal)(block(0, len / 2, 0, w, len, d));
}
/** Turn a profile around the Y axis, moving its origin after rotation. */
export function yawed(p: Profile, yaw: number, dx = 0, dz = 0) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  return mapProfile(p, ([x, y, z]) => [dx + c * x + s * z, y, dz + c * z - s * x]);
}
