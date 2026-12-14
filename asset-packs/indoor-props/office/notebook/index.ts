import { article } from "../../technical/builder";

/** Closed notebook with recessed page block, cover boards, optional wire binding, ribbon and strap. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "notebook",
  name: "Bound notebook",
  description:
    "Closed notebook with recessed page block, cover boards, optional wire binding, ribbon and strap.",
  category: "Office",
  axes: {
    width: [75, 319, 154, 1, "mm", "Cover width."],
    length: [114, 424, 214, 1, "mm", "Cover length."],
    pages: [28, 503, 181, 1, "", "Leaf count."],
    sheet: [0.06, 0.23, 0.11, 0.01, "mm", "Leaf thickness in millimetres."],
    cover: [1, 8, 3, 1, "mm", "Thickness of each outer board."],
    loops: [0, 32, 14, 1, "", "Number of spiral binding loops. Zero gives a cloth spine."],
    strap: [0, 25, 9, 1, "mm", "Elastic strap width. Zero omits it."],
    ribbon: [0, 61, 27, 1, "mm", "Length of the ribbon visible beyond the page edge."],
  },
  examples: [
    [
      "Travel notebook",
      "Wire loops, elastic closure and a contrasting ribbon.",
      { paint: 0x315760, trim: 0xd19756 },
    ],
    [
      "Leather ledger",
      "Many leaves, broad boards, cloth spine and a long bookmark.",
      {
        width: 231,
        length: 334,
        pages: 358,
        sheet: 0.15,
        loops: 0,
        strap: 0,
        ribbon: 43,
        cover: 5,
        paint: 0x6f3d2f,
        trim: 0xc1a76d,
      },
    ],
    [
      "Reporter pad",
      "Short, narrow, thin pad with dense wire loops.",
      {
        width: 95,
        length: 169,
        pages: 65,
        sheet: 0.08,
        cover: 1,
        loops: 23,
        strap: 0,
        ribbon: 0,
        paint: 0xc6a561,
        trim: 0x415258,
      },
    ],
  ],
  make(g, p) {
    const { width: w, length: d, pages, sheet, cover: t, loops, strap, ribbon } = p;
    const h = pages * sheet + 2 * t;
    g.box("book.leaves", "paper", [0, h / 2, 0], [w - 6, h - 2 * t, d - 6], 0.7);
    // A retained wire-bound cover pivots just beyond its loops. Preserve
    // the original outer board as a fixed spine tab beneath those loops.
    const tab = g.interactive
      ? loops
        ? Math.min(Math.max(4, h * 0.5 + 2), w * 0.22) + 2.5
        : 4.5
      : 0;
    if (g.interactive)
      g.box("binding.tab", "shell", [(tab - w) / 2, h - t / 2, 0], [tab, t, d], 0.7);
    for (const side of [-1, 1])
      g.box(
        "book.board" + String(side),
        "shell",
        [side === 1 ? tab / 2 : 0, h / 2 + (side * (h - t)) / 2, 0],
        [side === 1 ? w - tab : w, t, d],
        0.72,
      );
    // Page count affects the true thickness. Bound micro-detail with at most nine
    // visible gatherings instead of generating hundreds of coplanar sheet meshes.
    const groups = Math.min(9, Math.floor(pages / 20));
    for (let i = 0; i < groups; i++)
      g.box(
        "paper.edge" + String(i),
        "dial",
        [w / 2 - 3, t + ((h - 2 * t) * (i + 0.5)) / groups, 0],
        [0.57, 0.32, d - 7],
        0,
        i % 2 ? 0 : 1,
      );
    if (!loops) g.box("binding.spine", "fabric", [-w / 2, h / 2, 0], [9, h, d], 2);
    for (let i = 0; i < loops; i++) {
      const radius = Math.max(4, h * 0.5 + 2);
      g.loop(
        "binding.loop" + String(i),
        "steel",
        [-w / 2, h / 2, ((i + 0.5) * d) / loops - d / 2],
        "xy",
        Math.min(radius, w * 0.22),
        radius,
        1.2,
        i % 2 ? 0 : 1,
      );
    }
    if (strap && g.interactive) {
      // The band is a strap, not a solid block through the paper. Unhook
      // it sideways before the board moves, then park at the page edge.
      const width = Math.min(strap, w * 0.19);
      const x = w * 0.35;
      for (const s of [-1, 1]) {
        g.box(
          "elastic.cross" + String(s),
          "accent",
          [x, h / 2 + s * (h + 1) * 0.5, 0],
          [width, 1, d + 2],
          0.3,
        );
        g.box(
          "elastic.return" + String(s),
          "accent",
          [x, h / 2, s * (d + 1) * 0.5],
          [width, h, 1],
          0.3,
        );
      }
    } else if (strap)
      g.box(
        "closure.elastic",
        "accent",
        [w * 0.35, h / 2, 0],
        [Math.min(strap, w * 0.19), h + 2, d + 2],
        0.7,
      );
    if (ribbon)
      g.box(
        "closure.bookmark",
        "accent",
        [w * 0.09, h * 0.51, d * 0.5 + ribbon * 0.5 - 4],
        [11, 0.53, ribbon + 8],
        0.24,
        1,
      );
    if (g.interactive) {
      g.joint({
        id: "open",
        path: ["cover"],
        label: "Open notebook",
        durationTicks: 70,
        initial: 0,
        motions: [
          ...(strap
            ? [
                {
                  root: "elastic",
                  kind: "translate" as const,
                  delta: [w * 0.17 + Math.min(strap, w * 0.19) / 2, 0, 0] as const,
                  phase: [0, 0.25] as const,
                },
              ]
            : []),
          {
            root: "book.board1",
            kind: "hinge",
            pivot: [tab - w / 2, h, 0],
            axis: [0, 0, 1],
            radians: Math.PI * 0.85,
            phase: [strap ? 0.25 : 0, 1],
          },
        ],
      });
    }
  },
});
