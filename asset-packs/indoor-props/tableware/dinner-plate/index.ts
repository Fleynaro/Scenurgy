import { design } from "../../home/design";
import { around, orbit } from "../../home/forge";

export default design({
  id: "dinner-plate",
  category: "tableware",
  name: "Dinner plate",
  description: "Glazed plate with flat well, sloping verge and individual gilt beads.",
  tags: ["dining", "dish", "plate"],
  palette: [0xf0e7d1, 0x217082, 0xc1944d],
  controls: {
    radius: [133, 81, 183, "Outside radius.", "mm"],
    height: [24, 17, 43, "Height at the rim.", "mm"],
    well: [63, 49, 71, "Radius occupied by the flat well.", "%"],
    verge: [84, 76, 92, "Radius where the raised verge starts.", "%"],
    foot: [6, 3, 8, "Height of the foot ring.", "mm"],
    rim: [3, 1, 5, "Lip thickness.", "mm"],
    beads: [24, 0, 40, "Applied medallion count."],
    dot: [3, 1, 5, "Radius of each medallion.", "mm"],
    bands: [2, 0, 3, "Circular pinstripe count."],
  },
  defaultName: "Bistro service",
  examples: [
    [
      "Baronial charger",
      "Wide gilt border and many medallions.",
      {
        radius: 171,
        well: 55,
        verge: 79,
        beads: 36,
        rim: 4,
        dot: 4,
        accent: 0x4d3036,
        trim: 0xe2ae4c,
      },
    ],
    [
      "Utility mess",
      "Broad plain well with no ornament.",
      {
        radius: 114,
        well: 71,
        verge: 90,
        body: 0xb7c4ab,
        accent: 0x345d52,
        beads: 0,
        rim: 5,
        bands: 0,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, foot: y } = p;
    const a = (r * p.well) / 100,
      b = (r * p.verge) / 100;
    f.turn("foot", "ceramic", [
      [a * 0.77, y],
      [a * 0.77, 0],
      [a * 0.83, 0],
      [a * 0.83, y],
    ]);
    // The separate well and verge intervals never cross, even at maximum well width.
    f.turn("dish", "ceramic", [
      [0, y],
      [a, y],
      [b, h - 5],
      [r, h - 3],
      [r, h],
      [b, h],
      [a, y + 4],
      [0, y + 4],
    ]);
    f.ring("lip", "slip", r - p.rim, h, p.rim);
    for (let i = 0; i < p.bands; i++)
      f.ring("line." + String(i), "glaze", a - 2 - i * 3, y + 4, 0.75);
    if (f.level < 2)
      around(p.beads, (angle, i) => {
        const radius = Math.min(p.dot, (r - b) * 0.23);
        f.orb(
          "bead." + String(i),
          "glaze",
          orbit((r + b) * 0.5, h + 0.3, angle),
          [radius, 0.72, radius],
          true,
        );
      });
  },
});
