import { article } from "../../technical/builder";

/** Open clamshell notebook with an actual pivot, key deck, hinge barrels, trackpad and panel. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "laptop",
  name: "Laptop computer",
  description:
    "Open clamshell notebook with an actual pivot, key deck, hinge barrels, trackpad and panel.",
  category: "Electronics",
  axes: {
    width: [237, 445, 344, 1, "mm", "Case width."],
    depth: [165, 310, 237, 1, "mm", "Base depth."],
    thickness: [8, 34, 15, 1, "mm", "Bottom case thickness."],
    screenHeight: [140, 300, 212, 1, "mm", "Display housing height."],
    rim: [4, 26, 11, 1, "mm", "Display border."],
    columns: [10, 18, 14, 1, "", "Keys across the deck."],
    rows: [4, 7, 6, 1, "", "Number of key rows."],
    padWidth: [55, 167, 114, 1, "mm", "Touchpad width."],
    hinges: [1, 4, 2, 1, "", "Number of coaxial hinge knuckles."],
  },
  examples: [
    [
      "Silver notebook",
      "Balanced ultrabook with a large multi-touch pad.",
      { paint: 0x9ea9b6, trim: 0x283242, metallic: 0.77 },
    ],
    [
      "Field terminal",
      "Thick rubberised edge and four knuckles.",
      {
        width: 390,
        depth: 278,
        thickness: 28,
        rim: 20,
        hinges: 4,
        paint: 0x42574b,
        trim: 0xffac41,
      },
    ],
    [
      "Netbook",
      "Compact body with a narrow touch surface.",
      {
        width: 246,
        depth: 174,
        screenHeight: 152,
        padWidth: 70,
        columns: 11,
        rows: 5,
        paint: 0xd3b591,
        trim: 0x27575c,
      },
    ],
  ],
  make(g, p) {
    const {
      width: w,
      depth: d,
      thickness: t,
      screenHeight,
      rim: r,
      columns,
      rows,
      padWidth,
      hinges,
    } = p;
    g.box("base.deck", "shell", [0, t / 2, 0], [w, t, d], 3);
    const pivot = -d / 2 + 6;
    // The static archive represents the old upright display. The actuated
    // assembly needs a real barrel axis and room for the key deck with the
    // lid closed. Limit its height to the footprint at synthesis time.
    const h = g.interactive ? Math.min(screenHeight, d - 16) : screenHeight;
    const hingeY = g.interactive ? t + 11 : t;
    const coverZ = g.interactive ? pivot + 6 : pivot;
    if (g.interactive)
      g.hinge("screen", "Laptop lid", [0, hingeY, coverZ], [-1, 0, 0], Math.PI / 2, ["lid"], 1);
    g.box("lid.cover", "shell", [0, hingeY + h / 2, coverZ], [w, h, 10], 3);
    g.box("lid.screen", "screen", [0, hingeY + h / 2, coverZ + 5], [w - 2 * r, h - 2 * r, 3], 1);
    g.box("input.pad", "accent", [0, t + 0.4, d * 0.298], [padWidth, 1, d * 0.28], 0.25);
    for (let i = 0; i < hinges; i++) {
      const x = ((i + 0.5) / hinges - 0.5) * w;
      if (g.interactive)
        g.box(
          "hinge.mount" + String(i),
          "steel",
          [x, t + 2.5, coverZ],
          [(w * 0.43) / hinges, 5, 10],
          1,
        );
      g.rod(
        "hinge.barrel" + String(i),
        "steel",
        [x - (w * 0.26) / hinges, hingeY, pivot + 6],
        [x + (w * 0.26) / hinges, hingeY, pivot + 6],
        6,
      );
    }
    // A continuous well survives on the distant recipe. Only the close inspector pays for each key bevel.
    g.box("input.well", "ink", [0, t, -0.135 * d], [0.91 * w, 1.5, d * 0.5]);
    for (let row = 0; row < rows; row++)
      for (let k = 0; k < columns; k++) {
        const x = ((k + 0.5) / columns - 0.5) * w * 0.9,
          z = ((row + 0.5) / rows - 0.5) * d * 0.49 - 0.135 * d;
        g.box(
          "input.r" + String(row) + "c" + String(k),
          row === 0 && k === 0 ? "accent" : "rubber",
          [x, t + 1.7, z],
          [(w * 0.82) / columns, 2.5, (d * 0.435) / rows],
          0.6,
          1,
        );
      }
    g.rod(
      "lid.camera",
      "ink",
      [0, hingeY + h - r / 2, coverZ + 5],
      [0, hingeY + h - r / 2, coverZ + 7],
      1.7,
      1.7,
      0,
      true,
    );
    g.display("lid.screen");
  },
});
