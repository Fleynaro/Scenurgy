import { detents } from "../../technical/detents";
import { article } from "../../technical/builder";

/** Adjustable shop vise with two free jaw faces, a running screw, padded jaws and sliding tommy bar. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "bench-vise",
  name: "Bench vise",
  description:
    "Adjustable shop vise with two free jaw faces, a running screw, padded jaws and sliding tommy bar.",
  category: "Workshop",
  axes: {
    width: [67, 196, 142, 1, "mm", "Jaw width."],
    opening: [0, 170, 62, 1, "mm", "Clear distance between inner faces."],
    height: [83, 231, 153, 1, "mm", "Height to the top edge."],
    cheek: [13, 46, 31, 1, "mm", "Thickness behind each face."],
    foot: [0.81, 1.56, 1.15, 0.01, "", "Base diameter relative to jaw span."],
    bar: [60, 245, 157, 1, "mm", "Length of the sliding bar."],
    offset: [-0.35, 0.35, 0.09, 0.01, "", "Slide past the hub, relative to bar length."],
    ribs: [0, 11, 6, 1, "", "Surface ridges on the moving jaw."],
  },
  examples: [
    ["Bench blue", "Medium casting with half-open jaws.", { paint: 0x336289, trim: 0xe7bc57 }],
    [
      "Jewel work",
      "Small vise with narrow padded jaws.",
      {
        width: 74,
        height: 101,
        opening: 14,
        cheek: 16,
        bar: 86,
        ribs: 3,
        paint: 0x2d6d60,
        trim: 0xdba980,
      },
    ],
    [
      "Wide engineering vise",
      "High pedestal and broad sliding bar.",
      {
        width: 180,
        height: 211,
        cheek: 44,
        opening: 148,
        bar: 213,
        offset: -0.26,
        paint: 0x934237,
        trim: 0x373d47,
      },
    ],
  ],
  make(g, p) {
    const { width: w, opening, cheek: c, height: h, foot, bar, offset, ribs } = p;
    g.rod("base.cast", "shell", [0, 0, 0], [0, 0.21 * h, 0], (w * foot) / 2, w * foot * 0.43);
    const fixed = -c,
      moving = opening + c / 2;
    g.box(
      "base.bridge",
      "shell",
      [(moving + fixed) / 2, h * 0.36, 0],
      [moving - fixed + c, h * 0.39, w * 0.56],
      6,
    );
    // The contact faces terminate exactly at x=0 and x=opening for every design.
    for (const side of [-1, 1]) {
      const x = side < 0 ? -c / 2 - 4 : moving + 4;
      g.box("jaw.body" + String(side), "shell", [x, h * 0.66, 0], [c, h * 0.68, w], 5);
      g.box(
        "jaw.plate" + String(side),
        "steel",
        [side < 0 ? -2 : opening + 2, h * 0.88, 0],
        [4, 0.24 * h, w],
        1,
      );
    }
    const end = moving + c / 2 + 42;
    g.rod("lead.screw", "steel", [fixed, h * 0.39, 0], [end, h * 0.39, 0], 10);
    g.rod("lead.hub", "accent", [end - 19, h * 0.39, 0], [end + 8, h * 0.39, 0], 16);
    g.rod(
      "lead.bar",
      "steel",
      [end, h * 0.39, bar * (offset - 0.5)],
      [end, h * 0.39, bar * (offset + 0.5)],
      5,
    );
    for (const side of [-1, 1])
      g.oval(
        "lead.stop" + String(side),
        "steel",
        [end, h * 0.39, bar * (offset + side * 0.5)],
        [8, 8, 8],
        1,
      );
    for (let i = 0; i < ribs; i++)
      g.box(
        "jaw.rib" + String(i),
        "accent",
        [moving + c / 2 + 5, h * 0.82, w * 0.87 * ((i + 0.5) / ribs - 0.5)],
        [4, h * 0.21, (w * 0.34) / ribs],
        0.8,
        0,
      );

    if (!g.interactive) return;
    // Treat the movable jaw and its handle as a carriage. The two exposed
    // spans telescope about their own fixed ends instead of pulling the
    // foot across the worktop. Plate faces remain exactly 0..170 mm apart.
    const initial = opening / 170;
    const jaw = [
      "jaw.body1",
      "jaw.plate1",
      "lead.hub",
      "lead.bar",
      "lead.stop-1",
      "lead.stop1",
      ...Array.from({ length: ribs }, (_, i) => "jaw.rib" + String(i)),
    ];
    g.joint({
      id: "gap",
      path: ["jaw"],
      label: "Jaw opening",
      initial,
      durationTicks: 96,
      stops: detents(["Clamped", "One-quarter", "Half", "Three-quarters", "Fully open"], initial),
      motions: [
        ...jaw.map((root) => ({ root, kind: "translate" as const, delta: [170, 0, 0] as const })),
        {
          root: "base.bridge",
          kind: "axialScale",
          anchor: [fixed - c / 2, 0, 0],
          axis: [1, 0, 0],
          initialScale: 1,
          finalScale: 1 + 170 / (2.5 * c),
        },
        {
          root: "lead.screw",
          kind: "axialScale",
          anchor: [fixed, 0, 0],
          axis: [1, 0, 0],
          initialScale: 1,
          finalScale: 1 + 170 / (2 * c + 42),
        },
      ],
    });
  },
});
