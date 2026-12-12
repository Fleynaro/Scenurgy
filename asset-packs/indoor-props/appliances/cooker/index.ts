import { article } from "../../technical/builder";

/** Oven with ceramic cooktop rings, control rail, plinth and an independent warming drawer. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "cooker",
  name: "Freestanding cooker",
  description:
    "Oven with ceramic cooktop rings, control rail, plinth and an independent warming drawer.",
  category: "Appliances",
  axes: {
    width: [465, 1140, 635, 1, "mm", "Cooktop width."],
    height: [650, 1120, 875, 1, "mm", "Finished hob height."],
    depth: [420, 840, 625, 1, "mm", "Counter depth."],
    columns: [1, 4, 2, 1, "", "Heating zones per row."],
    rows: [1, 3, 2, 1, "", "Number of heating rows."],
    drawer: [0, 219, 143, 1, "mm", "Lower warming compartment height; zero removes it."],
    dialCount: [1, 9, 6, 1, "", "Rotary controls on the front console."],
    guard: [0, 170, 51, 1, "mm", "Raised rear splash guard."],
  },
  examples: [
    [
      "Family range",
      "Four zones and a warming drawer.",
      { paint: 0xc0c5cc, trim: 0xad5746, metallic: 0.61 },
    ],
    [
      "Studio oven",
      "Two zones on a compact narrow appliance.",
      {
        width: 485,
        height: 760,
        columns: 1,
        dialCount: 3,
        drawer: 0,
        guard: 0,
        paint: 0xe5dcba,
        trim: 0x477356,
      },
    ],
    [
      "Wide kitchen",
      "Six zones and a high splash guard.",
      {
        width: 960,
        columns: 3,
        rows: 2,
        dialCount: 8,
        guard: 139,
        paint: 0x273038,
        trim: 0xf1b457,
      },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, depth: d, columns, rows, drawer, dialCount, guard } = p;
    const z = d / 2,
      opening = h * 0.8 - drawer;
    g.box("case.body", "shell", [0, h / 2, 0], [w, h, d], 10);
    g.box("hob.glass", "ink", [0, h, 0], [w - 15, 9, d - 14], 3);
    if (guard) g.box("hob.guard", "shell", [0, h + guard / 2, -z + 8], [w, guard, 19], 5);
    // The smaller cell dimension limits the ring. Three zones never overlap on a compact hob.
    const r = Math.min(w / columns, d / rows) * 0.382;
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < columns; i++) {
        const x = w * ((i + 0.5) / columns - 0.5),
          a = d * ((row + 0.5) / rows - 0.5);
        g.loop(
          "hob.row" + String(row) + "zone" + String(i),
          "steel",
          [x, h + 5, a],
          "xz",
          r,
          r,
          2.5,
        );
        g.loop(
          "hob.row" + String(row) + "inner" + String(i),
          "accent",
          [x, h + 5, a],
          "xz",
          r * 0.72,
          r * 0.72,
          1.8,
          1,
        );
      }
    g.box(
      "oven.seal",
      "rubber",
      [0, h * 0.058 + drawer + opening * 0.5, z],
      [w * 0.94, opening, 24],
      7,
    );
    g.box(
      "oven.window",
      "screen",
      [0, h * 0.058 + drawer + opening * 0.43, z + 12],
      [w * 0.78, opening * 0.62, 7],
      3,
    );
    g.box(
      "oven.pull",
      "steel",
      [0, h * 0.058 + drawer + opening * 0.882, z + 27],
      [w * 0.82, 26, 47],
      6,
    );
    if (drawer)
      g.box("drawer.panel", "shell", [0, h * 0.041 + drawer / 2, z], [w * 0.93, drawer, 22], 7);
    for (let i = 0; i < dialCount; i++) {
      const x = w * 0.9 * ((i + 0.5) / dialCount - 0.5),
        knob = Math.min(28, (w * 0.35) / dialCount);
      g.rod("control.dial" + String(i), "rubber", [x, h * 0.92, z], [x, h * 0.92, z + 31], knob);
      g.box(
        "control.mark" + String(i),
        "accent",
        [x, h * 0.92 + knob * 0.42, z + 32],
        [4, knob * 0.74, 3],
        0,
        0,
      );
    }
  },
});
