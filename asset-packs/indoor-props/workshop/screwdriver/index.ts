import { article } from "../../technical/builder";
import { turn, type Point } from "../../technical/mesh";

/** Turned driver with an independently tapered grip, steel shank, collar, tip and longitudinal soft inserts. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "screwdriver",
  name: "Screwdriver",
  description:
    "Turned driver with an independently tapered grip, steel shank, collar, tip and longitudinal soft inserts.",
  category: "Workshop",
  axes: {
    handle: [49, 169, 113, 1, "mm", "Length of the handle."],
    radius: [8, 31, 19, 1, "mm", "Main grip radius."],
    shaft: [37, 267, 121, 1, "mm", "Exposed shank length."],
    gauge: [2, 7, 4, 1, "mm", "Radius of the steel shank."],
    nose: [0.48, 0.97, 0.74, 0.01, "", "Grip radius at the collar relative to the palm end."],
    flutes: [0, 12, 6, 1, "", "Long rubber ribs around the grip."],
    tip: [5, 26, 14, 1, "mm", "Tapered end length."],
    cap: [2, 17, 8, 1, "mm", "Colour-coded heel cap length."],
  },
  examples: [
    ["Bench driver", "Broad ribbed grip with a medium shank.", { paint: 0xc74433, trim: 0xf4bc51 }],
    [
      "Precision driver",
      "Narrow grip, small tip and contrasting rotating heel.",
      {
        handle: 79,
        radius: 9,
        shaft: 66,
        gauge: 2,
        tip: 8,
        flutes: 8,
        paint: 0x365167,
        trim: 0x6ac0bd,
      },
    ],
    [
      "Stubby driver",
      "Bulbous grip and a very short shank.",
      { handle: 58, radius: 24, shaft: 39, flutes: 4, cap: 14, paint: 0xe9ac42, trim: 0x2b3743 },
    ],
  ],
  make(g, p) {
    const { handle: l, radius: r, shaft: s, gauge, nose, flutes, tip, cap } = p;
    g.rod("grip.cast", "shell", [-l, 0, 0], [0, 0, 0], r, r * nose);
    g.rod("grip.cap", "accent", [-l - cap, 0, 0], [-l, 0, 0], r * 0.82, r);
    g.rod("shank.collar", "rubber", [0, 0, 0], [7, 0, 0], r * nose, r * 0.51);
    g.rod("shank.shaft", "steel", [6, 0, 0], [s, 0, 0], gauge);
    g.rod("shank.tip", "steel", [s, 0, 0], [s + tip, 0, 0], gauge, gauge * 0.44);
    // Rib axes follow the actual taper rather than a separate cylinder that could float.
    for (let i = 0; i < flutes; i++) {
      const a = (turn * i) / flutes;
      const pt = (t: number): Point => [
        (t - 1) * l,
        r * (1 + t * (nose - 1)) * Math.cos(a),
        r * (1 + t * (nose - 1)) * Math.sin(a),
      ];
      g.rod("grip.flute" + String(i), "rubber", pt(0.08), pt(0.87), r * 0.128, r * 0.086, 1, true);
    }
  },
});
