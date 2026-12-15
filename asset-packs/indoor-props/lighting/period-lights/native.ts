import { article } from "../../technical/builder";
import { lanternCase } from "../lantern/housing";
import { turn } from "../../technical/mesh";
import { brazierDials, fireColour, fireDials, lanternDials, lampSurvey } from "./profile";

/** Off-axis lighting bracket around an existing weather case. Millimetres.
 * Neither the glass nor the latch is an emitting owner. The back cap is
 * flat, exact and un-bevelled at all tiers for mounting. */
export const wallLantern = article({
  id: "wall-oil-lantern",
  name: "Wall oil lantern",
  category: "Lighting",
  mount: "wall",
  description: "Amber oil wick in a glazed case on a braced masonry bracket.",
  axes: { ...lanternDials, ...fireDials },
  examples: [
    [
      "Forge iron",
      "Deep bracket and open dark-painted iron.",
      { paint: 0x39342b, trim: 0x886337, crossbars: 0, heat: 0.38 },
    ],
    [
      "Court lantern",
      "Brass cap guard and two horizontal bars.",
      { width: 201, crossbars: 2, arm: 103, paint: 0x625238, trim: 0xa88955, heat: 0.65 },
    ],
  ],
  make(g, p) {
    const lamp = lampSurvey.wall(p),
      y = lamp.plate,
      z = lamp.z;
    const { top, r } = lanternCase(g, p, [0, 0, z], "brass");
    g.box("mount.bearing", "shell", [0, y, 8], [p.plateWidth, p.plateHeight, 16]);
    for (const s of [-1, 1])
      g.rod(
        "mount.rivet." + String(s),
        "brass",
        [0, y + s * p.plateHeight * 0.34, 15],
        [0, y + s * p.plateHeight * 0.34, 23],
        p.strap * 0.43,
      );
    // A front cradle and twin diagonal braces take the load from the rain
    // hood, leaving no decorative hook with a gap before the case.
    const rise = top + 27,
      hanger = z - p.depth * 0.16;
    g.rod("mount.spine", "shell", [0, y, 24], [0, rise, 27], p.strap, p.strap * 0.63);
    g.box(
      "mount.arm",
      "shell",
      [0, rise, (hanger + 20) / 2],
      [p.strap * 1.7, p.strap * 2, hanger - 15],
      1.2,
    );
    g.rod("mount.drop", "steel", [0, top - 7, hanger], [0, rise + 5, hanger], p.strap * 0.54);
    g.rod("mount.saddle", "brass", [0, top - 3, hanger], [0, top - 3, z], p.strap * 0.43);
    for (const s of [-1, 1])
      g.rod(
        "mount.stay." + String(s),
        "shell",
        [s * p.plateWidth * 0.26, rise - 96, 17],
        [s * p.strap * 0.66, rise - 9, hanger * 0.68],
        p.strap * 0.47,
        p.strap * 0.33,
        1,
      );
    g.rod("fire.reservoir", "brass", [0, 23, z], [0, 43, z], r * 0.225, r * 0.312);
    g.rod("fire.cap", "shell", [0, 42, z], [0, 50, z], r * 0.31, r * 0.245);
    g.rod("fire.wick", "ink", [0, 49, z], [0, 60, z], 3.2);
    const f = p.flame;
    // Narrow foot on the wick, broad belly, a bent taper. This is a small
    // sculpted flame and one light, not an emitter cone on the enclosure.
    g.rod("fire.flame", "glow", [0, 58, z], [0.018 * f, 58 + 0.29 * f, z], f * 0.092, f * 0.223);
    g.rod(
      "fire.shoulder",
      "glow",
      [0.018 * f, 58 + 0.28 * f, z],
      [0.062 * f, 58 + 0.68 * f, z],
      f * 0.223,
      f * 0.132,
    );
    g.rod(
      "fire.tip",
      "glow",
      [0.062 * f, 58 + 0.67 * f, z],
      [0.133 * f, 58 + f, z],
      f * 0.132,
      1.03,
    );
    g.practical(
      "fire",
      lamp.part,
      [0, lamp.y, z],
      fireColour(p.heat),
      lamp.range,
      lamp.candela,
      p.brightness * lamp.emission || lamp.emission * 0.56,
      p.brightness > 0,
      "Oil flame",
      { hideWhenOff: true, linkedLenses: ["fire.shoulder", "fire.tip"] },
    );
  },
});

/** Open, not a steel globe: cast bowl, distinct grate, coals and feet.
 * The fire is virtual and static; no heat, smoke, or combustion simulation. */
export const shelteredBrazier = article({
  id: "sheltered-brazier",
  name: "Sheltered brazier",
  category: "Lighting",
  description: "Low footed ember bowl for an open, cleared side of a stone courtyard.",
  axes: { ...brazierDials, ...fireDials },
  examples: [
    ["Iron bowl", "Three loose legs and deep ash basin.", { paint: 0x40372a, trim: 0x735037 }],
    [
      "Court ember pan",
      "Broader bowl with four load-bearing feet.",
      { legs: 4, radius: 313, paint: 0x5b4630, trim: 0xb48756, heat: 0.38 },
    ],
  ],
  make(g, p) {
    const r = p.radius,
      b = p.stand,
      t = b + p.bowl;
    g.rod("bowl.base", "shell", [0, b - 12, 0], [0, b + 6, 0], r * 0.54, r * 0.64);
    g.vessel("bowl.flank", "shell", b, t, r * 0.61, r, p.rim);
    g.loop(
      "bowl.lip",
      "brass",
      [0, t, 0],
      "xz",
      r - p.rim * 0.35,
      r - p.rim * 0.35,
      p.rim * 0.6,
      2,
    );
    const spread = r * 0.76;
    for (let i = 0; i < p.legs; i++) {
      const u = (turn * (i + 0.125)) / p.legs,
        x = Math.cos(u),
        z = Math.sin(u);
      const id = "seat.leg." + String(i);
      g.box(id + ".pad", "steel", [spread * x, 13, spread * z], [r * 0.264, 26, r * 0.167], 1.0);
      g.rod(
        id + ".brace",
        "shell",
        [spread * x, 22, spread * z],
        [r * 0.62 * x, b + p.bowl * 0.055, r * 0.62 * z],
        r * 0.046,
        r * 0.037,
      );
    }
    for (let i = 0; i < p.vents; i++) {
      const u = (turn * i) / p.vents,
        x = Math.cos(u),
        z = Math.sin(u);
      g.rod(
        "bowl.rivet." + String(i),
        "brass",
        [r * 0.925 * x, t - 22, r * 0.925 * z],
        [r * 0.959 * x, t - 22, r * 0.959 * z],
        5.2,
        3.8,
        0,
        true,
      );
    }
    const lamp = lampSurvey.bowl(p),
      base = lamp.ash;
    g.rod("fire.ash", "ink", [0, b + 5, 0], [0, base, 0], r * 0.527, r * 0.729);
    // A low recessed glow, never an exposed bulb. Permanent charred pieces
    // remain uncovered over the ash when the practical is switched off.
    g.oval("fire.coals", "glow", [0, base + 4, 0], [r * 0.086, 11, r * 0.127]);
    const embers: string[] = [];
    for (let i = 0; i < 7; i++) {
      const u = (turn * (i + 0.113)) / 7,
        spread = r * (0.23 + 0.092 * (i % 4));
      const id = "fire.ember." + String(i);
      embers.push(id);
      // Individual embers among the permanent cinders, not a glowing
      // disk spanning the whole vessel. Off removes each on this circuit.
      const x = spread * Math.cos(u),
        z = spread * Math.sin(u),
        h = base + 3 + (i % 3) * 6;
      g.rod(
        id,
        "glow",
        [x - r * 0.048, h, z - r * 0.036],
        [x + r * 0.059, h + 8, z + r * 0.072],
        r * (0.047 + 0.011 * (i % 3)),
        r * (0.059 + 0.009 * (i % 2)),
      );
    }
    for (let i = 0; i < 9; i++) {
      const u = (turn * i) / 9,
        rim = ((i % 3) + 1) * r * 0.17,
        x = rim * Math.cos(u),
        z = rim * Math.sin(u);
      g.rod(
        "fire.char." + String(i),
        "ink",
        [x - r * 0.12, base + 2, z - r * 0.083],
        [x + r * 0.09, base + 22, z + r * 0.064],
        r * 0.109,
        r * 0.083,
        i < 4 ? 2 : 1,
      );
    }
    g.practical(
      "fire",
      lamp.part,
      [0, lamp.y, lamp.z],
      fireColour(p.heat),
      lamp.range,
      lamp.candela,
      p.brightness * lamp.emission || lamp.emission * 0.56,
      p.brightness > 0,
      "Ember output",
      { hideWhenOff: true, linkedLenses: embers },
    );
  },
});
