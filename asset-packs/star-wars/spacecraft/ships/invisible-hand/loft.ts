import type { Vec3 } from "@scenurgy/contracts";

/** Longitudinal stations in the supplied side elevation, normalized to 1000 units.
 * The two distinct belt heights keep the shoulder and the lower window gallery
 * continuous while the hull narrows ahead of the flight bay.
 */
type Frame = readonly [
  z: number,
  beam: number,
  crown: number,
  sole: number,
  shoulder: number,
  belt: number,
];
export const frames: readonly Frame[] = [
  [-382, 78, 44, -45, 24, -17],
  [-357, 83, 48, -47, 26, -17],
  [-320, 87, 53, -49, 30, -17],
  [-280, 89, 58, -50, 32, -17],
  [-252, 90, 60, -50, 34, -17],
  [-190, 91, 62, -50, 35, -17],
  [-130, 90, 58, -49, 34, -17],
  [-92, 87, 53, -48, 31, -17],
  [-70, 83, 48, -47, 28, -17],
  [-45, 77, 42, -45, 23, -17],
  [-30, 72, 38, -43, 20, -17],
  [-21, 68, 36, -41, 18, -17],
  [-13, 66, 35, -39, 17, -17],
  [-9, 63, 35, -37, 16, -17],
  [18, 64, 36, -37, 16, -17],
  [94, 67, 38, -37, 17, -17],
  [145, 69, 39, -39, 18, -17],
  [220, 71, 42, -40, 20, -18],
  [260, 71, 42, -39, 20, -18],
  [307, 68, 41, -38, 20, -18],
  [340, 62, 39, -37, 19, -18],
  [371, 52, 34, -36, 17, -18],
  [396, 40, 28, -35, 14, -18],
  [418, 27, 21, -32, 10, -17],
  [433, 18, 14, -30, 6, -16],
  [448, 10, 7, -27, 1, -15],
];
export const bay = { aft: -252, fore: -92, top: 12, floor: -6, radius: 103 } as const;

/** @param z - Longitudinal position. @returns Section interpolated between the drawing frames. */
export function frame(z: number): Frame {
  for (const [i, a] of frames.entries()) {
    const b = frames[i + 1];
    if (!b || z > b[0]) continue;
    const k = (z - a[0]) / (b[0] - a[0]);
    const at = (key: number) => Number(a[key]) * (1 - k) + Number(b[key]) * k;
    return [z, at(1), at(2), at(3), at(4), at(5)];
  }
  throw new RangeError("Station beyond the bow");
}

/** A half section walks from the top centreline to the belly. Indices 7–10
 * form the upper recess. Rows 14 and 15 are the two hard edges of the tunnel.
 * @param z - Hull station. @returns Corresponding rail vertices for every section.
 */
export function contour(z: number): Vec3[] {
  const [, w, h, b, u, l] = frame(z);
  const point = (x: number, y: number): Vec3 => [x, y, z];
  const a = h - u;
  const stern = Math.min(1, Math.max(0, (-z - 10) / 32));
  const depth = Math.min(1, Math.max(0, (395 - z) / 70));
  const recess = depth * 4 + 0.25;

  // Outside the rectangular tunnel the coaming follows the two ends of
  // an ellipse. Its upper and lower lips run into the surrounding plating.
  const extent = Math.max(0, Math.min(1, (z + 336) / 84, (-z - 30) / 62));
  const eye = Math.sqrt(extent * (2 - extent));
  const rim = w + (bay.radius - w) * eye;
  const crown = 3 + 9 * eye,
    sill = 3 - 9 * eye;
  const high = u - 3,
    low = l + 6;
  const side = (x: number, y: number, cx: number, cy: number) =>
    point(x + (cx - x) * eye, y + (cy - y) * eye);
  const rails = [
    point(0, h),
    point(w * 0.18, h - 0.012 * a),
    point(w * 0.34, h - 0.055 * a),
    point(w * 0.493, h - 0.134 * a),
    point(w * 0.628, h - 0.268 * a),
    point(w * 0.743, h - 0.455 * a),
    point(w * 0.83, h - 0.705 * a),
    point(w * 0.877, u),
    point(w * 0.877 - recess, u - 0.38),
    point(w * 0.896 - recess, u - 2.4),
    point(w * 0.9, u - 2.7),
    side(w * 0.934, high * 0.84 + low * 0.16, w * 0.955, crown + 9),
    side(w * 0.968, high * 0.62 + low * 0.38, w * 0.997, crown + 6),
    side(w * 0.99, high * 0.47 + low * 0.53, rim - 2, crown + 2.2),
    side(w * 0.998, high * 0.4 + low * 0.6, rim, crown),
    side(w, high * 0.235 + low * 0.765, rim, sill),
    side(w * 0.998, high * 0.105 + low * 0.895, rim - 2, sill - 2.2),
    side(w * 0.989, low, w, sill - 6),
    point(w * 0.976, l + 5 * stern),
    point(w * 0.973 - recess * (1 - 0.9 * stern), l - 0.32 + 4.5 * stern),
    point(w * 0.95 - recess * (1 - 0.9 * stern), l - 4.7 + 3 * stern),
    point(w * 0.947, l - 5 + 2 * stern),
    point(w * 0.87, l + 0.55 * (b - l)),
    point(w * 0.73, l + 0.76 * (b - l)),
    point(w * 0.523, l + 0.91 * (b - l)),
    point(w * 0.287, l + 0.981 * (b - l)),
    point(0, b),
  ];
  // The bow rolls under the end of the upper trench. Use evenly spaced
  // meridians here so the enamel can follow a smooth, uninterrupted cheek.
  if (z >= 320) {
    const top = h - 0.455 * a,
      bottom = high * 0.235 + low * 0.765;
    for (let j = 1; j < 10; j++) {
      const t = j / 10;
      rails[5 + j] = point(w * (1 - 0.257 * (1 - t) ** 2), top + (bottom - top) * t);
    }
  }
  return rails;
}

/** @param points - Half section. @param row - Rail index, including fractions for inlays.
 * @returns A point in the skin without rounding its longitudinal position.
 */
export function rail(points: readonly Vec3[], row: number): Vec3 {
  const n = Math.floor(row),
    a = points[n],
    b = points[n + 1];
  if (!a) throw new RangeError("Unknown plating rail");
  if (row === n || !b) return a;
  return [a[0] + (b[0] - a[0]) * (row - n), a[1] + (b[1] - a[1]) * (row - n), a[2]];
}

/** @param a - Upper rail. @param b - Next lower rail. @returns Exterior side even on sharp returns. */
export const outward = (a: Vec3, b: Vec3): Vec3 => [a[1] - b[1], b[0] - a[0], 0];
