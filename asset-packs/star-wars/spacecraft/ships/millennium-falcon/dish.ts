import type { Vec3 } from "@scenurgy/contracts";
import { surface } from "./profile";
import type { FalconParameters } from "./parameters";
import type { Paint, Skin } from "./skin";

const pivot = 90,
  width = 46,
  lip = 25,
  vertex = 12;
const yaw = 0.11,
  cs = Math.cos(yaw),
  sn = Math.sin(yaw);
const foot = surface(160, 78);

/** @param p - Admitted sensor and elevation in degrees. @returns Sensor
 * half-height in drawing units. Both shapes use the same transverse mount.
 */
function height(p: FalconParameters): number {
  return p.dish === "rectangular" ? 26 : width;
}

/** @param p - Resolved ship, before conversion to metres. @returns The exact
 * upper support value in drawing units. Every aperture samples its top edge.
 * The feed projects 10 past the rim but is at most 2.5 high there. Even the
 * short rim clears it because (26 - 2.5) cos(t) > 10 sin(t) for t <= 60°.
 */
export function dishTop(p: FalconParameters): number {
  const t = (p.dishAngle * Math.PI) / 180;
  return pivot + height(p) * Math.cos(t) + lip * Math.sin(t);
}

/** @param x - Distance along the hinge. @param y - Elevation above the pivot.
 * @param z - Forward offset after pitching, before yaw.
 * @returns A point relative to the deck. Offset the hinge forward by seven
 * units so even a vertical reflector can swing clear of the turntable.
 */
function mount(x: number, y: number, z: number): Vec3 {
  return [160 + x * cs + (7 + z) * sn, pivot + y, 78 - x * sn + (7 + z) * cs];
}

/** @param m - Sensor owner. @param paint - Strut and end finish.
 * @param a - First centre. @param b - Last centre. @param r - Root radius.
 * @param end - Tip radius. @param count - Sides around the axis.
 * Give both ends the same transverse basis, even for purely vertical axles.
 */
function strut(
  m: Skin,
  paint: Paint,
  a: Vec3,
  b: Vec3,
  r: number,
  end: number,
  count: number,
): void {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2];
  const length = Math.hypot(x, y, z),
    flat = Math.hypot(x, z);
  const u = flat ? z / flat : 1,
    w = flat ? -x / flat : 0;
  const along: Vec3 = [x, y, z],
    back: Vec3 = [-x, -y, -z];
  /** @param i - Ring index. @returns Unit vector in the plane normal to the shaft. */
  function direction(i: number): Vec3 {
    const t = (i * 2 * Math.PI) / count,
      c = Math.cos(t),
      s = Math.sin(t) / length;
    return [u * c + y * w * s, (z * u - x * w) * s, w * c - y * u * s];
  }
  /** @param center - Endpoint. @param dir - Unit radius. @param size - Local radius.
   * @returns Vertex on the corresponding end ring.
   */
  const at = (center: Vec3, dir: Vec3, size: number): Vec3 => [
    center[0] + dir[0] * size,
    center[1] + dir[1] * size,
    center[2] + dir[2] * size,
  ];
  let v = direction(0),
    p = at(a, v, r),
    q = at(b, v, end);
  for (let i = 1; i <= count; i++) {
    v = direction(i);
    const next = at(a, v, r),
      tip = at(b, v, end);
    m.face(paint, v, p, next, tip, q);
    m.face(paint, back, a, p, next);
    m.face(paint, along, b, q, tip);
    p = next;
    q = tip;
  }
}

/** @param m - Sensor owner. The foundation extends into the sloping skin
 * on the downhill side. Open A frames keep the rear visible through the yoke.
 */
function pedestal(m: Skin): void {
  const n = m.level === 2 ? 10 : m.level === 1 ? 16 : 32;
  const upright = (y: number): Vec3 => [160, y, 78];
  strut(m, "trench", upright(foot - 6), upright(foot + 6), 26, 25, n);
  strut(m, "ash", upright(foot + 5), upright(foot + 10), 21, 19, n);
  if (!m.level) {
    strut(m, "steel", upright(foot + 7), upright(foot + 8), 22.5, 22.5, n);
    for (let i = 0; i < 12; i++) {
      const t = (2 * Math.PI * i) / 12,
        x = 23 * Math.cos(t),
        z = 23 * Math.sin(t) - 7;
      strut(
        m,
        "slate",
        mount(x, foot + 5 - pivot, z),
        mount(x, foot + 6.6 - pivot, z),
        1.25,
        1.05,
        5,
      );
    }
  }
  const base = foot + 9 - pivot;
  for (const side of [-1, 1]) {
    const x = side * 10;
    const top = mount(x, 0, 0);
    strut(m, "dusk", mount(x, base, -20), top, 3.2, 2.4, m.level ? 4 : 8);
    strut(m, "ash", mount(x, base, 5), top, 2.8, 2.1, m.level ? 4 : 8);
    if (m.level === 2) continue;
    strut(m, "slate", mount(x, -21, -11), mount(x, -21, 2.6), 1.6, 1.6, 6);
    strut(m, "steel", mount(x, -2, -1), mount(-x, base + 1, -20), 1.3, 1.6, 5);
    strut(m, "steel", mount(x, 0, 0), mount(16 * side, 0, 0), 5.6, 5.6, m.level ? 8 : 16);
    if (!m.level) strut(m, "shell", mount(15 * side, 0, 0), mount(16.8 * side, 0, 0), 3.5, 3.5, 10);
  }
  strut(m, "slate", mount(-14, 0, 0), mount(14, 0, 0), 4.8, 4.8, m.level ? 8 : 16);
}

/** A rigid transform from sensor coordinates to the drawing. X lies along the
 * hinge, Y in the aperture and Z points out of the concavity. */
type Place = (x: number, y: number, z: number) => Vec3;

/** @param m - Sensor owner. @param place - Rotating dish frame.
 * The stem reaches through the rear face to the central boss. A short cage
 * braces the end of the feed against the collector in both dish variants.
 */
function feed(m: Skin, place: Place): void {
  const n = m.level === 2 ? 8 : m.level === 1 ? 12 : 20;
  const axis = (z: number) => place(0, 0, z);
  strut(m, "steel", axis(-2), axis(11), 5.2, 10, n);
  strut(m, "trench", axis(10), axis(15), 11.5, 10.5, n);
  strut(m, "steel", axis(14), axis(34), 6, 1.9, n);
  if (m.level === 2) return;
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3;
    const ray = (r: number, z: number) => place(r * Math.cos(t), r * Math.sin(t), z);
    strut(m, "slate", ray(10, 14), ray(1.6, 32), 0.95, 0.63, m.level ? 4 : 6);
  }
  strut(m, "dusk", axis(31.7), axis(35), 2.5, 1.8, n);
  if (!m.level) {
    strut(m, "slate", axis(4), axis(7), 9, 9.8, n);
    strut(m, "ash", axis(13), axis(14), 12.2, 12.2, n);
  }
}

/** @param m - Sensor owner. @param place - Rotating dish frame.
 * @param normal - Forward hemisphere. @param aft - Back hemisphere.
 * Both skins use the same normalized contours. Varying depth quadratically
 * produces a paraboloid on round sections and a creased panel on clipped ones.
 */
function reflector(m: Skin, place: Place, normal: Vec3, aft: Vec3): void {
  const n = m.level === 2 ? 16 : m.level === 1 ? 24 : 48;
  const h = height(m.params);
  const cuts =
    m.level === 2
      ? [0.56, 1]
      : m.level === 1
        ? [0.32, 0.64, 0.93, 1]
        : [0.18, 0.34, 0.53, 0.7, 0.83, 0.955, 1];
  const depth = (r: number) => vertex + (lip - vertex) * r * r;
  /** @param i - Sector boundary. @param r - Fractional radius. @param z - Depth.
   * @returns Vertex on a circular or clipped rectangular contour. The maximum
   * norm maps rays to a box, the L1 term cuts its four vulnerable corners.
   */
  function ring(i: number, r: number, z: number): Vec3 {
    const t = (i * 2 * Math.PI) / n,
      x = Math.cos(t),
      y = Math.sin(t);
    const divisor =
      m.params.dish === "round"
        ? 1
        : Math.max(Math.abs(x), Math.abs(y), (Math.abs(x) + Math.abs(y)) / 1.8);
    return place(width * r * (x / divisor), h * r * (y / divisor), z);
  }
  for (let i = 0; i < n; i++) {
    const spoke = i % 4 === 0;
    let previous = 0;
    for (const r of cuts) {
      const front: Paint = r === 1 ? "pale" : r < 0.36 ? "ash" : spoke ? "dusk" : "shell";
      const back: Paint = spoke ? "slate" : "ash";
      const z = depth(r),
        before = depth(previous);
      const a = ring(i, r, z),
        b = ring(i + 1, r, z);
      const c = ring(i, r, z - 2.8),
        d = ring(i + 1, r, z - 2.8);
      if (!previous) {
        m.face(front, normal, place(0, 0, vertex), a, b);
        m.face(back, aft, place(0, 0, vertex - 2.8), c, d);
      } else {
        m.face(front, normal, ring(i, previous, before), a, b, ring(i + 1, previous, before));
        m.face(
          back,
          aft,
          ring(i, previous, before - 2.8),
          c,
          d,
          ring(i + 1, previous, before - 2.8),
        );
      }
      if (r === 1) {
        const centre = place(0, 0, lip);
        m.face("dusk", [a[0] - centre[0], a[1] - centre[1], a[2] - centre[2]], a, b, d, c);
      }
      if (!m.level && previous && r < 1 && i % 2 === 0) {
        // Thin seams follow the same chord as the skin, staying below the lip.
        m.face(
          "ash",
          normal,
          ring(i, previous, before + 0.17),
          ring(i, r, z + 0.17),
          ring(i + 0.095, r, z + 0.17),
          ring(i + 0.095, previous, before + 0.17),
        );
      }
      previous = r;
    }
    if (!m.level && spoke) {
      let a = ring(i, 0.16, depth(0.16) - 2.8);
      for (const r of [0.43, 0.71, 0.97]) {
        const b = ring(i, r, depth(r) - 2.8);
        strut(m, "steel", a, b, 1.3, 1, 5);
        a = b;
      }
    }
  }
}

/** @param m - Sensor owner. Pitch rotates aperture, ribs and feed together.
 * Static hinge pins stay on their common X axis, independent of elevation.
 */
export function dish(m: Skin): void {
  const t = (m.params.dishAngle * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t);
  const place: Place = (x, y, z) => mount(x, y * c + z * s, z * c - y * s);
  pedestal(m);
  reflector(m, place, [sn * c, s, cs * c], [-sn * c, -s, -cs * c]);
  feed(m, place);
}
