import { article } from "../../technical/builder";

/** Lacquered wooden pencil with revealed wood, coloured core, ferrule grooves and replaceable-looking eraser. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "pencil",
  name: "Drawing pencil",
  description:
    "Lacquered wooden pencil with revealed wood, coloured core, ferrule grooves and replaceable-looking eraser.",
  category: "Office",
  axes: {
    length: [55, 221, 161, 1, "mm", "Painted stock length."],
    radius: [2, 11, 4, 0.5, "mm", "Outside radius."],
    lead: [0.4, 4, 1.2, 0.1, "mm", "Core radius before fitting to the stock."],
    woodLength: [6, 37, 14, 1, "mm", "Exposed wood taper."],
    point: [0, 7, 3, 1, "mm", "Visible colour core."],
    eraser: [0, 28, 12, 1, "mm", "Length beyond the ferrule, zero omits the fitting."],
    grooves: [0, 6, 3, 1, "", "Crimp grooves in the metal ferrule."],
    stripe: [0, 0.42, 0.17, 0.01, "", "Width of the long back stripe relative to pencil diameter."],
  },
  examples: [
    [
      "Graphite",
      "Golden lacquer with a dark core and pink eraser.",
      { paint: 0xe3a141, trim: 0x30373c },
    ],
    [
      "Watercolour",
      "Thick blue lead without a ferrule or eraser.",
      {
        length: 181,
        radius: 5,
        lead: 2.9,
        eraser: 0,
        point: 4,
        woodLength: 11,
        paint: 0x2968a0,
        trim: 0x123e7a,
      },
    ],
    [
      "Sketch stub",
      "Short broad barrel, thick charcoal and fully exposed grain.",
      {
        length: 68,
        radius: 7,
        lead: 3.8,
        woodLength: 24,
        eraser: 0,
        stripe: 0,
        paint: 0x785248,
        trim: 0x332923,
      },
    ],
  ],
  make(g, p) {
    const { length: l, radius: r, lead, woodLength, point, eraser, grooves, stripe } = p;
    const x = l / 2,
      rCore = Math.min(lead, r * 0.76);
    g.rod("stock.lacquer", "shell", [-x, 0, 0], [x, 0, 0], r);
    g.rod("stock.wood", "wood", [x, 0, 0], [x + woodLength, 0, 0], r, rCore);
    if (point)
      g.rod(
        "stock.core",
        "accent",
        [x + woodLength, 0, 0],
        [x + woodLength + point, 0, 0],
        rCore,
        0.21,
      );
    // The end hardware belongs to the eraser and disappears together with it.
    if (eraser) {
      g.rod("tail.ferrule", "steel", [-x - 9, 0, 0], [-x + 4, 0, 0], r * 1.08);
      g.rod("tail.eraser", "copper", [-x - 9 - eraser, 0, 0], [-x - 8, 0, 0], r, r * 1.05);
      for (let i = 0; i < grooves; i++) {
        const pos = -x - 7 + ((i + 0.5) * 9) / grooves;
        g.rod(
          "tail.ridge" + String(i),
          "steel",
          [pos - 0.29, 0, 0],
          [pos + 0.29, 0, 0],
          r * 1.14,
          r * 1.14,
          1,
          true,
        );
      }
    }
    if (stripe)
      g.box("stock.stripe", "accent", [0, r * 0.979, 0], [l * 0.88, 0.4, 2 * r * stripe], 0.1, 1);
  },
});
