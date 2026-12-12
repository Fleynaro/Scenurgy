import { design } from "../../home/design";
import { add, around, orbit, samples } from "../../home/forge";

export default design({
  id: "potted-plant",
  category: "decor",
  name: "Potted plant",
  description:
    "A planted ceramic pot with veined foliage, arched flower stalks, layered petals and visible soil.",
  tags: ["houseplant", "flowers", "pot", "botanical"],
  palette: [0xb2603d, 0x357044, 0xe95561],
  controls: {
    radius: [92, 49, 147, "Pot radius at rim.", "mm"],
    height: [143, 78, 239, "Height of the ceramic body.", "mm"],
    base: [68, 48, 92, "Standing diameter relative to rim.", "%"],
    leaves: [16, 4, 28, "Number of leaves."],
    blade: [173, 72, 285, "Maximum leaf length.", "mm"],
    breadth: [34, 9, 62, "Leaf half width.", "mm"],
    droop: [54, 0, 96, "Tip droop relative to growth.", "%"],
    flowers: [4, 0, 7, "Independent flowering stems."],
    stalk: [234, 125, 398, "Typical flower height above the soil.", "mm"],
    spread: [99, 39, 189, "Stalk spread.", "mm"],
    petals: [7, 4, 10, "Petal count on each bloom."],
    bloom: [32, 17, 52, "Radius of the flower.", "mm"],
    phase: [16, 0, 359, "Rotation of the growth pattern.", "deg"],
  },
  defaultName: "Window geranium",
  examples: [
    [
      "Shade foliage",
      "Broad arching leaves without blossoms.",
      {
        flowers: 0,
        blade: 241,
        breadth: 54,
        leaves: 18,
        droop: 77,
        body: 0x26636c,
        accent: 0x3e6930,
      },
    ],
    [
      "White daisies",
      "Slender leaves, tall stalks and close-set white petals.",
      {
        leaves: 12,
        flowers: 6,
        stalk: 302,
        bloom: 35,
        petals: 10,
        trim: 0xfff8eb,
        breadth: 14,
        body: 0x3a7490,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h } = p,
      b = (r * p.base) / 100;
    f.turn("pot", "ceramic", [
      [0, 0],
      [b, 0],
      [r, h - 17],
      [r + 6, h - 17],
      [r + 6, h],
      [r - 5, h],
      [r - 6, h - 10],
      [0, h - 10],
    ]);
    f.cyl("soil", "soil", r - 6, h - 11, h - 8);
    const phase = (p.phase * Math.PI) / 180;
    // Golden-angle leaves avoid obvious radial rows. The longitudinal arch
    // and crosswise fold are independent, so a narrow grass blade can also droop.
    for (let i = 0; i < p.leaves; i++) {
      const a = phase + i * 2.399963,
        reach = p.blade * (0.69 + 0.31 * Math.sin(i * 3.22) ** 2);
      const spine = (t: number) =>
        orbit(
          0.16 * r + t * reach,
          h -
            8 +
            reach * (Math.sin(t * 2.01) * 0.71 - p.droop * 0.0069 * t * t + 0.08 * Math.sin(i) * t),
          a,
        );
      f.sheet("leaf." + String(i), "leaf", f.steps / 2, 4, (t, v) => {
        const width = p.breadth * (0.05 + 0.95 * Math.sin(t * Math.PI) ** 0.78);
        return add(
          spine(t),
          orbit(width * (v * 2 - 1), -width * 0.23 * Math.abs(2 * v - 1), a + Math.PI / 2),
        );
      });
      if (f.level === 0) f.tube("vein." + String(i), "leaf", samples(6, spine), 1.15, 4);
    }
    around(p.flowers, (angle, i) => {
      const a = angle + phase;
      const stem = (t: number) =>
        orbit(
          0.14 * r + p.spread * t ** 1.33,
          h - 8 + t * p.stalk * (0.78 + 0.21 * Math.cos(2.3 * i)),
          a,
        );
      const centre = stem(1);
      f.tube("stem." + String(i), "leaf", samples(f.steps / 2, stem), 2.5, Math.max(4, f.wire / 2));
      f.orb(
        "centre." + String(i),
        "pollen",
        centre,
        [p.bloom * 0.35, p.bloom * 0.29, p.bloom * 0.35],
        true,
      );
      around(p.petals, (angle, j) => {
        // Raised, slightly cupped petals overlap the centre instead of hovering.
        const b = angle + a;
        f.sheet(
          "petal." + String(i) + "." + String(j),
          "petal",
          f.level === 0 ? 4 : 2,
          f.level === 0 ? 3 : 2,
          (t, v) => {
            const offset = p.bloom * 0.32 * Math.sin(t * Math.PI) * (2 * v - 1);
            return add(
              centre,
              add(
                orbit(
                  p.bloom * (0.16 + t * 0.9),
                  p.bloom * (0.24 * t * t - 0.28 * t * Math.sin(b) + 0.11 * t),
                  b,
                ),
                orbit(offset, Math.abs(offset) * 0.29, b + Math.PI / 2),
              ),
            );
          },
        );
      });
    });
  },
});
