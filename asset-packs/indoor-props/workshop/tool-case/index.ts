import { article } from "../../technical/builder";

/** Moulded carry box with separate halves, raised grip, latch plates and strengthening ribs. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "tool-case",
  name: "Tool case",
  description:
    "Moulded carry box with separate halves, raised grip, latch plates and strengthening ribs.",
  category: "Workshop",
  axes: {
    width: [215, 685, 421, 1, "mm", "Span of the lid."],
    depth: [123, 405, 233, 1, "mm", "Front to back span."],
    height: [84, 327, 181, 1, "mm", "Case height before handle."],
    lidShare: [0.16, 0.61, 0.33, 0.01, "", "Fraction of the total height occupied by the lid."],
    catches: [1, 5, 2, 1, "", "Number of locking tabs across the lid."],
    ribs: [0, 12, 6, 1, "", "Moulded ribs across the front panel."],
    lift: [16, 123, 52, 1, "mm", "Inside height of the carrying loop."],
    gripWidth: [0.22, 0.8, 0.44, 0.01, "", "Carrying loop width relative to the case."],
  },
  examples: [
    [
      "Repair case",
      "Two bright catches with a raised handle.",
      { paint: 0x303c46, trim: 0xeb9a32 },
    ],
    [
      "Instrument box",
      "Small shallow case with a single catch.",
      {
        width: 253,
        depth: 153,
        height: 109,
        catches: 1,
        lift: 33,
        ribs: 1,
        paint: 0x627865,
        trim: 0xc3aa72,
      },
    ],
    [
      "Large tool chest",
      "Four catches, raised lid and reinforced face.",
      {
        width: 618,
        depth: 384,
        height: 271,
        lift: 95,
        catches: 4,
        ribs: 11,
        paint: 0x9d372e,
        trim: 0xe7c77a,
      },
    ],
  ],
  make(g, p) {
    const { width: w, depth: d, height: h, lidShare, catches, ribs, lift, gripWidth } = p;
    const seam = h * (1 - lidShare),
      z = d / 2,
      b = w * gripWidth;
    if (!g.interactive) g.box("body.lower", "shell", [0, seam / 2, 0], [w, seam, d], 8);
    else {
      // The case is open upward behind its lid. Keep ribs and catches from
      // the existing design, with a simple protective foam liner underneath.
      const wall = Math.min(8, seam * 0.16);
      g.box("tray.bottom", "shell", [0, wall / 2, 0], [w, wall, d], 2);
      g.box(
        "tray.foam",
        "rubber",
        [0, wall * 1.37, 0],
        [w - wall * 2, wall * 0.74, d - wall * 2],
        1,
      );
      for (const side of [-1, 1]) {
        g.box(
          "tray.wall" + String(side),
          "shell",
          [(side * (w - wall)) / 2, seam / 2, 0],
          [wall, seam, d],
          2,
        );
        g.box(
          "tray.end" + String(side),
          "shell",
          [0, seam / 2, (side * (d - wall)) / 2],
          [w - wall * 2, seam, wall],
          2,
        );
      }
      g.hinge("lid", "Tool case lid", [0, seam, -z], [1, 0, 0], -1.86, [
        "body.lid",
        "body.seal",
        "carry",
        ...Array.from({ length: catches }, (_, i) => "latch.tab" + String(i)),
      ]);
    }
    g.box("body.lid", "shell", [0, (h + seam) / 2, 0], [w, h - seam, d], 8);
    g.box("body.seal", "rubber", [0, seam, 0], [w + 3, 7, d + 3], 2);
    for (const side of [-1, 1])
      g.box(
        "carry.upright" + String(side),
        "accent",
        [(side * b) / 2, h + lift / 2, 0],
        [16, lift, 25],
        3,
      );
    g.box("carry.grip", "rubber", [0, h + lift, 0], [b + 17, 16, 28], 6);
    for (let i = 0; i < catches; i++) {
      const x = w * 0.87 * ((i + 0.5) / catches - 0.5);
      const plateY = g.interactive ? seam - h * 0.112 : seam;
      g.box("latch.plate" + String(i), "steel", [x, plateY, z], [26, h * 0.224, 12], 2);
      g.box("latch.tab" + String(i), "accent", [x, seam, z + 7], [23, h * 0.184, 9], 2, 1);
    }
    for (let i = 0; i < ribs; i++)
      g.box(
        "body.rib" + String(i),
        "rubber",
        [w * 0.92 * ((i + 0.5) / ribs - 0.5), seam * 0.41, z],
        [(w * 0.39) / ribs, seam * 0.46, 7],
        2,
        1,
      );
  },
});
