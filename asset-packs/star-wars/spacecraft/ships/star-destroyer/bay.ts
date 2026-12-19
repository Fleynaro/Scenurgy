import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, up } from "../cruiser/mesh";
import { sample } from "../../shared/paint";
import { doorEdge, hangar, shuttle, skin } from "./layout";
import type { ImperialMesh } from "./mesh";
import type { Paint } from "./materials";
import { cutHangarWall, hangarCollar } from "./hangar-bulkhead";

/** @param m - Lower-hull pass. @param mouth - Actual cutout in the longitudinal drawing.
 * The side walls start at the armour plane. Split both end walls at the keel
 * because the underside has two different normals. Across the opening all
 * normals face the hollow space so the interior is visible from below.
 */
function recess(m: ImperialMesh, mouth: typeof hangar | typeof shuttle) {
  const { aft: a, fore: b, half: w, ceiling: h } = mouth;
  const main = mouth === hangar;
  m.use(main ? "bay" : "forwardBay");
  for (const side of [-1, 1]) {
    const x = side * w;
    m.face("steel", [-side, 0, 0], [x, -skin(x, a), a], [x, -skin(x, b), b], [x, h, b], [x, h, a]);
    for (const z of [a, b]) {
      if (main && z === a && m.refit) {
        cutHangarWall(m, side);
        continue;
      }
      m.face(
        "dark",
        z === a ? bow : aft,
        [0, -skin(0, z), z],
        [x, -skin(x, z), z],
        [x, h, z],
        [0, h, z],
      );
    }
  }
  if (main) m.use("bayRoof");
  m.face("void", down, [-w, h, a], [w, h, a], [w, h, b], [-w, h, b]);
}

/** @param m - Current fabrication pass. @param side - Sign of X.
 * The leaves telescope under a fixed 5 m wide jamb. All vertices follow
 * the hull slope, so changing travel keeps the centre seam flush.
 */
function shutter(m: ImperialMesh, side: number) {
  m.use(side < 0 ? "portDoor" : "starboardDoor");
  const from = doorEdge(m.params.hangarOpen),
    to = hangar.half + 5;
  const p = (x: number, z: number, rise = 0): Vec3 => [side * x, -skin(x, z) - 1.5 - rise, z];
  const a = hangar.aft,
    b = hangar.fore;
  m.face("ash", down, p(from, a), p(to, a), p(to, b), p(from, b));
  m.face("steel", up, p(from, a, -3), p(to, a, -3), p(to, b, -3), p(from, b, -3));
  for (const x of [from, to]) {
    m.face("steel", [x === from ? -side : side, 0, 0], p(x, a), p(x, b), p(x, b, -3), p(x, a, -3));
  }
  for (const z of [a, b])
    m.face("dark", z === a ? aft : bow, p(from, z), p(to, z), p(to, z, -3), p(from, z, -3));
  // A continuous dark seal and transverse courses make the swept edge
  // legible at partial opening. Leave room for the final guide flange.
  m.face(
    "dark",
    down,
    p(from, a, 0.3),
    p(from + 1.8, a, 0.3),
    p(from + 1.8, b, 0.3),
    p(from, b, 0.3),
  );
  const n = m.level === 0 ? 13 : 5;
  for (let i = 0; i < n; i++) {
    const z = a + ((b - a) * i) / n,
      stop = a + ((b - a) * (i + 1)) / n;
    m.face(
      i % 3 === 0 ? "pearl" : "plate",
      down,
      p(from + 2.5, z + 1, 0.21),
      p(to - 1, z + 1, 0.21),
      p(to - 1, stop - 1, 0.21),
      p(from + 2.5, stop - 1, 0.21),
    );
  }
}

/** @param m - Interior lining pass. @param side - Sign of X.
 * The view along the keel exposes the end bulkheads behind the floodlights.
 * A recessed cargo panel and horizontal lintels on each end give that wall
 * depth. Stop clear of the highest edge of the door sweep at the fore end.
 */
function bulkheads(m: ImperialMesh, side: number) {
  m.use("bay");
  for (const z of [hangar.aft, hangar.fore]) {
    if (z === hangar.aft && m.refit) {
      hangarCollar(m, side);
      continue;
    }
    const inward = z === hangar.aft ? 1 : -1;
    const centre = side * 35;
    m.block("steel", [centre, -9, z + inward], [70, 48, 2]);
    m.block("dark", [side * 16, -14, z + 2.6 * inward], [32, 32, 1.4]);
    if (m.level === 2) continue;
    // Four slim service ledges frame a darker central opening.
    for (const y of [-28, -18, -6, 6])
      m.block(y === 6 ? "plate" : "slate", [side * 51, y, z + inward * 3], [38, 3, 4]);
    m.block("ash", [side * 32, -11, z + 4 * inward], [3, 39, 6]);
    if (m.level === 1) continue;
    for (let j = 0; j < 5; j++) {
      const y = -27 + 5.6 * j;
      m.block("steel", [side * 15.6, y, z + inward * 3.5], [30, 3.7, 1.4]);
    }
    // Tapered corner brackets close the void between the wall and side rail.
    const x = side * 73,
      tip = side * 48,
      q = z + inward * 6;
    m.face(
      "pearl",
      down,
      [tip, -30, q],
      [x, -32, q],
      [x, -32, q + inward * 21],
      [tip, -30, q + inward * 5],
    );
  }
}

/** @param m - Bay job. @param seed - Stable addresses for crane housings and conduits.
 * The reference shows a deep, dark roof between two rows of white light banks.
 * Keep a clear central shaft so an upward ray can reach the ceiling.
 */
export function bay(m: ImperialMesh, seed: number) {
  recess(m, hangar);
  recess(m, shuttle);
  const { aft: a, fore: b, half: w, ceiling: h } = hangar;
  const n = m.level === 0 ? 12 : m.level === 1 ? 8 : 4;
  const step = (b - a) / n;
  for (const side of [-1, 1]) {
    shutter(m, side);
    bulkheads(m, side);
    const gantry = side < 0 ? "portGantry" : "starboardGantry",
      lamps = side < 0 ? "portLamps" : "starboardLamps";
    m.use(gantry);
    // Full-length carriers, mounted inside the walls 22 m above the
    // nominal keel. Shutters travel below these suspended trusses.
    m.block("slate", [side * (w - 7), -21, (a + b) / 2], [14, 9, b - a]);
    m.block("ash", [side * (w - 14), -17, (a + b) / 2], [4, 6, b - a]);
    for (let i = 0; i < n; i++) {
      const z = a + (i + 0.5) * step;
      m.use(gantry);
      m.block("steel", [side * (w - 5), 0, z], [10, 39, step * 0.26]);
      m.block("pearl", [side * (w - 10), -26, z], [21, 9, step * 0.72]);
      if (m.level === 0) {
        // A thin inner lip and a notched backplate catch light beside the
        // white lens, clear of both the swept doors and the axial berth.
        m.block("slate", [side * 54, -26, z], [3, 12, step * 0.56]);
        m.block("ash", [side * 64, -30, z], [18, 2, step * 0.55]);
      }
      m.use(lamps);
      m.block("window", [side * (w - 12), -31, z], [14, 2.4, step * 0.42]);
      if (m.level === 2) continue;
      m.use("bayRoof");
      // Vary the suspended machinery within a repeatable service grid.
      // Crossbeams sit below the ceiling and stop at the lamp carriers.
      m.block("slate", [side * 31, h - 4, z - step * 0.45], [62, 8, 2]);
      for (let k = 0; k < (m.level === 0 ? 5 : 2); k++) {
        // Break up the checkerboard by moving each rack within its lane.
        // Width stays under the 11 m pitch. The central 2 m stays clear
        // at all scales, including the cross-section through the dock port.
        const r = sample(seed, 3100000 + i * 24 + k);
        const offset = sample(seed, 3100010 + i * 24 + k);
        const span = step * (0.21 + 0.57 * r);
        m.block(
          offset < 0.13 ? "ash" : r < 0.6 ? "steel" : "dark",
          [side * (6 + 11 * k), h - 5, z + (step - span) * (offset - 0.5) * 0.78],
          [4 + 6 * offset, 10 + 9 * r, span],
        );
      }
    }
    if (m.level < 2) {
      // The raised central service spine is interrupted around the dock.
      // Two full-length conduits frame its outer edges.
      m.use("bayRoof");
      for (const x of [13, 44]) m.block("slate", [side * x, 6, (a + b) / 2], [2, 5, b - a]);
      for (const z of [a + 62, b - 62]) m.block("plate", [side * 4, 5, z], [8, 6, 119]);
    }
    m.use("forwardBay");
    m.block("slate", [side * 26, -16, 363], [10, 14, 114]);
    for (let i = 0; i < 5; i++) m.block("window", [side * 24, -24, 316 + i * 23], [5, 2, 11]);
  }
}

/** @param m - Underbody pass. The broad dome joins the sloped underside
 * through a flared skirt. Radii and Y stations approximate the forward
 * reference's low arc. Avoid two coincident vertices at the lower pole.
 */
export function bulb(m: ImperialMesh) {
  const segments = m.level === 0 ? 56 : m.level === 1 ? 32 : 16;
  // Each ring lists radius, height and the finish toward the next ring.
  const rings: readonly (readonly [number, number, Paint])[] = [
    [132, -49, "plate"],
    [118, -80, "ash"],
    [113, -85, "slate"],
    [111, -88, "pearl"],
    [99, -90, "ash"],
    [97, -94, "plate"],
    [84, -109, "pearl"],
    [61, -121, "plate"],
    [35, -127, "ash"],
    [16, -129, "slate"],
    [0, -129, "dark"],
  ];
  const point = (r: number, y: number, i: number): Vec3 => [
    r * Math.cos((i * 2 * Math.PI) / segments),
    y,
    -388 + r * Math.sin((i * 2 * Math.PI) / segments),
  ];
  for (const [j, [r, y, coat]] of rings.entries()) {
    const next = rings[j + 1];
    if (!next) break;
    m.use(j < 5 ? "collar" : "bulb");
    for (let i = 0; i < segments; i++) {
      const a = point(r, y, i),
        b = point(r, y, i + 1),
        c = point(next[0], next[1], i + 1);
      m.face(
        i % 7 === 0 && j < 7 ? "ash" : coat,
        down,
        a,
        b,
        c,
        next[0] === 0 ? undefined : point(next[0], next[1], i),
      );
    }
  }
}
