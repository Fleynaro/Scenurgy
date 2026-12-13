import type { Vec3 } from "@scenurgy/contracts";

/** Positive finite axis-aligned box in the same metre frame as the tested face. */
export interface ClearanceBox {
  readonly min: Vec3;
  readonly max: Vec3;
}

/**
 * Exact-in-shape closed triangle/axis-aligned-box incidence (binary64).
 * A broad-phase box alone has false positives at oblique corners; testing
 * vertices or a handful of rays misses faces crossing between them. The
 * separating axes are the box axes, the face normal, and the cross products
 * of the three triangle edges with the box axes. Degenerate triangles
 * reduce to their segment/point tests. A numerical tangent obstructs.
 * @param a - First finite point referenced by the actual mesh.
 * @param b - Second point in the same frame.
 * @param c - Third point, with either winding.
 * @param box - Positive finite query box. Caller owns the physical skin policy.
 * @returns Whether the triangle occupies any point in the box.
 */
export function triangleTouchesBox(a: Vec3, b: Vec3, c: Vec3, { min, max }: ClearanceBox) {
  for (const axis of [0, 1, 2] as const) {
    if (
      Math.min(a[axis], b[axis], c[axis]) > max[axis] ||
      Math.max(a[axis], b[axis], c[axis]) < min[axis]
    )
      return false;
  }

  const hx = (max[0] - min[0]) / 2,
    hy = (max[1] - min[1]) / 2,
    hz = (max[2] - min[2]) / 2;
  const cx = min[0] + hx,
    cy = min[1] + hy,
    cz = min[2] + hz;
  const ax = a[0] - cx,
    ay = a[1] - cy,
    az = a[2] - cz;
  const bx = b[0] - cx,
    by = b[1] - cy,
    bz = b[2] - cz;
  const dx = c[0] - cx,
    dy = c[1] - cy,
    dz = c[2] - cz;

  /**
   * @param x - Candidate separating direction component along X.
   * @param y - Direction along Y. @param z - Direction along Z.
   * @returns True for a strict separating interval, never for tangency. Zero
   * axes require no separate branch: both projected intervals reduce to zero.
   */
  function separated(x: number, y: number, z: number) {
    const pa = x * ax + y * ay + z * az,
      pb = x * bx + y * by + z * bz,
      pc = x * dx + y * dy + z * dz;
    const r = Math.abs(x) * hx + Math.abs(y) * hy + Math.abs(z) * hz;
    // Conservative tolerance after the local-centre shift. A rounded
    // comparison may preserve tangency; it cannot turn it into clear space.
    const slack = 16 * Number.EPSILON * Math.max(1, Math.abs(pa), Math.abs(pb), Math.abs(pc), r);
    return Math.min(pa, pb, pc) > r + slack || Math.max(pa, pb, pc) < -r - slack;
  }
  /** @param x - Triangle edge along X. @param y - Along Y. @param z - Along Z.
   * @returns True if that edge crossed with any box axis separates the sets. */
  const edgeSeparates = (x: number, y: number, z: number) =>
    separated(0, -z, y) || separated(z, 0, -x) || separated(-y, x, 0);

  const ux = bx - ax,
    uy = by - ay,
    uz = bz - az;
  const vx = dx - ax,
    vy = dy - ay,
    vz = dz - az;
  return !(
    separated(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) ||
    edgeSeparates(ux, uy, uz) ||
    edgeSeparates(vx, vy, vz) ||
    edgeSeparates(dx - bx, dy - by, dz - bz)
  );
}
