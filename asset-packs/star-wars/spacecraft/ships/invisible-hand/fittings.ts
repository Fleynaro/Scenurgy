import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow } from "../cruiser/mesh";
import type { Skin, Paint } from "./skin";
import { frame } from "./loft";
import { pod } from "./stock";
import { grievousSpineEnd, grievousSpinePortal, handRoomMounts } from "./room-mounts";
import { grievousAftPortal } from "../../../levels/invisible-hand/grievous-bridge/reference-frame";

/** @param m - Deck or keel owner. @param x - Offset. @param z - Station.
 * @param y - Base. @param h - Signed visible height. @param r - Socket radius.
 */
function aerial(m: Skin, x: number, z: number, y: number, h: number, r: number) {
  const tip = y + h,
    neck = y + h * 0.46;
  const bar = (a: number, b: number, w: number, color: Paint) => {
    m.box(color, [x - w, Math.min(a, b), z - w], [x + w, Math.max(a, b), z + w]);
  };
  if (m.level === 2) {
    bar(y, tip, r * 0.57, "steel");
    return;
  }
  bar(y, neck, r, "steel");
  bar(neck, tip, r * 0.32, "slate");
  if (!m.level) {
    bar(y, y + h * 0.18, r * 1.55, "trench");
    bar(neck, neck + h * 0.07, r * 0.72, "ash");
    bar(tip - h * 0.025, tip, r * 0.36, "window");
  }
}

/** @param m - Centreline stock. Two separate blades project beyond the last enclosed section. */
function beak(m: Skin) {
  const n = m.level === 2 ? 8 : 12;
  pod(
    m,
    0,
    [
      [442, -3, 12, 11, "dusk"],
      [457, -5.4, 7.7, 8.1, "shell"],
      [473, -6.25, 4.8, 6.45, "pale"],
      [493, -6, 2.45, 5.2, "dusk"],
      [498, -8, 2.1, 7.5, "shell"],
      [500, -9.2, 1.6, 8.2, "slate"],
    ],
    n,
    0.56,
  );
  pod(
    m,
    0,
    [
      [438, -21, 13, 7, "steel"],
      [453, -20.8, 8.6, 5.2, "ash"],
      [468, -20, 3, 2.9, "shell"],
      [474, -19.4, 1.4, 2, "steel"],
    ],
    n,
    0.66,
  );
  if (m.level !== 2) {
    pod(
      m,
      0,
      [
        [446, -14, 5.8, 3.1, "carbon"],
        [454, -14.4, 4.7, 2.55, "trench"],
        [461, -14.5, 2.7, 1.5, "steel"],
      ],
      8,
    );
    for (const s of [-1, 1]) m.box("ash", [s * 2.65 - 0.43, -23, 466], [s * 2.65 + 0.43, -21, 474]);
    aerial(m, 0, 470, -21, -7, 0.65);
  }
}


/** Two metre-space coordinates on the original forward cross-section. */
type SectionPoint = readonly [x: number, y: number];

/** @param outline - Ordered convex cross-section containing the aperture centre.
 * @param dx - Unit lateral ray direction. @param dy - Unit vertical ray direction.
 * @returns Farthest coordinate on this ray before it leaves the section.
 * For C+t*d=A+s*E, crossing both sides with E gives
 * t=cross(A-C,E)/cross(d,E); s=cross(A-C,d)/cross(d,E).
 * Positive t and 0<=s<=1 ensure the meeting point is on the actual edge. */
function radialCrossing(outline: readonly SectionPoint[], dx: number, dy: number): number {
  let nearest = Infinity;
  for (const [i, a] of outline.entries()) {
    const b = outline[(i + 1) % outline.length];
    if (!b) throw new RangeError("Incomplete spine section");
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const ax = a[0], ay = a[1] - grievousSpineEnd.y;
    const det = dx * ey - dy * ex;
    if (Math.abs(det) < 1e-10) continue;
    const t = (ax * ey - ay * ex) / det;
    const s = (ax * dy - ay * dx) / det;
    if (t > 0 && s >= -1e-8 && s <= 1 + 1e-8) nearest = Math.min(nearest, t);
  }
  if (!Number.isFinite(nearest)) throw new RangeError("Unreachable Grievous portal edge");
  return nearest;
}

/** Replace the existing spine end fan with the same outer silhouette
 * surrounding the measured rear door. Its jambs, head and floor continue
 * only the last 2.96 drawing metres of the spine. There is deliberately no
 * cap on either end of this short connector, and no pedestal under the room.
 * @param m - Same hull writer that received the untouched spine side stock.
 * @param cap - Actual last section emitted by the spine for this LOD. */
function grievousSpineCoupling(m: Skin, cap: readonly Vec3[]): void {
  const {
    base: [, y],
    scale: [sx, sy],
  } = handRoomMounts.grievous;
  const { z, y: centreY } = grievousSpineEnd;
  const half = grievousAftPortal.half;
  const outline: SectionPoint[] = cap.map(([x, v]) => [x, v]);
  const aperture: SectionPoint[] = [
    ...half.map(([x, v]): SectionPoint => [x * sx, y + v * sy]),
    ...half.slice(1, -1).reverse().map(([x, v]): SectionPoint => [-x * sx, y + v * sy]),
  ];
  // Subdivide both rims at every angular change of direction. This keeps
  // all original outer polygon edges and every inner chamfer, even in Far.
  const sorted = [...outline, ...aperture]
    .map(([x, v]) => Math.atan2(v - centreY, x))
    .sort((a, b) => a - b);
  const samples = sorted.filter((a, i) => i === 0 || a - (sorted[i - 1] ?? a) > 1e-8);
  const strips = samples.map((a): readonly [Vec3, Vec3] => {
    const dx = Math.cos(a), dy = Math.sin(a);
    const outer = radialCrossing(outline, dx, dy);
    const inner = radialCrossing(aperture, dx, dy);
    return [[dx * outer, centreY + dy * outer, z], [dx * inner, centreY + dy * inner, z]];
  });
  const back = grievousSpinePortal.back;
  m.withOwner("bridge.grievous-seat", () => {
    for (const [i, [outer, inner]] of strips.entries()) {
      const next = strips[(i + 1) % strips.length];
      if (!next) throw new RangeError("Incomplete Grievous portal strip");
      m.face("steel", bow, outer, next[0], next[1], inner);
    }
    for (const [i, a] of aperture.entries()) {
      const b = aperture[(i + 1) % aperture.length];
      if (!b) throw new RangeError("Incomplete Grievous portal liner");
      const [ax, ay] = a, [bx, by] = b;
      // The midpoint-to-centre direction faces each liner into the route.
      // Both short and long horizontal bottom edges land on the room floor.
      const normal: Vec3 = [-(ax + bx) / 2, centreY - (ay + by) / 2, 0];
      const isFloor = Math.abs(ay - grievousSpinePortal.floor) < 1e-8 &&
        Math.abs(by - grievousSpinePortal.floor) < 1e-8;
      m.face(isFloor ? "steel" : "slate", normal, [ax, ay, back], [bx, by, back], [bx, by, z], [ax, ay, z]);
    }
  });
}
/** @param m - Flight deck. The bridge sits on the end of the forward spine. */
function forecastle(m: Skin) {
  const n = m.level === 0 ? 16 : 8;
  pod(
    m,
    0,
    [
      [212, 41, 7, 1.2, "steel"],
      [246, 42, 10, 2, "trench"],
      [300, 41, 12, 2.85, "trench"],
      [340, 38, 13, 2.5, "steel"],
      [370, 33.2, 10, 2.5, "steel"],
      [395, 27, 6, 0.91, "ash"],
    ],
    n,
    0.55,
  );
  pod(
    m,
    0,
    [
      [282, 43.6, 3.8, 1.9, "slate"],
      [302, 44.3, 6.7, 3.4, "steel"],
      [348, 44.2, 7.1, 3.75, "trench"],
      [grievousSpineEnd.z, grievousSpineEnd.y, grievousSpineEnd.width, grievousSpineEnd.height, "steel"],
    ],
    n,
    0.48,
    (ring) => grievousSpineCoupling(m, ring),
  );
  m.box("steel", [-4.4, 33, 333], [4.4, 45, 358]);
  if (m.level) return;
  for (let i = 0; i < 10; i++) {
    const z = 286 + i * 5.1;
    m.box(i % 3 ? "slate" : "ash", [-6, 42, z], [6, 47.85, z + 0.9]);
    for (const s of [-1, 1])
      m.box("trench", [s * 5 - 1, 47.82, z + 0.3], [s * 5 + 1, 48.6, z + 3.3]);
  }
}

/** @param m - Dorsal service deck and split prow. */
export function hull(m: Skin): void {
  beak(m);
  forecastle(m);
  pod(
    m,
    0,
    [
      [-73, 46, 12, 4, "steel"],
      [-35, 38, 16, 4.4, "slate"],
      [-16, 36, 14, 3, "steel"],
      [35, 36, 11, 3.1, "steel"],
      [145, 39, 9, 2.2, "slate"],
      [215, 41, 7, 2, "ash"],
    ],
    8,
    0.48,
  );
  pod(
    m,
    0,
    [
      [110, 38, 8, 3, "ash"],
      [138, 40, 16, 3.4, "slate"],
      [186, 42, 16, 3.5, "steel"],
      [203, 42, 11, 2, "ash"],
    ],
    8,
    0.51,
  );
  aerial(m, 0, 246, 41, 36, 1.65);
  aerial(m, 0, 46, 36, 32, 1.92);
  aerial(m, 0, 144, 39, 21, 1.2);
  if (m.level === 2) return;
  for (const s of [-1, 1]) {
    aerial(m, s * 14, 32, 35, 22, 1.12);
    aerial(m, s * 12, 228, 40, 19, 1.24);
    aerial(m, s * 8, 195, 40, 16, 0.95);
    aerial(m, s * 11, 311, 40, 13, 1.1);
    for (let i = 0; i < 19; i += m.level ? 3 : 1) {
      const z = -8 + 14 * i,
        y = frame(z)[2];
      const x = s * (i % 3 === 1 ? 17 : 10);
      m.box(i % 5 ? "ash" : "slate", [x - 2, y - 2, z], [x + 2, y + 1.9, z + 9]);
      if (m.level) continue;
      m.box(i % 3 ? "trench" : "steel", [x - 1.3, y + 1.85, z + 1], [x + 1.3, y + 2.46, z + 6]);
      if (i % 3 === 0) m.tile("window", y + 2.49, x - 0.53, x + 0.53, z + 2, z + 5);
    }
    m.box("ash", [s * 9 - 1.2, 43.3, 149], [s * 9 + 1.2, 46.6, 179]);
  }
  if (!m.level)
    for (const z of [17, 31, 62, 85, 104, 118, 132, 158, 171, 190, 213, 227, 259, 272, 332, 340]) {
      const y = frame(z)[2];
      aerial(m, ((z % 3) - 1) * 6, z, y, 6 + (z % 9), 0.62);
    }
}

/** @param m - Ventral keel. A steeply raked fin supports the landing shoe. */
export function keel(m: Skin): void {
  const n = m.level === 0 ? 24 : m.level === 1 ? 12 : 8;
  pod(
    m,
    0,
    [
      [101, -40, 15, 4, "ash"],
      [122, -40, 31, 8, "dusk"],
      [171, -41, 44, 17, "ash"],
      [211, -42, 50, 23, "dusk"],
      [238, -42, 52, 25, "ash"],
      [282, -41, 51, 23, "dusk"],
      [320, -40, 43, 19, "ash"],
      [347, -38, 32, 13, "slate"],
      [369, -36, 13, 3, "steel"],
    ],
    n,
    0.78,
  );
  const support = (y: number, w: number, start: number, end: number): Vec3[] => [
    [-w, y, start],
    [w, y, start],
    [w, y, end],
    [-w, y, end],
  ];
  const sections = [
    support(-45, 12, -307, -215),
    support(-53, 10, -296, -221),
    support(-88, 6, -248, -224),
    support(-94, 7, -251, -221),
  ];
  for (const [j, b] of sections.entries()) {
    const a = sections[j - 1];
    if (!a) continue;
    for (const [i, p] of a.entries()) {
      const q = a[(i + 1) % 4],
        r = b[(i + 1) % 4],
        s = b[i];
      if (!q || !r || !s) throw new RangeError("Missing fin stock");
      m.face(
        j === 1 ? "slate" : i === 1 || i === 3 ? "dusk" : "ash",
        [q[2] - p[2], 0, p[0] - q[0]],
        p,
        q,
        r,
        s,
      );
    }
  }
  pod(
    m,
    0,
    [
      [-254, -99, 7, 4, "ash"],
      [-248, -99, 12, 7, "slate"],
      [-243, -99, 13, 8, "shell"],
      [-211, -100, 13, 8, "ash"],
      [-201, -99, 9, 6, "steel"],
      [-198, -99, 5, 3, "slate"],
    ],
    n,
    0.53,
  );
  m.box("steel", [-8, -109.9, -234], [8, -106, -213]);
  m.tile("trench", -110.0, -7, 7, -232, -214);
  if (m.level === 2) return;
  for (const s of [-1, 1]) {
    const panel = (p: Paint, x: number, z: number, w: number) => {
      m.face(
        p,
        [s, 0, 0],
        [s * x, -54, z],
        [s * x, -54, z + w],
        [s * 6.65, -86, -231 + w * 0.26],
        [s * 6.65, -86, -231],
      );
    };
    panel("slate", 10.12, -282, 33);
    panel("steel", 10.25, -275, 13);
    for (let i = 0; i < 8; i++) {
      const z = 133 + 26 * i;
      const x = s * (i === 0 || i === 7 ? 23 : 33);
      const y = -49 - 9 * Math.sin((Math.PI * i) / 7);
      m.box("slate", [x - 1.2, y, z], [x + 1.2, -33, z + 1.4]);
    }
  }
  aerial(m, 0, 175, -55, -25, 0.9);
  aerial(m, 0, 306, -59, -11, 0.79);
}
