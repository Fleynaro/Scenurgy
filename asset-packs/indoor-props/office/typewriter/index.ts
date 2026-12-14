import { detents } from "../../technical/detents";
import { article } from "../../technical/builder";

/** Mechanical writing machine with a raised platen, carriage knobs, type basket and stepped round keys. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "typewriter",
  name: "Typewriter",
  description:
    "Mechanical writing machine with a raised platen, carriage knobs, type basket and stepped round keys.",
  category: "Office",
  axes: {
    width: [258, 525, 389, 1, "mm", "Width of the machine."],
    depth: [202, 431, 316, 1, "mm", "Front to rear span."],
    height: [73, 213, 127, 1, "mm", "Height at the rear of the sloped deck."],
    columns: [8, 16, 12, 1, "", "Key columns per row."],
    rows: [3, 5, 4, 1, "", "Key rows before the space bar."],
    platen: [11, 38, 24, 1, "mm", "Carriage roller radius."],
    paper: [0, 331, 158, 1, "mm", "Visible paper above the roller. Zero removes it."],
    margin: [0.05, 0.22, 0.13, 0.01, "", "Left and right paper margins relative to the carriage."],
    lever: [0, 117, 65, 1, "mm", "Carriage return projection."],
  },
  examples: [
    [
      "Newsroom",
      "Cream paper, dark shell, round keys and a carriage return.",
      { paint: 0x25333d, trim: 0xd5b37f, metallic: 0.42 },
    ],
    [
      "Portable",
      "Small frame with a short platen and no paper.",
      {
        width: 301,
        depth: 234,
        height: 93,
        columns: 10,
        rows: 3,
        paper: 0,
        lever: 34,
        paint: 0x617e68,
        trim: 0xe3d9bf,
      },
    ],
    [
      "Ledger machine",
      "Large cast body with five rows and a wide sheet.",
      {
        width: 505,
        depth: 398,
        height: 161,
        columns: 15,
        rows: 5,
        margin: 0.06,
        paper: 247,
        paint: 0x5d2d32,
        trim: 0xc39a59,
      },
    ],
  ],
  make(g, p) {
    const { width: w, depth: d, height: h, columns, rows, platen: r, paper, margin, lever } = p;
    const z = -d * 0.37,
      y = h + r * 0.74;
    g.wedge("frame.deck", "shell", [0, 0, -d * 0.5], [0, 0, d * 0.5], w, w * 0.92, h, h * 0.23);
    g.rod("carriage.platen", "rubber", [-w * 0.5, y, z], [w * 0.5, y, z], r);
    for (const side of [-1, 1])
      g.rod(
        "carriage.knob" + String(side),
        "accent",
        [side * w * 0.49, y, z],
        [side * w * 0.55, y, z],
        r * 0.74,
      );
    if (paper)
      g.box(
        "carriage.sheet",
        "paper",
        [0, y + paper / 2, z - r * 0.65],
        [w * (1 - 2 * margin), paper, 1.5],
        0.41,
      );
    if (lever)
      g.rod(
        "carriage.lever",
        "steel",
        [-w * 0.45, y, z],
        [-w * 0.49 - lever, y + 27, z + lever * 0.68],
        4.8,
      );
    g.box("basket.ribbon", "accent", [0, h * 0.836, -d * 0.21], [w * 0.71, h * 0.12, d * 0.09], 4);
    // Sample deck height analytically at each transverse bank rather than borrowing
    // a fixed set of keyboard coordinates. Every stem terminates below its own cap.
    const keyRadius = Math.min((w * 0.376) / columns, (d * 0.209) / rows);
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < columns; i++) {
        const x = w * (0.836 * ((i + 0.5) / columns - 0.5) + 0.009 * (row % 2)),
          k = (row + 0.5) / rows;
        const z = d * (k * 0.48 - 0.123),
          top = h * (1 - 0.77 * (z / d + 0.5)),
          name = "keys.row" + String(row) + "key" + String(i);
        g.rod(
          name + ".stem",
          "steel",
          [x, top - 5, z],
          [x, top + 12, z],
          keyRadius * 0.46,
          keyRadius * 0.46,
          1,
          true,
        );
        g.rod(
          name + ".cap",
          "dial",
          [x, top + 9, z],
          [x, top + 14, z],
          keyRadius,
          keyRadius,
          1,
          true,
        );
        g.box(name + ".glyph", "ink", [x, top + 14, z], [keyRadius * 0.81, 1, 1.5], 0, 0);
      }
    g.box("keys.space", "accent", [0, h * 0.31 + 6, d * 0.43], [w * 0.43, 13, d * 0.07], 3);

    if (!g.interactive) return;
    // Keep the roller, paper and both knobs together. The usable run ends
    // at the paper margins, not at the ends of the outer casting.
    g.joint({
      id: "feed",
      path: ["carriage"],
      label: "Carriage position",
      initial: 0.5,
      durationTicks: 65,
      stops: detents(["Left margin", "Centre", "Right margin"]),
      motions: [{ root: "carriage", kind: "translate", delta: [w * (1 - 2 * margin), 0, 0] }],
    });
  },
});
