import type { Paint, Pen, V } from "../mesh";

/** All editor angles are degrees. The parametrised circles use radians. */
export const rad = Math.PI / 180,
  turn = 2 * Math.PI;
/** @param p - Position in aircraft metres. @param n - Direction.
 * @param d - Signed displacement in metres if n is a unit vector.
 * @returns Translated point, leaving the shared datum untouched. */
export const offset = (p: V, n: V, d: number): V => [
  p[0] + n[0] * d,
  p[1] + n[1] * d,
  p[2] + n[2] * d,
];

/** @param centre - Hub datum in absolute aircraft metres.
 * @param axis - Unit shaft direction. Aircraft shafts lie in the YZ plane
 * or exactly on X for tail drives.
 * @returns Right-handed polar frame. For a tilted shaft X remains a spoke,
 * Y' = axis × X. For a transverse shaft Y is the reference spoke instead.
 * Together these put phase zero along +X for both wings at every pod tilt. */
export function shaft(centre: V, axis: V) {
  const [x, y, z] = axis;
  /** @param t - Azimuth in radians. @param r - Signed radial weight.
   * @param h - Signed axial weight. @returns Vector in the aircraft frame. */
  function direction(t: number, r = 1, h = 0): V {
    const u = r * Math.cos(t),
      v = r * Math.sin(t);
    return x ? [h * x, u, x * v] : [u, v * z + h * y, h * z - v * y];
  }
  /** @param h - Axial distance in metres. @param r - Radius in metres.
   * @param t - Azimuth in radians. @returns Point on a shaft-centred circle. */
  function at(h: number, r = 0, t = 0): V {
    return offset(centre, direction(t, r, h), 1);
  }
  return { centre, axis, at, direction };
}
/** Shared coordinate system of bearing, housing, blades and hinge port. */
export type Shaft = ReturnType<typeof shaft>;

/** @param m - Active detail writer. @param near - Near circumference count.
 * @returns Roughly 1, 3/5 or 1/3 the sections, always even so opposite
 * cardinal samples stay aligned. Eight sides suffice for the smallest pin. */
export const sides = (m: Pen, near: number) =>
  Math.max(8, 2 * Math.round(near * (m.level === 0 ? 0.5 : m.level === 1 ? 0.3 : 0.17)));

/** A meridian control point, in signed shaft metres and positive radial metres. */
type Ring = readonly [height: number, radius: number];

/** Sweep an ordered meridian about the local axis. Follow the exterior
 * towards the nose (increasing h), then return through an inlet towards the
 * rear. With those signs, the tangent dh A + dr R is orthogonal to the
 * exterior normal dh R - dr A, including a rolled lip where dh changes sign.
 * @param m - Selected worker geometry sink.
 * @param frame - Oriented shaft.
 * @param paint - Finish of this continuous patch.
 * @param count - Angular samples, common at all connected boundaries.
 * @param profile - Ordered rings. A shared endpoint forms a sharp material
 * break between patches. Adjacent rings must be different.
 * @param scallops - Optional count of triangular cutouts on the first edge.
 * @param depth - Peak cutout in metres. Apply the same displacement to the
 * matching inner and outer edges to keep their thickness visible.
 * @param scallopEnd - Move the last ring instead of the first. */
export function lathe(
  m: Pen,
  frame: Shaft,
  paint: Paint,
  count: number,
  profile: readonly Ring[],
  scallops = 0,
  depth = 0,
  scallopEnd = false,
) {
  // A forward or backward difference gives a one-sided tangent at the ends.
  // In the middle use the secant across both neighbours to soften the join.
  const rows = profile.map(([h, r], i) => {
    const lo = profile[Math.max(0, i - 1)] ?? [h, r],
      hi = profile[Math.min(profile.length - 1, i + 1)] ?? [h, r],
      dh = hi[0] - lo[0],
      dr = hi[1] - lo[1],
      shift = i === (scallopEnd ? profile.length - 1 : 0) ? depth : 0;
    return Array.from({ length: count }, (_, j) => {
      const t = (turn * j) / count,
        // A triangular wave has unit peak at half a lobe. The same samples
        // close both sides of a scalloped lip, including the 2π seam.
        wave = scallops ? 1 - Math.abs(2 * (((j * scallops) / count) % 1) - 1) : 0;
      return { point: frame.at(h + wave * shift, r, t), normal: frame.direction(t, dh, -dr) };
    });
  });
  for (let i = 1; i < rows.length; i++) {
    const lower = rows[i - 1],
      upper = rows[i];
    if (!lower || !upper) continue;
    for (let j = 0; j < count; j++) {
      const k = (j + 1) % count,
        a = lower[j],
        b = lower[k],
        c = upper[k],
        d = upper[j];
      if (!a || !b || !c || !d) continue;
      // The half-step radial vector, combined with the actual meridian
      // slope, resolves winding even when this strip bends past vertical.
      const l = profile[i - 1],
        u = profile[i];
      if (!l || !u) continue;
      m.face(
        paint,
        frame.direction((turn * (j + 0.5)) / count, u[0] - l[0], l[1] - u[1]),
        a.point,
        b.point,
        c.point,
        d.point,
        (v) =>
          v === a.point ? a.normal : v === b.point ? b.normal : v === c.point ? c.normal : d.normal,
      );
    }
  }
}

/** @param m - Geometry sink. @param frame - Shaft.
 * @param paint - Face finish. @param n - Angular samples at the shared rim.
 * @param h - Axial offset. @param r - Radius. @param sign - End orientation.
 * Close a finite ring with triangles so no quad folds into a pole. */
export function disc(
  m: Pen,
  frame: Shaft,
  paint: Paint,
  n: number,
  h: number,
  r: number,
  sign = 1,
) {
  const at = frame.at(h),
    out = offset([0, 0, 0], frame.axis, sign);
  for (let i = 0; i < n; i++)
    m.face(paint, out, at, frame.at(h, r, (turn * i) / n), frame.at(h, r, (turn * (i + 1)) / n));
}

/** @param m - Writer. @param f - Hub at the spinner base.
 * @param paint - Outer cap. @param r - Base radius. @param length - Nose reach.
 * @param near - Circumferential resolution shared with the bearing.
 * A sampled quarter ellipse steepens continuously at the nose. Use a
 * 6% terminal land instead of coincident samples at the apex. */
export function dome(m: Pen, f: Shaft, paint: Paint, r: number, length: number, near = 28) {
  const n = sides(m, near),
    segments = m.level === 0 ? 7 : m.level === 1 ? 4 : 2,
    end = Math.acos(0.06);
  lathe(
    m,
    f,
    paint,
    n,
    Array.from({ length: segments + 1 }, (_, i) => {
      const t = (end * i) / segments;
      return [length * Math.sin(t), r * Math.cos(t)] as const;
    }),
  );
  disc(m, f, paint, n, length * Math.sin(end), r * 0.06);
}
