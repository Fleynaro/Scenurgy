import { design } from "../../home/design";
import { add, type P } from "../../home/forge";

export default design({
  id: "toothbrush",
  category: "bath",
  name: "Toothbrush",
  description: "A contoured handle and angled neck terminating in tufts cut to a curved profile.",
  tags: ["teeth", "bristles", "brush"],
  palette: [0x307689, 0xd7eeec, 0xe87744],
  controls: {
    length: [114, 81, 143, "Grip length.", "mm"],
    width: [17, 12, 24, "Stock width.", "mm"],
    height: [10, 7, 14, "Grip thickness.", "mm"],
    neck: [46, 31, 64, "Reach of the neck.", "mm"],
    head: [31, 22, 39, "Brush head length.", "mm"],
    span: [12, 9, 17, "Brush head width.", "mm"],
    rise: [6, 0, 12, "Head lift.", "mm"],
    rows: [4, 3, 5, "Tuft rows across the head."],
    columns: [9, 6, 12, "Clumps along the head."],
    fibre: [11, 7, 15, "Nominal tuft height.", "mm"],
    wave: [2, 0, 4, "Extra fibre length at ends.", "mm"],
  },
  defaultName: "Curved bristles",
  examples: [
    [
      "Travel brush",
      "Narrow flat topped head.",
      { length: 85, width: 13, neck: 35, head: 25, columns: 7, wave: 0, body: 0x94423d },
    ],
    [
      "Comfort grip",
      "Wide grip and dense tufts.",
      {
        length: 126,
        width: 22,
        height: 13,
        head: 36,
        span: 16,
        rows: 5,
        columns: 11,
        body: 0x355572,
        trim: 0x7fbc8c,
      },
    ],
  ],
  draw(f, p) {
    const { length: l, width: w, height: h, head: d, span: b } = p;
    const x = p.neck + d * 0.5,
      y = h / 2 + p.rise;
    f.panel("handle", "resin", [-l / 2, h / 2, 0], [l, h, w], w * 0.47);
    f.panel("grip", "stripe", [-0.55 * l, h, 0], [0.57 * l, 2, w * 0.73], w * 0.3);
    f.rod("neck", "resin", [-3, h / 2, 0], [p.neck + 4, y, 0], 4.5, 3.2);
    f.panel("head", "resin", [x, y, 0], [d, 6, b], b * 0.48);
    // Size tufts from the smaller pitch. A parabola lifts the outer columns
    // without adding vertices to the flat middle of the brush.
    const r = 0.39 * Math.min(b / p.rows, d / p.columns);
    for (let i = 0; i < p.rows; i++)
      for (let j = 0; j < p.columns; j++) {
        const t = (j + 0.5) / p.columns - 0.5;
        const pos: P = [x + t * d * 0.85, y + 3, b * ((i + 0.5) / p.rows - 0.5) * 0.85];
        f.rod(
          "tuft." + String(i) + "." + String(j),
          j % 3 === 0 ? "stripe" : "fibre",
          pos,
          add(pos, [0, p.fibre + 4 * t * t * p.wave, 0]),
          r,
          r,
          ([8, 5, 3] as const)[f.level],
        );
      }
  },
});
