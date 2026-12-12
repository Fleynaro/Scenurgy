import { design } from "../../home/design";
import { pair } from "../../home/forge";

export default design({
  id: "rug",
  category: "soft-goods",
  name: "Rug",
  description:
    "A woven floor rug with nested borders, raised diamond motifs, edge binding and terminal fringe.",
  tags: ["floor", "carpet", "textile"],
  palette: [0x873e36, 0xd5ac69, 0x264352],
  controls: {
    length: [2040, 940, 3210, "Length without tassels.", "mm"],
    width: [1370, 660, 2130, "Width across the binding.", "mm"],
    pile: [17, 7, 31, "Pile depth.", "mm"],
    corner: [23, 6, 76, "Corner radius.", "mm"],
    border: [64, 28, 103, "Width of the woven border.", "mm"],
    lines: [3, 1, 5, "Border line count."],
    motifs: [5, 1, 9, "Diamond columns across the rug."],
    rows: [3, 1, 6, "Number of rows along Z."],
    fill: [79, 44, 91, "Motif size relative to pitch.", "%"],
    fringe: [89, 0, 167, "Optional tassel length.", "mm"],
    tufts: [29, 12, 53, "Tassels per end."],
  },
  defaultName: "Caravan rug",
  examples: [
    [
      "Manor runner",
      "Long narrow body with one row of crests.",
      {
        length: 2970,
        width: 848,
        rows: 1,
        motifs: 7,
        border: 91,
        lines: 4,
        fringe: 121,
        body: 0x2d4b73,
        trim: 0x93312e,
      },
    ],
    [
      "Wool bedside mat",
      "Short two-row mat and no fringe.",
      {
        length: 1330,
        width: 824,
        rows: 2,
        motifs: 3,
        fringe: 0,
        pile: 29,
        lines: 2,
        body: 0xc1a782,
        accent: 0x644a36,
      },
    ],
  ],
  draw(f, p) {
    const { width: w, length: l, pile: h, border: b } = p;
    f.panel("pile", "cloth", [0, h * 0.5, 0], [l, h, w], p.corner);
    for (const s of pair) {
      for (let i = 0; i < p.lines; i++) {
        const u = ((i + 0.5) * b) / p.lines;
        f.panel(
          "long." + String(s) + "." + String(i),
          i % 2 ? "seam" : "lining",
          [0, h, s * (w * 0.5 - u)],
          [l - 2 * u, 1, (b * 0.48) / p.lines],
        );
        f.panel(
          "short." + String(s) + "." + String(i),
          i % 2 ? "seam" : "lining",
          [s * (l * 0.5 - u), h, 0],
          [(b * 0.48) / p.lines, 1, w - 2 * u],
        );
      }
      if (p.fringe && f.level < 2)
        for (let j = 0; j < p.tufts; j++) {
          const z = (w - 2 * p.corner) * ((j + 0.5) / p.tufts - 0.5);
          f.rod(
            "tassel." + String(s) + "." + String(j),
            "cord",
            [s * (l * 0.5 - 6), h * 0.37, z],
            [s * (l * 0.5 + p.fringe), h * 0.24, z + 6 * Math.sin(j * 3.6)],
            Math.min(h * 0.38, 8),
          );
        }
    }
    // The centred diamonds scale inside the usable field. Two triangles per
    // side keep dense motifs economical even on long multi-row runners.
    const dx = (l - 2 * b) / p.motifs,
      dz = (w - 2 * b) / p.rows;
    for (let i = 0; i < p.motifs; i++)
      for (let j = 0; j < p.rows; j++) {
        const x = (i + 0.5 - p.motifs * 0.5) * dx,
          z = (j + 0.5 - p.rows * 0.5) * dz;
        for (let k = 0; k < (f.level === 2 ? 1 : 2); k++) {
          const t = p.fill * 0.005 * (1 - k * 0.38);
          f.sheet(
            "motif." + String(i) + "." + String(j) + "." + String(k),
            k ? "seam" : "lining",
            2,
            1,
            (u, v) => [
              x + dx * t * (2 * u - 1),
              h + 1 + k * 0.8,
              z + dz * t * (2 * v - 1) * (1 - Math.abs(2 * u - 1)),
            ],
          );
        }
      }
  },
});
