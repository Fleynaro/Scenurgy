import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, up } from "../cruiser/mesh";
import { sample } from "../../shared/paint";
import type { ImperialMesh } from "./mesh";
import type { Paint } from "./materials";
import { beam, skin, stern, nose, hangar, shuttle } from "./layout";

/** A facet occupies a single quadrant of the diamond. All points on that
 * quadrant lie in the same plane, so an inset can follow it exactly without
 * interpolating normals across the keel.
 * @param m - Selected plating pass. @param side - Negative on the port side.
 * @param face - Positive on the dorsal half. @param seed - Stable plate pattern.
 */
function quadrant(m: ImperialMesh, side: number, face: number, seed: number) {
  const normal = face > 0 ? up : down;
  const owner =
    side < 0
      ? face > 0
        ? "portDeck"
        : "portBelly"
      : face > 0
        ? "starboardDeck"
        : "starboardBelly";
  const panels = side < 0 ? "portPlates" : "starboardPlates";
  // A plate point is offset vertically by a few decimetres. Even at half
  // scale this exceeds depth quantisation without opening a visible gap.
  const p = (x: number, z: number, rise = 0): Vec3 => [side * x, face * (skin(x, z) + rise), z];
  const strip = (coat: Paint, x0: number, x1: number, a: number, b: number, lift: number) => {
    m.face(coat, normal, p(x0, a, lift), p(x1, a, lift), p(x1, b, lift), p(x0, b, lift));
  };
  // These exact shared stations let the hangar walls meet the bottom plating.
  // They also break up the transverse panel rows at the two forward recesses.
  const stops = [stern, hangar.aft, hangar.fore, shuttle.aft, shuttle.fore, nose];
  for (let j = 1; j < stops.length; j++) {
    const start = stops[j - 1] ?? 0,
      end = stops[j] ?? 0;
    const inset =
      face > 0 ? 0 : start === hangar.aft ? hangar.half : start === shuttle.aft ? shuttle.half : 0;
    // Density changes secondary cladding only. Put fewer courses on the
    // distant hull without changing the mouth, silhouette or slope.
    const rows = Math.ceil((end - start) / (m.level === 0 ? 54 : m.level === 1 ? 108 : 280));
    for (let i = 0; i < rows; i++) {
      const z0 = start + ((end - start) * i) / rows,
        z1 = start + ((end - start) * (i + 1)) / rows;
      const cols = Math.max(
        1,
        Math.ceil((beam(z1) - inset) / (m.level === 0 ? 53 : m.level === 1 ? 105 : 220)),
      );
      for (let k = 0; k < cols; k++) {
        // The outer edge sweeps inward toward the bow. Using the same lateral
        // *fraction* at each end on a row makes neighbours share exact vertices.
        const x = (u: number, z: number) => inset + ((beam(z) - inset) * (k + u)) / cols;
        const key =
          1000000 +
          (face < 0 ? 300000 : 0) +
          (side < 0 ? 150000 : 0) +
          j * 24000 +
          i * 640 +
          k * 48;
        const r = (n: number) => sample(seed, key + n);
        const tone = r(0);
        m.use(owner);
        m.face(
          tone < 0.075 ? "ash" : tone < 0.35 ? "pearl" : "plate",
          normal,
          p(x(0, z0), z0),
          p(x(1, z0), z0),
          p(x(1, z1), z1),
          p(x(0, z1), z1),
        );
        if (m.level === 2) continue;
        // Interrupted expansion joints suggest individual prefabricated plates.
        // A continuous black grid would make the wedge resemble graph paper.
        if (r(1) < 0.56) {
          // Follow the sweep at both ends so even a fine seam near the tip
          // cannot protrude through the hull edge as the ship narrows.
          const stop = z0 + 0.85;
          m.face(
            "ash",
            normal,
            p(x(0.02, z0), z0, 0.22),
            p(x(0.98, z0), z0, 0.22),
            p(x(0.98, stop), stop, 0.22),
            p(x(0.02, stop), stop, 0.22),
          );
        } else if (m.level === 0) {
          m.face(
            "ash",
            normal,
            p(x(0.01, z0), z0, 0.24),
            p(x(0.027, z0), z0, 0.24),
            p(x(0.027, z1), z1, 0.24),
            p(x(0.01, z1), z1, 0.24),
          );
        }
        if (r(3) * 100 >= m.params.panelDensity || z1 > 738) continue;
        if (face > 0) m.use(panels);
        // Each site gets its own random stream. Panel omissions can never
        // advance the sequence of another deck or move an aperture.
        // Each of the 552 eligible near sites can spend at most 12 triangles
        // (four two-triangle covers and one four-triangle raised rim). Keeping
        // this bound local avoids cutting off the last side of a dense hull.
        // Transfer two small cover sites per tile into the continuous edge
        // and ventral relief in the close inspection edition.
        const count = m.level === 0 ? (m.refit ? 1 : 3) + Math.floor(2 * r(4)) : 1;
        const raised = Math.floor(r(40) * count);
        for (let n = 0; n < count; n++) {
          const q = 5 + n * 6;
          const a = z0 + (z1 - z0) * (0.07 + 0.6 * r(q));
          const b = a + (z1 - z0) * (0.04 + 0.21 * r(q + 1));
          const u = 0.06 + 0.59 * r(q + 2);
          const left = x(u, b),
            right = x(u + 0.04 + 0.26 * r(q + 3), b);
          const height = 0.48 + 0.14 * n;
          strip(
            r(q + 4) < 0.24 ? "chalk" : r(q + 4) < 0.73 ? "ash" : "pearl",
            left,
            right,
            a,
            b,
            height,
          );
          if (m.level === 0 && n === raised) {
            // A raised coaming casts a fine shadow along the maintenance hatch.
            m.face("slate", aft, p(left, a), p(right, a), p(right, a, height), p(left, a, height));
            strip("slate", left, right, a, a + 0.77, height + 0.16);
          }
        }
      }
    }
  }
  m.refit?.strakes(m, side, face, seed);
  // The longitudinal ridge and the four pairs of hatch covers remain when
  // optional detail is disabled. The keel stops before the narrow tip.
  if (face > 0) {
    m.use("hull");
    m.face("pearl", up, p(0, -160, 6), p(14, -160), p(3, 734), p(0, 734, 1.5));
    m.use(panels);
    for (const z of [12, 170, 335, 512]) {
      const x = beam(z) * 0.36;
      strip("ash", x, x + 12, z, z + 36, 0.75);
      strip("pearl", x + 1, x + 10, z + 2, z + 31, 1.16);
      if (m.level === 0)
        for (let k = 0; k < 6; k++)
          strip("slate", x + 2, x + 9, z + 5 + 4 * k, z + 6 + 4 * k, 1.48);
    }
  }
}

/** @param m - Mesh with the current light assignment. @param side - Port or starboard sign.
 * @param seed - Window, rib and equipment addresses. The dark belt lies well
 * behind two projecting flanges, following the perspective bow reference.
 */
function belt(m: ImperialMesh, side: number, seed: number) {
  const wall = side < 0 ? "portTrench" : "starboardTrench",
    rail = side < 0 ? "portRail" : "starboardRail",
    ribs = side < 0 ? "portRibs" : "starboardRibs",
    windows = side < 0 ? "portWindows" : "starboardWindows";
  const out: Vec3 = [side, 0, 0];
  // Shrink the recess at the cap so opposite trench walls never cross.
  const point = (z: number, y: number, depth: number): Vec3 => [
    side * (beam(z) - depth * Math.min(1, (nose - z + 18) / 90)),
    y,
    z,
  ];
  const tile = (coat: Paint, a: number, b: number, lo: number, hi: number, d: number) => {
    m.face(coat, out, point(a, lo, d), point(b, lo, d), point(b, hi, d), point(a, hi, d));
  };
  // Depth changes slope 72 m before the cap. Split the profile there so
  // the windows lie exactly on the wall at both large and small scales.
  for (const [a, b] of [
    [stern, 728],
    [728, nose],
  ] as const) {
    m.use(wall);
    tile("dark", a, b, -10, 10, 10);
    m.use(rail);
    for (const sign of [-1, 1]) {
      const y = 10 * sign;
      const outer = (z: number) => point(z, sign * skin(beam(z), z), 0);
      m.face("plate", out, point(a, y, 0), point(b, y, 0), outer(b), outer(a));
      m.face(
        "slate",
        sign > 0 ? down : up,
        point(a, y, 0),
        point(a, y, 10),
        point(b, y, 10),
        point(b, y, 0),
      );
    }
  }
  if (m.refit) {
    m.refit.railWorks(m, side, seed, point);
    return;
  }
  // Segment count falls by roughly half per LOD. The large frames span
  // the whole recess while the little blocks nest between the two lips.
  // Use an even count so one frame in each pair carries a lighter load
  // of protruding boxes. Continue framing right up to the narrow bow cap.
  const bays = m.level === 0 ? 84 : m.level === 1 ? 42 : 18;
  for (let i = 0; i < bays; i++) {
    const pitch = (nose - stern) / bays,
      z = stern + i * pitch;
    const r = (k: number) => sample(seed, 2000000 + (side < 0 ? 10000 : 0) + i * 64 + k);
    m.use(ribs);
    const block = (coat: Paint, a: number, b: number, lo: number, hi: number, d: number) => {
      tile(coat, a, b, lo, hi, d);
      if (m.level === 2) return;
      // A rib has real depth and casts a shadow under the upper flange.
      m.face("steel", bow, point(b, lo, d), point(b, hi, d), point(b, hi, 10), point(b, lo, 10));
      m.face("steel", aft, point(a, lo, d), point(a, hi, d), point(a, hi, 10), point(a, lo, 10));
      // A full-height frame meets the inner faces of both flanges.
      // Leaving off its two hidden end caps removes coplanar surfaces.
      if (lo === -10 && hi === 10) return;
      for (const y of [lo, hi])
        m.face(
          "slate",
          y === lo ? down : up,
          point(a, y, d),
          point(b, y, d),
          point(b, y, 10),
          point(a, y, 10),
        );
    };
    block(i % 4 === 0 ? "pearl" : "slate", z, z + pitch * 0.13, -10, 10, i % 4 === 0 ? 1 : 4);
    if (m.level < 2) {
      const racks = m.level === 0 ? 2 + (i % 2) : 1;
      for (let j = 0; j < racks; j++) {
        const a = z + pitch * (0.16 + 0.31 * r(j)),
          y = -9 + j * 6;
        block(
          r(j + 4) < 0.55 ? "steel" : "ash",
          a,
          a + pitch * (0.12 + 0.38 * r(j + 9)),
          y,
          y + 2 + 3 * r(13 + j),
          4 + r(j + 18) * 5,
        );
      }
      if (i % 3 === 0) tile("ash", z, z + 0.77 * pitch, 10.45, 12.6, -0.22);
    }
    m.use(windows);
    const lights = m.level === 0 ? 5 : 2;
    for (let j = 0; j < lights; j++) {
      const a = z + pitch * (0.19 + 0.15 * j),
        y = -6 + 3 * Math.floor(r(24 + j) * 5);
      tile(i % 19 === 0 && j === 0 ? "red" : "window", a, a + pitch * 0.063, y, y + 1.18, 3.72);
    }
  }
}

/** @param m - Hull job. @param seed - Stable plate site key.
 * The closed front cap and the transom join the four sloped planes. The
 * recesses in the lower pair are filled only by the dedicated hangar job.
 */
export function hull(m: ImperialMesh, seed: number) {
  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) quadrant(m, side, face, seed);
    belt(m, side, seed);
    for (const z of [nose, stern]) {
      const rear = z === stern;
      m.use(rear ? "transom" : "hull");
      const width = beam(z),
        edge = skin(width, z),
        mid = skin(0, z);
      m.face(
        rear ? "steel" : "ash",
        rear ? aft : bow,
        [0, -mid, z],
        [side * width, -edge, z],
        [side * width, edge, z],
        [0, mid, z],
      );
    }
  }
}
