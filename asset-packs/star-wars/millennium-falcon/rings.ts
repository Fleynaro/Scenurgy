import type { Vec3 } from "@scenurgy/contracts";
import type { Paint, Skin } from "./skin";
import { polar } from "./profile";

/** One course of the saucer, including vertical fascia and sloping transitions.
 * @param m - Owning assembly. @param paint - Plate finish. @param a - Start angle.
 * @param b - End angle. @param r - First radius. @param y - First elevation.
 * @param q - Second radius. @param h - Second elevation. @param face - Dorsal or ventral sign, or zero for radial walls.
 */
export function course(
  m: Skin,
  paint: Paint,
  a: number,
  b: number,
  r: number,
  y: number,
  q: number,
  h: number,
  face: number,
) {
  const normal: Vec3 = face ? [0, face, 0] : [Math.sin((a + b) / 2), 0, Math.cos((a + b) / 2)];
  m.face(paint, normal, polar(a, r, y), polar(b, r, y), polar(b, q, h), polar(a, q, h));
}

/** Turn a stepped radial section in a local deck plane. Ascending walls face
 * outward, descending ones look into a recessed well. A zero radius caps it.
 * @param m - Owner. @param x - Lateral centre. @param z - Fore station.
 * @param sign - Dorsal or ventral. @param n - Angular samples. @param radius - Start radius.
 * @param y - Absolute starting elevation before reflection. @param profile - Next finish, radius and height at each step.
 * @param pitch - Increase in elevation per unit of forward travel.
 */
export function lathe(
  m: Skin,
  x: number,
  z: number,
  sign: number,
  n: number,
  radius: number,
  y: number,
  profile: ReadonlyArray<readonly [Paint, number, number]>,
  pitch = 0,
) {
  const point = (a: number, r: number, h: number): Vec3 => {
    const dz = Math.cos(a) * r;
    return [x + Math.sin(a) * r, sign * (h + pitch * dz), z + dz];
  };
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n,
      b = ((i + 1) * 2 * Math.PI) / n;
    let r = radius,
      h = y;
    for (const [paint, t, k] of profile) {
      const vertical = t === r ? 0 : sign;
      const normal: Vec3 = vertical
        ? [0, vertical, 0]
        : [Math.sin(a) * (k - h), 0, Math.cos(a) * (k - h)];
      m.face(
        paint,
        normal,
        point(a, r, h),
        point(b, r, h),
        point(b, t, k),
        t === 0 ? undefined : point(a, t, k),
      );
      r = t;
      h = k;
    }
  }
}
