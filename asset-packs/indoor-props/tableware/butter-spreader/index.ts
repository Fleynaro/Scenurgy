import { design } from "../../home/design";

export default design({
  id: "butter-spreader",
  category: "tableware",
  name: "Butter spreader",
  description: "A blunt table spreader with rounded paddle, contrasting bolster and flush studs.",
  tags: ["butter", "spreader", "knife", "cutlery", "table"],
  palette: [0xc2c2c4, 0x6f3b25, 0xc99846],
  controls: {
    paddle: [82, 54, 111, "Length of the rounded serving paddle.", "mm"],
    width: [22, 16, 33, "Width at the broad end.", "mm"],
    thickness: [4, 3, 6, "Constant thickness.", "mm"],
    rounding: [10, 4, 16, "Plan corner radius.", "mm"],
    handle: [102, 75, 146, "Grip length.", "mm"],
    grip: [20, 15, 28, "Grip width.", "mm"],
    rise: [10, 7, 14, "Grip thickness.", "mm"],
    bolster: [13, 8, 21, "Collar length.", "mm"],
    pins: [3, 0, 5, "Decorative stud count."],
  },
  defaultName: "Breakfast spreader",
  examples: [
    [
      "Ivory service",
      "Broad rounded paddle and light short grip.",
      { paddle: 62, width: 29, rounding: 14, accent: 0xe6dabd, pins: 1, handle: 85 },
    ],
    [
      "Rustic set",
      "Long wooden grip and a wide collar.",
      { paddle: 97, handle: 138, bolster: 19, grip: 27, pins: 4, accent: 0x50301b },
    ],
  ],
  draw(f, p) {
    const { paddle: l, handle: h, rise: g, bolster: b, grip: w } = p;
    // Blunt table service only: rounded corners, flat section and no edge bevel.
    f.panel("paddle", "steel", [l * 0.5, g / 2, 0], [l, p.thickness, p.width], p.rounding);
    f.panel("neck", "steel", [0, g / 2, 0], [b * 2, p.thickness, p.width * 0.68], 2);
    f.panel("scale", "handle", [-h / 2, g / 2, 0], [h, g, w], w * 0.44);
    f.panel("bolster", "edge", [-b / 2 + 1, g / 2, 0], [b, g + 1, w + 1], 2);
    for (let i = 0; i < p.pins && f.level < 2; i++) {
      const x = -b - ((h - b) * (i + 1)) / (p.pins + 1);
      f.cyl("pin." + String(i), "edge", 1.8, g - 0.25, g + 0.43, [x, 0, 0], 1.8, 1, f.wire);
    }
  },
});
