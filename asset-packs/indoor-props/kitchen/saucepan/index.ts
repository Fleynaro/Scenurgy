import { design } from "../../home/design";
import { pair, type P } from "../../home/forge";

export default design({
  id: "saucepan",
  category: "kitchen",
  name: "Saucepan",
  description:
    "An open straight-sided saucepan with a rolled rim, flared grip and riveted bolster.",
  tags: ["pot", "cookware", "milk", "handle"],
  palette: [0x8d3930, 0x4e2418, 0xc8cac5],
  controls: {
    radius: [87, 60, 130, "Top radius of the open vessel.", "mm"],
    height: [91, 56, 136, "Exterior wall height.", "mm"],
    taper: [7, 0, 23, "Reduction from opening to base.", "%"],
    wall: [3, 2, 6, "Side and base thickness.", "mm"],
    reach: [159, 96, 235, "Extension from the side to the grip tip.", "mm"],
    rise: [26, 4, 62, "Upturn over the grip length.", "mm"],
    knob: [13, 8, 20, "End radius of the turned grip.", "mm"],
    cuff: [25, 16, 42, "Fraction of handle length covered by the metal mount.", "%"],
    stripes: [2, 0, 4, "Narrow waist stripes."],
  },
  defaultName: "Garnet cookshop",
  examples: [
    [
      "Tall milk pan",
      "Long narrow body with a lifted slim handle.",
      { height: 120, radius: 63, taper: 3, rise: 42, knob: 9, body: 0xf2debd, stripes: 1 },
    ],
    [
      "Broad reduction pan",
      "Wide tapered shell with an extended wooden handle.",
      {
        radius: 124,
        height: 66,
        taper: 18,
        reach: 215,
        rise: 17,
        knob: 16,
        body: 0x365450,
        trim: 0xe5b468,
        stripes: 3,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, wall: w } = p;
    const b = r * (1 - p.taper / 100);
    f.turn("pot", "enamel", [
      [0, 0],
      [b - 8, 0],
      [b - 2, 3],
      [b, 9],
      [r, h],
      [r - w, h],
      [b - w, 10],
      [b - w - 5, w],
      [0, w],
    ]);
    f.ring("lip", "edge", r - w / 2, h, w * 0.78);
    // Bolster and grip follow exactly the same rising centreline. The wooden
    // ferrule overlaps its socket slightly, avoiding a gap at oblique angles.
    const axis = (t: number): P => [r + p.reach * t, 0.74 * h + p.rise * t, 0];
    const join = p.cuff / 100;
    f.rod("bolster", "edge", axis(-0.13), axis(join + 0.03), 12, 7);
    f.tube(
      "grip",
      "handle",
      [axis(join), axis(0.49), axis(0.84), axis(0.99), axis(1)],
      (t) => p.knob * (0.72 + 0.28 * Math.sin(Math.PI * t * 0.84)),
    );
    f.rod("ferrule", "edge", axis(join), axis(join + 0.045), p.knob * 0.89);
    for (const s of pair)
      f.orb(
        "rivet." + String(s),
        "edge",
        [r * (1 - p.taper * 0.0026) - w, 0.74 * h, s * 6],
        [3, 3, 3],
        true,
      );
    for (let i = 0; i < p.stripes && f.level < 2; i++) {
      const t = 0.14 + i * 0.095;
      f.ring("band." + String(i), "edge", b + (r - b) * t, 9 + (h - 9) * t, 1.3);
    }
  },
});
