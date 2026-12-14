import { design } from "../../home/design";
import { samples, type P } from "../../home/forge";

export default design({
  id: "bath-sponge",
  category: "bath",
  name: "Bath sponge",
  description:
    "A rounded sponge with optional scrub layer, separately labelled pore impressions and cord.",
  tags: ["bath", "foam", "sponge"],
  palette: [0xe0ad53, 0x567971, 0x99552a],
  controls: {
    length: [148, 94, 209, "Pad length.", "mm"],
    width: [91, 68, 138, "Width of pad.", "mm"],
    height: [43, 23, 71, "Foam depth.", "mm"],
    rounding: [29, 13, 53, "Corner rounding.", "mm"],
    liner: [7, 0, 15, "Optional scouring layer.", "mm"],
    spots: [37, 0, 74, "Number of visible pores."],
    size: [3, 1, 5, "Largest pore radius.", "mm"],
    loop: [23, 0, 43, "Hanging loop projection.", "mm"],
    cord: [3, 2, 5, "Cord radius.", "mm"],
  },
  defaultName: "Ochre sponge",
  examples: [
    [
      "Guest pad",
      "Round corners, plain foam and a long loop.",
      { length: 110, width: 89, rounding: 41, liner: 0, body: 0xe2bd94, loop: 37, spots: 24 },
    ],
    [
      "Household scrub",
      "Flat wide slab and coarse dark lining.",
      {
        length: 174,
        width: 111,
        height: 29,
        rounding: 16,
        liner: 11,
        body: 0xcc9342,
        accent: 0x20534c,
        loop: 0,
      },
    ],
  ],
  draw(f, p) {
    const { length: l, width: w, liner: b, height: h } = p;
    if (b) f.panel("liner", "lining", [0, b / 2, 0], [l, b, w], p.rounding);
    f.panel("foam", "foam", [0, b + h / 2, 0], [l, h, w], p.rounding);
    // Golden-angle sampling avoids a regular dot grid. The phase is independent
    // of the selected LOD, retaining stable pore addresses as detail falls.
    if (f.level < 2)
      for (let i = 0; i < p.spots; i++) {
        const a = 2.399963 * i,
          d = Math.sqrt((i + 0.5) / p.spots) * 0.445,
          r = p.size * (0.5 + 0.48 * Math.sin(27 * a) ** 2);
        f.orb(
          "pore." + String(i),
          "pore",
          [d * l * Math.cos(a), b + h, d * w * Math.sin(a)],
          [r, 0.46, r * 0.71],
          true,
        );
      }
    if (p.loop)
      f.tube(
        "loop",
        "cord",
        samples(
          f.steps,
          (t) =>
            [
              -l / 2 + 3 - p.loop * Math.sin(Math.PI * t),
              b + h * 0.5,
              0.19 * w * Math.cos(t * Math.PI),
            ] as P,
        ),
        p.cord,
      );
  },
});
