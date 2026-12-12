import { design } from "../../home/design";
import { pair } from "../../home/forge";

export default design({
  id: "picture-frame",
  category: "decor",
  name: "Picture frame",
  description:
    "A framed paper mount with stepped trim, individual relief pins and an optional sunrise print.",
  tags: ["wall", "frame", "art", "picture"],
  palette: [0x693923, 0xf6e5c5, 0xd29b54],
  controls: {
    width: [368, 181, 717, "Outside width.", "mm"],
    height: [442, 192, 832, "Outside height.", "mm"],
    stock: [33, 15, 47, "Width of wooden rails.", "mm"],
    thickness: [29, 17, 52, "Distance from the wall.", "mm"],
    mat: [23, 4, 32, "Border around paper print.", "mm"],
    steps: [3, 1, 5, "Nested trim mouldings."],
    studs: [7, 0, 12, "Inset studs on each long edge."],
    sun: [46, 0, 83, "Radius of the printed sun relative to paper.", "%"],
    horizon: [38, 21, 65, "Height of the lower print band.", "%"],
  },
  defaultName: "Gallery sunrise",
  examples: [
    [
      "Plain paper mount",
      "Neat thin rails and no graphic.",
      { sun: 0, studs: 0, steps: 1, body: 0x263237, trim: 0xa4a4a1, stock: 19 },
    ],
    [
      "Manor print",
      "Wide carved frame and a deep cream mat.",
      { width: 544, height: 385, stock: 43, mat: 31, steps: 5, studs: 10, sun: 65, body: 0x452a21 },
    ],
  ],
  draw(f, p) {
    const { width: w, height: h, stock: b, thickness: d } = p;
    // All four sides derive from the exact outside dimensions. A shared local
    // frame keeps the mitre positions and relief lines stable when rotated.
    const x = w / 2 - b,
      y = h / 2 - b;
    f.panel("back", "wood", [0, h / 2, 0], [w, h, d * 0.47], 5);
    f.panel("mount", "paper", [0, h / 2, d * 0.3], [2 * x, 2 * y, d * 0.18], 2);
    for (const s of pair) {
      f.panel("post." + String(s), "wood", [(s * (w - b)) / 2, h / 2, d / 2], [b, h, d], 4);
      f.panel(
        "rail." + String(s),
        "wood",
        [0, h / 2 + (s * (h - b)) / 2, d / 2],
        [w - 2 * b, b, d],
        3,
      );
      for (let i = 0; i < p.steps; i++) {
        const q = (b * (i + 0.5)) / p.steps;
        f.rod(
          "post-line." + String(s) + "." + String(i),
          "inlay",
          [s * (x + q), b - q, d],
          [s * (x + q), h - b + q, d],
          2.3,
        );
        f.rod(
          "rail-line." + String(s) + "." + String(i),
          "inlay",
          [-x - q, h * 0.5 + s * (y + q), d],
          [x + q, h * 0.5 + s * (y + q), d],
          2.3,
        );
      }
      if (f.level < 2)
        for (let j = 0; j < p.studs; j++)
          f.orb(
            "stud." + String(s) + "." + String(j),
            "edge",
            [s * (x + b * 0.5), b + (2 * y * (j + 0.5)) / p.studs, d + 2],
            [4, 4, 2],
            true,
          );
    }
    if (p.sun) {
      const X = x - p.mat,
        Y = y - p.mat,
        z = d * 0.39;
      const radius = Math.min(X, Y) * p.sun * 0.009;
      const level = h / 2 + Y * (p.horizon * 0.02 - 1);
      f.rod("print.sun", "ink", [0, h / 2, z], [0, h / 2, z + 1], radius, radius, f.sides);
      f.panel(
        "print.foreground",
        "print",
        [0, (h / 2 - Y + level) / 2, z + 1.4],
        [2 * X, level - h / 2 + Y, 0.5],
      );
    }
  },
});
