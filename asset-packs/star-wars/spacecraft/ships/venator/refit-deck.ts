import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, out, up } from "../cruiser/mesh";
import { bulkheads } from "./decks";
import { frames, section } from "./loft";
import { venatorDatums, venatorSockets } from "./mounts";
import type { RefitSkin } from "./refit-skin";
import { sample } from "./skin";
import type { Paint } from "./skin";

const [, floorY, midZ] = venatorDatums.main;
const { depth, clearWidth, height } = venatorSockets.main;
export const well = {
  back: midZ - depth / 2,
  front: midZ + depth / 2,
  lip: clearWidth / 2,
  top: floorY + height,
};

// Split the original taper at the *actual* nose of the flight room. Beyond
// it a fixed enamel cap continues the stripe, not an unoccupied shaft.
export const upperStations = [...frames.map((f) => f[0]), well.front].sort((a, b) => a - b);

/** @param opening - Continuous percentage, never rounded to slider steps.
 * @returns Centreline distance to either moving edge. The transverse
 * envelope stays constant down the entire hangar, even as the hull tapers.
 */
export const leafEdge = (opening: number) => (well.lip * opening) / 100;

/** @param z - Longitudinal drawing station. @returns Outboard cassette edge.
 * Leave a metre of track cover outside the rolled shutter at every station. */
export const roller = (z: number) => section(z)[1] - 1;

/** @param m - Open-top deck assembly. Long edges meet the matching room shaft
 * exactly at the top of the galleries. Omit the lower sleeve and floor in
 * fitted builds, or they would hide the actual room walls and pedestrian exit.
 */
export function upperHull(m: RefitSkin) {
  const base = m.fitted ? well.top : floorY;
  // Recess the lining rather than stealing launch clearance with applied
  // guides. The lower lip of the fitted room remains the limiting section.
  const lining = well.lip + 0.3;
  for (const [i, z] of upperStations.entries()) {
    const f = upperStations[i + 1];
    if (f === undefined) break;
    const [, x, , y] = section(z),
      [, w, , h] = section(f);
    if (z < well.back || z >= well.front) {
      if (z >= well.front && z < 492) {
        // The fore cap is a continuous metal surface. Partition the material
        // at the track instead of stacking nearly coincident enamel decals.
        const u = x - 1,
          v = w - 1;
        m.face("stripe", up, [-u, y, z], [u, y, z], [v, h, f], [-v, h, f]);
        for (const s of [-1, 1])
          m.face("ash", up, [s * u, y, z], [s * x, y, z], [s * w, h, f], [s * v, h, f]);
      } else {
        m.face("shell", up, [-x, y, z], [x, y, z], [w, h, f], [-w, h, f]);
      }
      continue;
    }
    for (const s of [-1, 1]) {
      const u = s * lining;
      m.face("steel", up, [u, y, z], [s * x, y, z], [s * w, h, f], [u, h, f]);
      m.face("trench", [-s, 0, 0], [u, base, z], [u, base, f], [u, h, f], [u, y, z]);
      if (m.level === 2) continue;
      // The clerestory has deep plate joints and separate thin powered guide
      // strips. Neither strip alters the base colour of the surrounding steel.
      const n = Math.ceil((f - z) / (m.level === 0 ? 14 : 34));
      for (let j = 0; j < n; j++) {
        const a = z + ((f - z) * (j + 0.035)) / n,
          b = z + ((f - z) * (j + 0.965)) / n;
        const frame = (paint: Paint, low: number, high: number, inset: number) => {
          const pt = (station: number, t: number): Vec3 => [
            u - s * inset,
            well.top + (section(station)[3] - well.top) * t,
            station,
          ];
          m.face(paint, [-s, 0, 0], pt(a, low), pt(b, low), pt(b, high), pt(a, high));
        };
        frame(j % 3 === 1 ? "slate" : "steel", 0.06, 0.77, 0.06);
        frame("window", 0.82, 0.87, 0.09);
        if (m.level === 0) {
          frame("carbon", 0.31, 0.54, 0.095);
          frame("ash", 0.12, 0.16, 0.11);
        }
      }
    }
  }
  for (const z of [well.back, well.front]) {
    const y = section(z)[3],
      w = lining;
    m.face(
      "steel",
      z === well.back ? bow : aft,
      [-w, base, z],
      [w, base, z],
      [w, y, z],
      [-w, y, z],
    );
  }
  if (!m.fitted) {
    m.tile("trench", floorY, -lining, lining, well.back, well.front, up);
    for (const x of [-16, -1, 1, 16])
      m.tile(
        Math.abs(x) === 1 ? "gold" : "slate",
        floorY + 0.05,
        x - 0.18,
        x + 0.18,
        well.back,
        well.front,
        up,
      );
    if (m.level < 2) {
      for (let j = 0; j < 16; j++) {
        const z = well.back + 8 + j * 24;
        for (const s of [-1, 1]) {
          const x = s * lining;
          m.face(
            "steel",
            [-s, 0, 0],
            [x - 0.2 * s, floorY, z],
            [x - 0.2 * s, floorY, z + 19],
            [x - 0.2 * s, 10, z + 19],
            [x - 0.2 * s, 10, z],
          );
          m.face(
            "window",
            [-s, 0, 0],
            [x - 0.25 * s, 11, z],
            [x - 0.25 * s, 11, z + 19],
            [x - 0.25 * s, 11.6, z + 19],
            [x - 0.25 * s, 11.6, z],
          );
        }
      }
    }
  }
  bulkheads(m);
}

/** @param m - Hangar assembly. @param seed - Stable enamel variation.
 * Two independent roller cassettes conceal the stored portion of each
 * leaf. At 100% a narrow ribbed shell remains outside the clear envelope.
 * Every plate follows the same station boundaries as the track below it.
 */
export function shutters(m: RefitSkin, seed: number) {
  const edge = leafEdge(m.params.bayOpening);
  for (const s of [-1, 1]) {
    const point = (z: number, u: number, offset: number): Vec3 => [
      s * (edge + u * (roller(z) - edge)),
      section(z)[3] + offset,
      z,
    ];
    const strip = (
      finish: Paint,
      a: number,
      b: number,
      low: number,
      high: number,
      lift: number,
    ) => {
      m.face(
        finish,
        up,
        point(a, low, lift),
        point(a, high, lift),
        point(b, high, lift),
        point(b, low, lift),
      );
    };
    for (const [i, z] of upperStations.entries()) {
      const f = upperStations[i + 1];
      if (f === undefined || z < well.back || z >= well.front) continue;
      // Rails are permanent. The label split between moving doors, guides
      // and individual banks of stiffeners is independent of paint and LOD.
      m.use(s < 0 ? "portGallery" : "starboardGallery");
      const rail = (a: number, offset: number, lift: number): Vec3 => [
        s * (roller(a) + offset),
        section(a)[3] + lift,
        a,
      ];
      // Split each material interval in the skin itself. A separate
      // centimetre-thick strip flickers when viewed from a kilometre away.
      for (const [lo, hi] of [
        [0, 0.28],
        [0.72, 1],
      ] as const)
        m.face("ash", up, rail(z, lo, 4), rail(z, hi, 4), rail(f, hi, 4), rail(f, lo, 4));
      m.face("slate", [s, 0, 0], rail(z, 1, 0), rail(z, 1, 4), rail(f, 1, 4), rail(f, 1, 0));
      m.use("hangar");
      m.face("steel", up, rail(z, 0.28, 4), rail(z, 0.72, 4), rail(f, 0.72, 4), rail(f, 0.28, 4));
      m.use(s < 0 ? "portLeaf" : "starboardLeaf");
      // A fixed-width locking edge remains visible at full travel, while
      // the wider body of the leaf retracts into the outboard cassette.
      const rim = (station: number): Vec3 => [s * (edge + 0.52), section(station)[3] + 4, station];
      m.face("steel", up, point(z, 0, 4), rim(z), rim(f), point(f, 0, 4));
      m.face("stripe", up, rim(z), point(z, 1, 4), point(f, 1, 4), rim(f));
      m.face("steel", down, point(z, 0, 0), point(z, 1, 0), point(f, 1, 0), point(f, 0, 0));
      if (edge > 0)
        m.face("slate", [-s, 0, 0], point(z, 0, 0), point(f, 0, 0), point(f, 0, 4), point(z, 0, 4));
      // Four pairs of service hatches ride on the slider body,
      // following both the centre seam and the sloping leading deck.
      if (m.level < 2 && f - z > 48) {
        const from = z + (f - z) * 0.33,
          to = from + 8;
        const top = (u: number, t: number) => point(t, u, 5.25);
        strip("steel", from, to, 0.07, 0.31, 5.25);
        for (const u of [0.07, 0.31])
          m.face(
            "slate",
            [s * (u < 0.1 ? -1 : 1), 0, 0],
            point(from, u, 4),
            point(to, u, 4),
            top(u, to),
            top(u, from),
          );
        for (const t of [from, to])
          m.face(
            "ash",
            t === from ? aft : bow,
            point(t, 0.07, 4),
            point(t, 0.31, 4),
            top(0.31, t),
            top(0.07, t),
          );
        if (m.level === 0) strip("pale", from + 1.4, to - 1.4, 0.09, 0.28, 5.75);
      }
    }
    m.use("hangar");
    for (const z of [well.back, well.front]) {
      const normal = z === well.back ? aft : bow;
      m.face("stripe", normal, point(z, 0, 0), point(z, 1, 0), point(z, 1, 4), point(z, 0, 4));
      // Close the stationary ends under the moving panels as well as the
      // rail ends; no face is placed across the open longitudinal shaft.
      const x = s * roller(z),
        y = section(z)[3];
      m.face("ash", normal, [x, y, z], [x + s, y, z], [x + s, y + 4, z], [x, y + 4, z]);
    }
    m.use(s < 0 ? "portRibs" : "starboardRibs");
    const n = m.params.doorRibs;
    // Clip each short ridge to its parent loft, avoiding floating strips at
    // the two changes of slope near the middle of the foredeck.
    for (let j = 0; j < n; j++) {
      const a = well.back + ((j + 0.38) * depth) / n,
        b = a + 1.3;
      const finish = sample(seed, j) * 100 < m.params.panelDensity ? "faded" : "stripe";
      let start = a;
      for (const end of upperStations) {
        if (end <= start || start >= b) continue;
        const stop = Math.min(end, b);
        strip(finish, start, stop, 0.035, 0.977, 4.4);
        if (m.level === 0) {
          for (const station of [start, stop])
            m.face(
              "stripe",
              station === start ? aft : bow,
              point(station, 0.035, 4),
              point(station, 0.977, 4),
              point(station, 0.977, 4.4),
              point(station, 0.035, 4.4),
            );
          for (const u of [0.035, 0.977])
            m.face(
              "stripe",
              [s * (u < 0.5 ? -1 : 1), 0, 0],
              point(start, u, 4),
              point(stop, u, 4),
              point(stop, u, 4.4),
              point(start, u, 4.4),
            );
          strip(j % 4 === 0 ? "steel" : "slate", start, stop, 0.74, 0.81, 4.46);
          strip("ash", start, stop, 0.76, 0.79, 4.52);
        }
        start = stop;
      }
    }
  }
}

/** @param m - Starboard shoulder, replacing the twin solid "window" panels.
 * Outside the fitted opening the steel skin is always present. The inner
 * module owns its own chamfered jambs; a distant or empty ship substitutes
 * a recessed shutter so that no line of sight leads into the hollow mesh.
 */
export function waist(m: RefitSkin) {
  m.use("waistFrame");
  const [cx, floor, z] = venatorDatums.aft;
  const { depth: run, clearWidth, clearHeight } = venatorSockets.aft;
  const x = cx + run / 2,
    left = z - clearWidth / 2,
    right = z + clearWidth / 2,
    head = floor + clearHeight;
  // At these parallel waist rails the wing edge is 14 metres high, with a
  // 73% inset belt. This is exactly the edge created by plateWing.
  const lip = section(z)[4] * 0.73;
  const panel = (paint: Paint, x0: number, a: number, b: number, y0: number, y1: number) => {
    m.face(paint, out, [x0, y0, a], [x0, y0, b], [x0, y1, b], [x0, y1, a]);
  };
  panel("steel", x, -157, left, -lip, lip);
  panel("steel", x, right, -81, -lip, lip);
  panel("ash", x, left, right, head, lip);
  panel("ash", x, left, right, -lip, floor);
  for (const s of [-1, 1]) {
    const a = s < 0 ? left - 2 : right;
    m.box("slate", [x, floor, a], [x + 1.6, head, a + 2]);
    if (m.level === 2) continue;
    for (let j = 0; j < 6; j++) {
      const y = floor + 0.4 + j * 2.94;
      const start = s < 0 ? left - 13 : right + 3;
      m.box(j % 3 === 1 ? "steel" : "ash", [x, y, start], [x + 1.1, y + 2.3, start + 10]);
      panel(j % 2 === 0 ? "trench" : "slate", x + 1.15, start + 1, start + 8, y + 0.4, y + 1.9);
      if (m.level === 0)
        panel(
          j % 3 === 1 ? "window" : "steel",
          x + 1.2,
          start + 1.4,
          start + 3.6,
          y + 0.8,
          y + 1.2,
        );
    }
  }
  if (m.fitted) return;
  panel("trench", x, left, right, floor, head);
  for (const y of [floor + 0.28, head - 0.58])
    panel("window", x + 0.07, left + 0.2, right - 0.2, y, y + 0.3);
  if (m.level < 2)
    for (let j = 0; j < 12; j++) {
      const z0 = left + j * 4;
      panel(j % 4 === 1 ? "carbon" : "steel", x + 0.05, z0 + 0.1, z0 + 3.9, floor + 1, head - 1);
    }
}
