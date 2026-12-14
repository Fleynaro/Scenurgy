import type { Vec3 } from "@scenurgy/contracts";
import type { Profile } from "./profiles";

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** @param p - Closed ring or continuous four-rail sweep (full-resolution only).
 * @param row - Lower station of a quad. @param col - First rail of that quad.
 * @param outside - Outward reference for the same face, including mirrored and
 * inward-facing sections. @returns Differential normal evaluator for its four
 * corners. Never shared across a cap seam or a hard cross-section corner.
 *
 * Opposite neighbours on an evenly sampled ellipse give its analytic tangent
 * up to scale, also after a nonuniform scale or rigid placement. For a bent
 * rectangular strip smooth along the bend, but use only the current edge in
 * the other direction so a crisp lip never melts into its neighbouring wall. */
export function skinNormal(p: Profile, row: number, col: number, outside: Vec3) {
  const at = (r: number, c: number) => {
    const point = p.rows[r]?.[c];
    if (!point) throw Error("Missing smooth contour sample");
    return point;
  };
  const count = p.rows[row]?.length ?? 0;
  const next = (col + 1) % count;
  return (vertex: Vec3): Vec3 => {
    const r = vertex === at(row, col) || vertex === at(row, next) ? row : row + 1;
    const c = vertex === at(r, col) ? col : next;
    const u = p.round
      ? sub(at(r, (c + 1) % count), at(r, (c + count - 1) % count))
      : sub(at(r, next), at(r, col));
    const v = p.bend
      ? sub(at(Math.min(p.rows.length - 1, r + 1), c), at(Math.max(0, r - 1), c))
      : sub(at(row + 1, c), at(row, c));
    const x = u[1] * v[2] - u[2] * v[1],
      y = u[2] * v[0] - u[0] * v[2],
      z = u[0] * v[1] - u[1] * v[0];
    return x * outside[0] + y * outside[1] + z * outside[2] < 0 ? [-x, -y, -z] : [x, y, z];
  };
}
