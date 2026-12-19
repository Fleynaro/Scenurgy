import { along, panel, type Side } from "../human/body/frame";
import type { Draft, Level, Mesh, Skin, V } from "../human/mesh";

/** @param p - Initial point. @param axis - Direction or displacement.
 * @param k - Signed distance for a unit axis, otherwise a fraction.
 * @returns Translated point in the original coordinate system. */
export const offset = (p: V, axis: V, k: number): V => [
  p[0] + k * axis[0],
  p[1] + k * axis[1],
  p[2] + k * axis[2],
];

/** @param a - First vector. @param b - Second, linearly independent vector.
 * @returns A right-handed unit normal. Degenerate reference frames are
 * construction errors. The axial sweep always uses a transverse guide. */
export function normal(a: V, b: V): V {
  const x = a[1] * b[2] - a[2] * b[1];
  const y = a[2] * b[0] - a[0] * b[2];
  const z = a[0] * b[1] - a[1] * b[0];
  const r = Math.hypot(x, y, z);
  if (!r) throw Error("Missing transverse axis");
  return [x / r, y / r, z / r];
}

/** @param m - Target finish stream. @param l - Selected tessellation.
 * @param root - Embedded anchor, metres. @param tip - Free tip, metres.
 * @param side - Guide for the broad cross-section axis, never axial.
 * @param radius - Cross-section half width and thickness in metres.
 * @param bow - Midpoint displacement in metres, relative to the chord.
 * @param skin - Binding of the supporting anatomy.
 * Sweep a closed leaf-shaped section. A parabolic camber has unit value
 * halfway along the profile and vanishes at both poles. Section planes
 * stay parallel, so even sharply curved claws cannot turn inside out. */
export function blade(
  m: Mesh,
  l: Level,
  root: V,
  tip: V,
  side: V,
  radius: readonly [number, number],
  bow: V,
  skin: Skin,
) {
  const axis = offset(tip, root, -1);
  const up = normal(side, axis);
  const across = normal(axis, up);
  // Each terminal row is a single vertex. Two rings suffice at distance.
  m.grid(
    panel(l),
    ([6, 4, 3] as const)[l],
    (u, t) => {
      const centre = offset(along(root, tip, t), bow, 4 * t * (1 - t));
      // The widest ring sits nearer the embedded end. The square root
      // opens a rounded root while the linear falloff sharpens the tip.
      const f = 2.6 * Math.sqrt(t) * (1 - t);
      const a = u * 2 * Math.PI;
      const p = offset(
        offset(centre, across, f * radius[0] * Math.sin(a)),
        up,
        f * radius[1] * Math.cos(a),
      );
      const shade = 0.58 + 0.53 * t;
      return m.weld(p, skin, {}, [shade, shade, shade]);
    },
    true,
  );
}

/** @param d - Inventory containing the exposed digit.
 * @param part - Stable individual finger or toe parent.
 * @param bone - Distal phalanx or the common toe hinge.
 * @param root - Point just inside the terminal pad, metres.
 * @param tip - Extrapolated hook point, metres.
 * @param size - Nail half-width, metres. @param s - Anatomical side.
 * @param toe - Toe claws curve towards the ground. Finger claws curl
 * towards the palm. Both travel with the same rigid phalanx as the pad. */
export function claw(
  d: Draft,
  part: string,
  bone: string,
  root: V,
  tip: V,
  size: number,
  s: Side,
  toe = false,
) {
  d.part(part + ".claw", "Claw", part, root, "horn", 2, (m, l) => {
    // 70% thickness gives the nail an oval base. One half-width of arch
    // lifts the centre clear of the pad without detaching its root.
    blade(
      m,
      l,
      root,
      tip,
      toe ? [1, 0, 0] : [0, 0, 1],
      [size, size * 0.7],
      toe ? [0, size, 0] : [s * size, 0, 0],
      bone,
    );
  });
}
