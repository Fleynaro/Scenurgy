import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, up } from "../cruiser/mesh";
import { bulkheads } from "./decks";
import { frames, section } from "./loft";
import { dorsalFrame } from "./refit-profile";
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
    // The central sheet and wing must share the same cut at each station.
    const [, x, , y] = dorsalFrame(section(z)),
      [, w, , h] = dorsalFrame(section(f));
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

/** Both rails taper, but the roller axis must be straight. The narrowest
 * station of the launch well has 24.33 m of track on each side. Putting
 * the take-up drum at 23.8 m leaves a covered bay even at that station.
 * The rigid 2.4 m lock shoe stays on the exposed side at full travel,
 * leaving 1.4 m of roll in view (no collapsed triangles or zero scale).
 * All values in reference metres; the ship writer applies beam and length. */
export const takeUp = { drum: 23.8, shoe: 2.4 } as const;

/** @param m - Hangar assembly. @param seed - Stable enamel variation.
 * Two independent roller cassettes conceal the stored portion of each
 * leaf. At 100% a narrow ribbed shell remains outside the clear envelope.
 * Every plate follows the same station boundaries as the track below it.
 */
export function shutters(m: RefitSkin, seed: number) {
  const edge = leafEdge(m.params.bayOpening);
  for (const s of [-1, 1]) {
    const knuckle = edge + takeUp.shoe;
    // Use an explicit transverse coordinate to keep both panel ends exactly
    // coincident at a sloped loft station. A real shutter winds up in the
    // housing. The visible band is represented by one retracting span, with
    // separate rigid hardware that never changes its own dimensions.
    const at = (z: number, x: number, lift: number): Vec3 => [s * x, section(z)[3] + lift, z];
    const shoe = (z: number, u: number, lift: number) => at(z, edge + u * takeUp.shoe, lift);
    const point = (z: number, u: number, lift: number) =>
      at(z, knuckle + u * (takeUp.drum - knuckle), lift);
    const strip = (
      finish: Paint,
      a: number,
      b: number,
      low: number,
      high: number,
      lift: number,
      profile = point,
    ) => {
      m.face(
        finish,
        up,
        profile(a, low, lift),
        profile(a, high, lift),
        profile(b, high, lift),
        profile(b, low, lift),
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
      // The cassette fills the *fixed* taper outside the rolling curtain.
      // It must never ride with the door or expose a triangular gap at the bow.
      m.use(s < 0 ? "portGallery" : "starboardGallery");
      const apron = (station: number, lift: number) => at(station, takeUp.drum, lift);
      m.face("stripe", up, apron(z, 4), rail(z, 0, 4), rail(f, 0, 4), apron(f, 4));
      m.face("steel", down, apron(z, 0), rail(z, 0, 0), rail(f, 0, 0), apron(f, 0));

      m.use(s < 0 ? "portRoll" : "starboardRoll");
      strip("stripe", z, f, 0, 1, 4);
      m.face("steel", down, point(z, 0, 0), apron(z, 0), apron(f, 0), point(f, 0, 0));

      m.use(s < 0 ? "portLeaf" : "starboardLeaf");
      // The central seal faces are present even at 0%. Opposite seals meet
      // inside the closed assembly; either can be revealed without a rebuild.
      strip("steel", z, f, 0, 0.52 / takeUp.shoe, 4, shoe);
      strip("stripe", z, f, 0.52 / takeUp.shoe, 1, 4, shoe);
      m.face("steel", down, shoe(z, 0, 0), shoe(z, 1, 0), shoe(f, 1, 0), shoe(f, 0, 0));
      m.face("slate", [-s, 0, 0], shoe(z, 0, 0), shoe(f, 0, 0), shoe(f, 0, 4), shoe(z, 0, 4));
      // Inspection hatches ride on the rigid shoe. Their trim stays the same
      // size while the adjacent soft curtain and transverse ribs retract.
      if (m.level < 2 && f - z > 48) {
        const from = z + (f - z) * 0.33,
          to = from + 8;
        const top = (u: number, t: number) => shoe(t, u, 5.25);
        strip("steel", from, to, 0.28, 0.94, 5.25, shoe);
        for (const u of [0.28, 0.94])
          m.face(
            "slate",
            [s * (u < 0.5 ? -1 : 1), 0, 0],
            shoe(from, u, 4),
            shoe(to, u, 4),
            top(u, to),
            top(u, from),
          );
        for (const t of [from, to])
          m.face(
            "ash",
            t === from ? aft : bow,
            shoe(t, 0.28, 4),
            shoe(t, 0.94, 4),
            top(0.94, t),
            top(0.28, t),
          );
        if (m.level === 0) strip("pale", from + 1.4, to - 1.4, 0.36, 0.86, 5.75, shoe);
      }
    }
    for (const z of [well.back, well.front]) {
      const normal = z === well.back ? aft : bow;
      // Each end cap belongs to its physical section. A single fixed face
      // across the original slider width would remain in mid-air after opening.
      const cap = (paint: Paint, a: number, b: number) => {
        m.face(paint, normal, at(z, a, 0), at(z, b, 0), at(z, b, 4), at(z, a, 4));
      };
      m.use(s < 0 ? "portLeaf" : "starboardLeaf");
      cap("stripe", edge, knuckle);
      m.use(s < 0 ? "portRoll" : "starboardRoll");
      cap("stripe", knuckle, takeUp.drum);
      m.use(s < 0 ? "portGallery" : "starboardGallery");
      cap("stripe", takeUp.drum, roller(z));
      cap("ash", roller(z), roller(z) + 1);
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
