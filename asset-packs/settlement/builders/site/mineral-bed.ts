import type { SurfaceRange } from "@scenurgy/asset-sdk";
import type { SitePoint } from "./stream";

/** Admitted only for a complete dry bearing footprint. */
export interface MineralBed {
  /** Fraction of a measured vertical chord below the surface (0.10–0.45). */
  readonly burial: number;
  /** Metres at local frame coordinates, using the actual dry facet. */
  readonly grade: (x: number, z: number) => number;
}

/** @param a - First facet point in local metres. @param b - Second point.
 * @param c - Third point. @param x - Probe column. @param z - Probe row.
 * @returns Height under a vertical line, or no hit outside the facet.
 * The stone chord and its substrate use the same signed barycentric test. */
export function verticalHit(
  a: SitePoint,
  b: SitePoint,
  c: SitePoint,
  x: number,
  z: number,
): number | undefined {
  const u = x - a[0],
    w = z - a[2],
    bx = b[0] - a[0],
    bz = b[2] - a[2],
    cx = c[0] - a[0],
    cz = c[2] - a[2];
  const det = bx * cz - bz * cx;
  // Vertical walls have zero projected area. Ignore both orientations
  // of those; the bottom and top of this closed shell are what matter.
  if (det === 0) return;
  const s = (u * cz - w * cx) / det,
    t = (w * bx - u * bz) / det;
  // Permit a ray exactly on a shared edge, not extrapolation onto a lip.
  if (Math.min(s, t, 1 - s - t) < -1e-10) return;
  return a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]);
}

/** @param v - Indexed, scaled, yawed shell in survey metres.
 * @param raw - Unmodified Nature triangle indices.
 * @param first - First index of this shell. @param stop - Exclusive end.
 * @param x - Sample column, in metres. @param z - Sample row, in metres.
 * @returns Vertical thickness at that projection, not the AABB height.
 * A chip's bottom pole is usually off centre. Measuring only its global
 * minimum permits the rest of the flake to balance on one point in air. */
function chord(
  v: readonly SitePoint[],
  raw: Uint16Array | Uint32Array,
  first: number,
  stop: number,
  x: number,
  z: number,
) {
  let bottom = Infinity,
    top = -Infinity;
  for (let k = first; k < stop; k += 3) {
    const a = v[Number(raw[k])],
      b = v[Number(raw[k + 1])],
      c = v[Number(raw[k + 2])];
    if (!a || !b || !c) throw Error("Missing mineral vertex");
    const y = verticalHit(a, b, c, x, z);
    if (y === undefined) continue;
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }
  if (!(top > bottom)) throw Error("Missing mineral bearing chord");
  return { bottom, height: top - bottom };
}

/** Seat ONE connected boulder or chip. Never treat an entire Nature
 * cluster as one object for this purpose. Each shell owns its vertices.
 * @param bed - Actual incident terrain in the survey's physical frame.
 * @param part - One disjoint Nature shell, already tagged by its producer.
 * @param raw - Nature's directed closure; the fit cannot reverse it.
 * @param points - Private scaled/yawed positions, replaced in place.
 * @param shading - Matching private unit normals, replaced in place.
 *
 * This is an affine shear in Y only. Its determinant is one, so volume,
 * horizontal reservation, yaw and topology survive. The transformed
 * depth along the central vertical line is exact on any terrain facet:
 * translation sets the requested embedment there, and the shear is zero
 * there. A grade break inside the footprint need not be flattened. */
export function bedMineral(
  bed: MineralBed,
  part: SurfaceRange,
  raw: Uint16Array | Uint32Array,
  points: SitePoint[],
  shading: SitePoint[],
) {
  const { firstIndex: first, indexCount } = part,
    stop = first + indexCount;
  const vertices = new Set<number>();
  let sumX = 0,
    sumZ = 0,
    left = Infinity,
    right = -Infinity,
    near = Infinity,
    far = -Infinity;
  for (let k = first; k < stop; k++) {
    const i = Number(raw[k]);
    if (vertices.has(i)) continue;
    vertices.add(i);
    const p = points[i];
    if (!p) throw Error("Missing mineral position");
    sumX += p[0];
    sumZ += p[2];
    left = Math.min(left, p[0]);
    right = Math.max(right, p[0]);
    near = Math.min(near, p[2]);
    far = Math.max(far, p[2]);
  }
  const x = sumX / vertices.size,
    z = sumZ / vertices.size;
  const { bottom, height } = chord(points, raw, first, stop, x, z);
  // Central secants use the shorter half-span on each side. Even the
  // widest body stays inside the original .08 jitter + .29 radius collar;
  // no sample may touch the cliff recesses beginning at .372 pitch.
  const u = Math.min(x - left, right - x),
    v = Math.min(z - near, far - z);
  if (!(u > 0 && v > 0)) throw Error("Missing mineral bearing area");
  const sx = (bed.grade(x + u, z) - bed.grade(x - u, z)) / (2 * u),
    sz = (bed.grade(x, z + v) - bed.grade(x, z - v)) / (2 * v);
  // Follow moderate beds. On an exposed cliff a full grade shear would
  // pull a pebble into a vertical blade. Limit tilt to a 0.85 rise/run
  // AND bound movement due to tilt by 72% of the actual central thickness.
  const radius = Math.hypot(Math.max(x - left, right - x), Math.max(z - near, far - z));
  const slope = Math.hypot(sx, sz),
    cap = Math.min(0.85, (0.72 * height) / radius);
  const gain = slope > cap ? cap / slope : 1;
  const gx = sx * gain,
    gz = sz * gain,
    dy = bed.grade(x, z) - bottom - height * bed.burial;
  for (const i of vertices) {
    const p = points[i],
      n = shading[i];
    if (!p || !n) throw Error("Missing mineral surface");
    points[i] = [p[0], p[1] + dy + gx * (p[0] - x) + gz * (p[2] - z), p[2]];
    // Inverse transpose of [[1,0,0],[gx,1,gz],[0,0,1]]. Do not flip
    // individual faces to suit smoothed lighting on a closed rigid shell.
    const a = n[0] - gx * n[1],
      b = n[2] - gz * n[1],
      len = Math.hypot(a, n[1], b);
    shading[i] = [a / len, n[1] / len, b / len];
  }
}
