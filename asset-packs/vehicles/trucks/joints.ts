import type { Truck, V } from "./mesh";
import { railBottom, railX } from "./chassis/running-gear";

/** @param lead - Owner of the saddle or towing jaw.
 * @param follower - Module that pivots about it.
 * @returns The common seated height in unscaled metres. A semi sits on the
 * skid plate under the longitudinal rails. A drawbar pivots below the deck. */
export function jointY(lead: Truck, follower: Truck) {
  return follower.d.coupling === "semi" ? railBottom(follower) - 0.055 : lead.d.deck - 0.18;
}
/** @param lead - Towing unit.
 * @param tail - Following unit. Model the joint on both sides of the pin in
 * the respective unit frames. A single through-pin receives the rotation,
 * so neither drawbar endpoints nor the skid plate drift under articulation. */
export function join(lead: Truck, tail: Truck) {
  const y = jointY(lead, tail),
    z = lead.d.socket,
    { pin, legZ, deck } = tail.d;
  const rail = railX(tail);
  const a: V = [0, y, z],
    b: V = [0, y, pin];
  if (tail.d.coupling === "semi") {
    // Spread the fifth-wheel load directly to both rails. Its bearing disk
    // contacts the lower surface of a 55 mm shoe spanning the trailer webs.
    const base = lead.d.deck,
      h = y - base;
    lead.add("saddle", "FifthWheel", a, ["gunmetal", "steel", "frame"], (m) => {
      m.box("frame", [0, base + 0.18 * h, z], [2 * railX(lead) + 0.18, 0.36 * h, 0.83]);
      m.rod("gunmetal", [0, base + 0.36 * h, z], [0, base + 0.76 * h, z], 0.29, m.level ? 10 : 20);
      m.rod("steel", [0, base + 0.76 * h, z], a, 0.4, m.level ? 12 : 24);
    });
    tail.box("shoe", "SkidPlate", "frame", [0, y + 0.0275, pin], [2 * rail + 0.18, 0.055, 0.95]);
    tail.add("kingpin", "Kingpin", b, ["chrome"], (m) => {
      m.rod("chrome", b, [0, y - 0.095, pin], 0.071, 12);
    });
    if (legZ !== undefined) {
      for (const sign of [-1, 1]) {
        const x = sign * rail,
          id = sign < 0 ? "leftLeg" : "rightLeg";
        // Feet are stowed above the road, never declared as load-bearing ports.
        const bottom = Math.max(0.24, deck * 0.31),
          top = railBottom(tail);
        tail.add(id, "LandingGear", [x, top, legZ], ["frame", "steel"], (m) => {
          const split = bottom + (top - bottom) * 0.34;
          m.box("frame", [x, (split + top) / 2, legZ], [0.17, top - split, 0.16]);
          m.box("steel", [x, (bottom + split) / 2, legZ], [0.12, split - bottom, 0.12]);
          m.beam("frame", [x, bottom + 0.22, legZ], [0, top, legZ], 0.055, 0.055);
        });
        tail.box(id + ".foot", "LandingFoot", "gunmetal", [x, bottom, legZ], [0.26, 0.065, 0.24]);
      }
    }
  } else {
    lead.add("hitch", "Coupler", a, ["frame"], (m) => {
      // A vertical adapter plate spans the rear member even when the
      // channel depth is shallower than the height of the towing jaw.
      m.box("frame", [0, y + 0.03, z + 0.18], [0.31, 0.28, 0.04]);
      for (const sign of [-1, 1]) m.box("frame", [0, y + sign * 0.078, z], [0.27, 0.042, 0.32]);
    });
    lead.add("hitch.pin", "HitchPin", a, ["chrome"], (m) => {
      m.rod("chrome", [0, y - 0.12, z], [0, y + 0.12, z], 0.034, m.level ? 6 : 12);
    });
    // At the sharpest allowed yaw the jaw occupies a disk of radius
    // hypot(0.135, 0.16) = 0.209 m about the pin. Add a half-diagonal
    // of the inclined arm and 13 mm clearance. Only the horizontal
    // 95 mm neck may enter the 114 mm gap between the jaw plates.
    const fork: V = [0, y, pin - 0.29];
    tail.add("tongue", "Drawbar", b, ["frame", "steel"], (m) => {
      m.beam("frame", b, fork, 0.098, 0.095);
      for (const s of [-1, 1])
        m.beam("frame", fork, [s * rail, railBottom(tail) + 0.05, -0.08], 0.098, 0.095);
      m.rod("steel", [0, y - 0.05, pin], [0, y + 0.05, pin], 0.096, m.level ? 6 : 12);
    });
    if (tail.p.safetyChains)
      for (const sign of [-1, 1]) {
        // Symmetric parabolic sag, clamped at a quarter metre to leave road clearance.
        const end = railBottom(tail),
          at = (f: number): V => [
            sign * (0.04 + f * (rail - 0.04)),
            y + (end - y) * f - 4 * f * (1 - f) * Math.min(0.25, 0.18 * pin),
            fork[2] * (1 - f),
          ];
        tail.add(
          "tongue." + (sign < 0 ? "left" : "right"),
          "SafetyChain",
          at(0.5),
          ["steel"],
          (m) => {
            const n = m.level ? 3 : 8;
            for (let i = 0; i < n; i++) m.rod("steel", at(i / n), at((i + 1) / n), 0.012, 5, false);
          },
          1,
        );
      }
  }
}
