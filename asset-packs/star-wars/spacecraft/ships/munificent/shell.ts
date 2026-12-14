import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down } from "../cruiser/mesh";
import type { AddPart } from "./features";
import type { MunificentParameters } from "./parameters";
import { bend, rows, station } from "./profile";
import type { Station } from "./profile";
import { insignia } from "./markings";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";

/**
 * @param z - Centre of the plate along the hull.
 * @param t - Fractional angle around the curved side.
 * @param tail - Use the short engine-cover scheme.
 * @param wear - Stable local paint variation.
 * @returns Pigment below any narrow seams and the optional crest.
 */
function coating(z: number, t: number, tail: boolean, wear: number): Paint {
  // The long bars wrap around a pair of broader transverse bands at the
  // shoulders. The central light strip is deliberately left clear under the
  // badge. Both liveries follow the same plate boundaries.
  const long = (t > 0.22 && t < 0.345) || (t > 0.61 && t < 0.73);
  const cross = tail
    ? (z >= -279 && z < -257) || (z >= -322 && z < -295)
    : (z >= 11 && z < 33) || (z >= 93 && z < 114);
  const bar = tail ? z >= -295 && z < -181 : z > 11 && z < 302;
  if (!tail && z >= 149 && z <= 158) return "trench";
  if ((cross && (tail || z > 80 || t < 0.83)) || (bar && long))
    return wear < 0.23 ? "faded" : "stripe";
  if (t < 0.047) return "ash";
  return wear < 0.15 ? "dusk" : wear > 0.89 ? "pale" : "shell";
}

/**
 * @param m - Receiving assembly.
 * @param seed - Address namespace for this shell.
 * @param side - Sign of the X coordinates before the writer's own reflection.
 * @param a - Rear station of a bay.
 * @param b - Forward station of this bay.
 * @param start - Angular coordinate at the inboard edge of the site.
 * @param end - Angular coordinate at its outboard edge.
 * @param key - Unique panel index in this build.
 */
function patches(
  m: Skin,
  seed: number,
  side: number,
  a: Station,
  b: Station,
  start: number,
  end: number,
  key: number,
): void {
  // A service panel cannot straddle a fold, the recessed joint or a crest.
  // Keep the seeded sites independent so moving the density slider reveals
  // additional panels without reshuffling the ones that were already present.
  const z = a[0],
    length = b[0] - z;
  if (length < 8 || z > 380 || z < -443 || (z > 149 && z < 232 && end > 0.27 && start < 0.85))
    return;
  // Each family occupies a disjoint block of ten thousand sample IDs.
  // Even the longest leaf uses fewer than 64 rows of 64 reserved entries.
  // Density gates the site first, then a separate draw limits coverage to
  // 40% so maximum density still leaves uninterrupted patches of armour.
  if (sample(seed, key + 10000) * 100 >= m.params.panelDensity) return;
  const chance = sample(seed, key + 20000);
  if (chance > 0.4) return;
  const normal: Vec3 = [side, 1, 0];
  // Work in fractions of the current bay. A 0.41-unit standoff separates
  // the trim from its parent plate without lifting it above the 0.6-unit
  // rolled seams. Both are close-range details and disappear together.
  const point = (u: number, v: number): Vec3 => {
    const p = bend(a, start + (end - start) * v, side, 0.41);
    const q = bend(b, start + (end - start) * v, side, 0.41);
    return [p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1]), z + u * length];
  };
  // Occasional lights are small slits on a continuous surface. They share a
  // single draw with every other powered slit on the same leaf.
  if (chance < 0.023 && start > 0.24 && end < 0.87) {
    for (let i = 0; i < 4; i++) {
      const x = 0.08 + i * 0.22;
      m.face(
        "window",
        normal,
        point(x, 0.45),
        point(x + 0.15, 0.45),
        point(x + 0.15, 0.58),
        point(x, 0.58),
      );
    }
  } else {
    const edge = chance < 0.31;
    const u = edge ? 0.095 : 0.42 + sample(seed, key + 30000) * 0.48;
    const v = edge ? 0.98 : chance < 0.39 ? 0.31 : 0.83;
    m.face(
      edge ? "ash" : chance < 0.39 ? "pale" : "dusk",
      normal,
      point(0.03, 0.09),
      point(u, 0.09),
      point(u, v),
      point(0.03, v),
    );
  }
}

/**
 * @param m - Target assembly with fixed detail and scale.
 * @param seed - Local finish seed.
 * @param tail - Select the short aft drawing.
 * @param side - Mirror one half of the paired hood within its assembly.
 */
function leaf(m: Skin, seed: number, tail: boolean, side: number): void {
  const profile = rows(tail, m.level);
  // Sample at 5, 9 or 15 degrees. For a 105-unit radius the largest
  // chord error at 15 degrees is 105*(1-cos(7.5 degrees)), under a unit.
  // Coarser longitudinal stations dominate the remaining silhouette error.
  const slices = m.level === 0 ? 18 : m.level === 1 ? 10 : 6;
  const normal: Vec3 = [side, 1, 0],
    below: Vec3 = [-side, -1, 0];
  for (const [i, a] of profile.entries()) {
    const b = profile[i + 1];
    if (!b) break;
    const z = (a[0] + b[0]) / 2;
    // Match the vertical lip exactly at every station. At each tip the axes
    // still exceed the wall thickness, preventing the lining turning inside out.
    const at = (r: Station, t: number, lift = 0) => bend(r, t, side, lift);
    const wall = -3;
    const stops = tail ? rearStops : foreStops;
    const bay = ".bay" + String(stops.findIndex((edge) => edge > z) - 1);
    const cladding = tail ? hoodId(side) + bay : m.child(bay.slice(1));
    const lining = tail ? hoodId(side) : "";
    m.pick(cladding);
    for (let j = 0; j < slices; j++) {
      const u = j / slices,
        v = (j + 1) / slices;
      // Reserve a power-of-two row stride larger than the finest arc.
      // Sampling a new detail never advances a shared random stream.
      const key = i * 64 + j;
      const colour = coating(z, (u + v) * 0.5, tail, sample(seed, key));
      m.face(colour, normal, at(a, u), at(a, v), at(b, v), at(b, u));
      m.pick(lining);
      m.face(
        j % 5 === 1 ? "trench" : "steel",
        below,
        at(a, u, wall),
        at(b, u, wall),
        at(b, v, wall),
        at(a, v, wall),
      );
      // Cap only the two exposed ends of the whole canopy. Internal station
      // faces would never be visible and would double the picking work.
      if (i === 0) m.face("ash", aft, at(a, u), at(a, v), at(a, v, wall), at(a, u, wall));
      if (i === profile.length - 2)
        m.face("ash", bow, at(b, u), at(b, v), at(b, v, wall), at(b, u, wall));
      m.pick(cladding);
      if (m.level === 0) patches(m, seed, side, a, b, u, v, key);
      if (m.level !== 0) continue;
      // Narrow shadow and highlight lines at selected circular frames read
      // as crimped sheet joints without extruding every individual panel.
      if (i % 3 === 1 && b[0] - a[0] > 7 && z < 454 && z > -454) {
        const lip: Station = [a[0] + 0.82, a[1], a[2], a[3], a[4]];
        m.face("slate", normal, at(a, u, 0.6), at(a, v, 0.6), at(lip, v, 0.6), at(lip, u, 0.6));
      }
      // Longitudinal stringers continue out onto the pale forks. A visible
      // taper here is intentional as the circumferential arc becomes shorter.
      if ((z > 239 || z < -332) && j % 4 === 1) {
        m.face(
          "ash",
          normal,
          at(a, u, 0.26),
          at(a, u + 0.009, 0.26),
          at(b, u + 0.009, 0.26),
          at(b, u, 0.26),
        );
      }
    }
    m.pick(lining);
    // Three narrow blades continue the longitudinal ribs past the stepped
    // cut. Keep their ends behind the innermost point at Z=500. The ribs
    // have real thickness so they survive a view from below as well.
    if (!tail && b[0] === 500 && m.level < 2) {
      for (const t of [0.26, 0.55, 0.83]) {
        const [x, y, f] = at(b, t);
        // At the first rib the sweep is 46*0.26 ≈ 12 units. Extending
        // eight beyond the cut still leaves four before the design bound.
        const end = f + 8;
        m.box("steel", [x - 0.65, y - 1.5, f - 6], [x + 0.65, y + 0.58, end]);
      }
    }
    m.face("steel", [-side, 0, 0], at(a, 0), at(b, 0), at(b, 0, wall), at(a, 0, wall));
    m.face("ash", down, at(a, 1), at(b, 1), at(b, 1, wall), at(a, 1, wall));
  }
}

/** @param m - Independent, selectable forward leaf.
 * @param seed - The port and starboard service patterns may differ.
 */
export function carapace(m: Skin, seed: number): void {
  leaf(m, seed, false, 1);
  m.pick(m.child("badge"));
  insignia(m);
}

/** @param m - Engine cover assembly, including both rims of the fin slot.
 * @param seed - Stable assembly seed. The fixed salt decorrelates wear.
 */
export function hood(m: Skin, seed: number): void {
  leaf(m, seed, true, 1);
  leaf(m, seed ^ 0x441d, true, -1);
}

// Each break is a retained loft station at all resolutions. A bay identifies
// a structural run of cladding, including the associated small service hatches.
// This makes a close inspection meaningful without one World entity per rivet.
const foreStops = [-9, 44, 110, 149, 158, 280, 380, 450, 500];
const rearStops = [-500, -420, -310, -226, -181, -155];
const hoodId = (s: number) => (s < 0 ? "hood.port" : "hood.starboard");

/**
 * @param add - Construction table callback for each independently hit region.
 * @param p - Presence and colour of the optional painted marks.
 */
export function shellParts(add: AddPart, p: MunificentParameters): void {
  for (const s of [-1, 1]) {
    for (const tail of [false, true]) {
      const prefix = tail ? hoodId(s) : s < 0 ? "portShell" : "starboardShell";
      const stops = tail ? rearStops : foreStops;
      if (tail) add(prefix, "HoodLining", [s * 58, 40, -270], ["trench", "steel", "ash"]);
      for (const [i, z] of stops.entries()) {
        const end = stops[i + 1];
        if (end === undefined) break;
        const anchor = bend(station((z + end) / 2), 0.5, s);
        add(
          prefix + ".bay" + String(i),
          !tail && z === 149 ? "ExpansionJoint" : "ArmourBay",
          anchor,
          ["shell", "dusk", "pale", "ash", "slate", "stripe", "faded", "trench", "window"],
        );
      }
      if (!tail && p.insignia) {
        add(
          prefix + ".badge",
          "HullInsignia",
          bend(station(197), 0.562, s),
          p.livery === "banking" ? ["steel", "carbon", "pale", "trench"] : ["stripe", "ceramic"],
        );
      }
    }
  }
}
