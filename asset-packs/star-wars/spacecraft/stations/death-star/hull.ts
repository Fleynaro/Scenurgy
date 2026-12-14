import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import { bays, courses, longitude, polar } from "./courses";
import { axis, dishRadius, fromSeat, mix, seat } from "./frame";
import type { StationMesh } from "./mesh";
import type { Paint } from "./materials";

/** @param a - One end of a straddling edge. @param b - Its other end.
 * @param t - Intersection fraction. @returns Point projected onto the circular rim.
 * At fleet scale a polygonal chord can otherwise reach across the bowl.
 */
function rim(a: Vec3, b: Vec3, t: number): Vec3 {
  const p = mix(a, b, t);
  const x = p[0] - axis[0] * seat,
    y = p[1] - axis[1] * seat,
    z = p[2] - axis[2] * seat;
  const k = dishRadius / Math.hypot(x, y, z);
  return [axis[0] * seat + x * k, axis[1] * seat + y * k, axis[2] * seat + z * k];
}

/** @param m - Hull writer. @param paint - Panel finish.
 * @param points - Convex panel in perimeter order.
 * The aperture cuts through the actual hull. No buried sphere spans the depression.
 */
function cutPanel(m: StationMesh, paint: Paint, points: Vec3[]): void {
  const kept: Vec3[] = [];
  let a = points.at(-1);
  if (!a) return;
  for (const b of points) {
    const da = fromSeat(a),
      db = fromSeat(b);
    if (da > 0 !== db > 0) kept.push(rim(a, b, da / (da - db)));
    if (db <= 0) kept.push(b);
    a = b;
  }
  const [root, ...rest] = kept;
  if (!root) return;
  for (const [i, b] of rest.entries()) {
    const c = rest[i + 1];
    if (c) m.face(paint, root, root, b, c, undefined, true);
  }
}

/** @param m - Shell. @param variation - Panel seed. @param key - Fixed plate address.
 * @param a - Lower left. @param b - Lower right. @param c - Upper right. @param d - Upper left.
 * Small geometric inlays sit on the plate by bilinear interpolation. Placing
 * them on the ideal sphere instead would make lamps float above coarse chords.
 */
function details(
  m: StationMesh,
  variation: number,
  key: number,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
): void {
  const random = (i: number) => sample(variation, key * 32 + i);
  const point = (u: number, v: number): Vec3 => {
    const p = mix(mix(a, b, u), mix(d, c, u), v);
    return [p[0] * 1.00022, p[1] * 1.00022, p[2] * 1.00022];
  };
  const mark = (paint: Paint, x: number, y: number, w: number, h: number) => {
    m.face(paint, a, point(x, y), point(x + w, y), point(x + w, y + h), point(x, y + h), true);
  };
  if (random(0) < (m.level === 0 ? 0.82 : 0.21)) {
    const width = 0.023 + 0.12 * random(3);
    mark(
      random(2) < 0.55 ? "slate" : "armour",
      0.08 + random(1) * 0.57,
      0.025,
      width,
      0.43 + random(4) * 0.52,
    );
  }
  const windows = m.level === 0 ? Math.floor(random(5) * 4) : random(5) < 0.2 ? 1 : 0;
  for (let j = 0; j < windows; j++) {
    const k = 6 + 4 * j;
    const x = 0.05 + random(k) * 0.78,
      y = 0.095 + 0.29 * j + random(k + 1) * 0.19;
    const w = (0.052 + 0.075 * random(k + 2)) * (m.level ? 1.45 : 1);
    mark(random(k + 3) < 0.987 ? "light" : "red", x, y, w, m.level ? 0.059 : 0.046);
  }
}

/** @param m - Spherical shell assembly. The panel address survives cuts in earlier courses.
 * @param variation - Addressable surface and framework seed.
 */
export function hull(m: StationMesh, variation: number): void {
  const count = bays(m.level);
  for (const { low, high, cut, seam, row } of courses(
    m.level,
    m.params.incompleteness,
    variation,
  )) {
    for (const side of [-1, 1]) {
      for (let col = cut; col < count * 2; col++) {
        const start = longitude(col * side, count),
          end = longitude((col + 1) * side, count);
        const a = polar(low, start),
          b = polar(low, end),
          c = polar(high, end),
          d = polar(high, start);
        const key = 10000 + row * 256 + (side > 0 ? 128 : 0) + col;
        const tone = sample(variation, key);
        const rail = seam || col % 4 === 0;
        const paint = rail
          ? tone < 0.32
            ? "pale"
            : "armour"
          : tone < 0.32
            ? "slate"
            : tone < 0.971
              ? "ash"
              : "armour";
        if (low === -1 || high === 1) {
          if (low === -1) m.face(paint, a, a, c, d, undefined, true);
          else m.face(paint, a, a, b, c, undefined, true);
          continue;
        }
        if (Math.max(fromSeat(a), fromSeat(b), fromSeat(c), fromSeat(d)) > 0) {
          cutPanel(m, paint, [a, b, c, d]);
          continue;
        }
        m.face(paint, a, a, b, c, d, true);
        if (!rail && m.level !== 2 && Math.abs(low) < 0.955) details(m, variation, key, a, b, c, d);
      }
    }
  }
}
