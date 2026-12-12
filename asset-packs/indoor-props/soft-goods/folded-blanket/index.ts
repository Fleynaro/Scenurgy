import { design } from "../../home/design";
import { pair } from "../../home/forge";

export default design({
  id: "folded-blanket",
  category: "soft-goods",
  name: "Folded blanket",
  description:
    "A thick folded blanket with alternating rolled folds, inset layers and woven border stripes.",
  tags: ["bed", "blanket", "quilt", "linen"],
  palette: [0xb08069, 0xefe0b6, 0x54443c],
  controls: {
    length: [673, 317, 988, "Folded length.", "mm"],
    width: [468, 191, 651, "Folded width.", "mm"],
    layers: [4, 2, 7, "Visible overlapping layers."],
    loft: [29, 13, 57, "Thickness per layer.", "mm"],
    offset: [11, 0, 29, "Offset of the fold on successive layers.", "mm"],
    rounding: [39, 13, 71, "Corner radius.", "mm"],
    stripes: [3, 0, 6, "Top border stripe count."],
    spacing: [19, 9, 28, "Separation of stripe centres.", "mm"],
    trimWidth: [9, 4, 12, "Width of inset strands.", "mm"],
  },
  defaultName: "Cedar quilt",
  examples: [
    [
      "Guest linen",
      "Two thin folds and a restrained border.",
      {
        layers: 2,
        loft: 18,
        offset: 4,
        length: 444,
        width: 283,
        body: 0xefe3d3,
        accent: 0x455f87,
        stripes: 2,
      },
    ],
    [
      "Winter throw",
      "Large high loft stack with strong edge contrast.",
      { layers: 6, loft: 42, offset: 17, width: 516, stripes: 5, body: 0x85453e, accent: 0x4d2531 },
    ],
  ],
  draw(f, p) {
    const { length: l, width: w, loft: h } = p;
    // Alternating edge rolls span adjacent layers. Offsetting the rigidly folded
    // sheets along X keeps their return surfaces tangent at both ends.
    const X = (i: number) => p.offset * ((i % 2) - 0.5);
    for (let i = 0; i < p.layers; i++) {
      const x = X(i);
      f.panel(
        "fold." + String(i),
        i % 2 ? "cloth" : "lining",
        [x, (i + 0.5) * h, 0],
        [l, h * 0.97, w],
        p.rounding,
      );
      if (i + 1 < p.layers) {
        const z = (i % 2 ? 1 : -1) * (w * 0.5 - h * 0.16);
        f.rod(
          "return." + String(i),
          "cloth",
          [-l * 0.5 + p.rounding, (i + 1) * h, z],
          [l * 0.5 - p.rounding, (i + 1) * h, z],
          h * 0.78,
          h * 0.78,
          f.sides,
        );
      }
    }
    for (const s of pair)
      for (let i = 0; i < p.stripes; i++) {
        const step = Math.min(p.spacing, (l * 0.37) / Math.max(1, p.stripes));
        f.panel(
          "stripe." + String(s) + "." + String(i),
          "seam",
          [X(p.layers - 1) + s * (l * 0.46 - i * step), (p.layers - 0.015) * h, 0],
          [Math.min(p.trimWidth, 0.82 * step), 2, w - 2 * p.rounding],
          2,
        );
      }
  },
});
