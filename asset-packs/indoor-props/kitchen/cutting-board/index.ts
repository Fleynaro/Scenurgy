import { design } from "../../home/design";
import { pair } from "../../home/forge";

export default design({
  id: "cutting-board",
  category: "kitchen",
  name: "Cutting board",
  description: "Laminated hardwood board with alternating end strips and a projecting hanging tab.",
  tags: ["kitchen", "butcher", "block", "chopping"],
  palette: [0xb27843, 0x69381d, 0xe7bc7c],
  controls: {
    length: [380, 230, 590, "Overall length before adding the tab.", "mm"],
    width: [238, 153, 373, "Width of the working face.", "mm"],
    thickness: [24, 12, 55, "Board stock thickness.", "mm"],
    radius: [23, 5, 54, "Corner rounding radius.", "mm"],
    tab: [64, 0, 123, "Handle extension; zero omits the handle and ring.", "mm"],
    tabWidth: [61, 38, 95, "Handle shoulder width.", "mm"],
    strips: [6, 2, 12, "Number of graduated face laminations."],
    inlay: [4, 1, 9, "Width of contrasting end stripes.", "mm"],
    loop: [12, 6, 23, "Radius of the hanging ring.", "mm"],
  },
  defaultName: "Maple and walnut",
  examples: [
    [
      "Butcher block",
      "Thick square block with close laminate strips and no handle.",
      {
        body: 0x99643e,
        accent: 0x663f21,
        length: 345,
        width: 311,
        thickness: 53,
        strips: 11,
        tab: 0,
        radius: 12,
      },
    ],
    [
      "Bread paddle",
      "Narrow board with a long projecting grip.",
      {
        length: 457,
        width: 175,
        thickness: 17,
        tab: 114,
        strips: 4,
        loop: 20,
        body: 0xdda86d,
        inlay: 6,
      },
    ],
  ],
  draw(f, p) {
    const { length: l, width: w, thickness: h, radius: r } = p;
    f.panel("board", "wood", [0, h / 2, 0], [l, h, w], r);
    // Contrasting laminations stop inside the fillet tangent points. Their
    // shallow proud geometry replaces dozens of high-poly carved grain strokes.
    const span = w - 2 * r;
    for (let i = 0; i < p.strips && f.level < 2; i++) {
      const z = span * ((i + 0.5) / p.strips - 0.5);
      f.panel(
        "laminate." + String(i),
        i % 2 ? "handle" : "inlay",
        [0, h, z],
        [l - 2 * r, 0.7, (0.48 * span) / p.strips],
        1,
      );
    }
    for (const side of pair)
      f.panel(
        "end-strip." + String(side),
        "inlay",
        [side * (l * 0.5 - 0.58 * r), h, 0],
        [p.inlay, 0.9, w - 2 * r],
        1,
      );
    if (p.tab) {
      const x = -l / 2;
      f.panel(
        "handle",
        "wood",
        [x - p.tab * 0.4, 0.49 * h, 0],
        [p.tab * 1.2, h * 0.91, p.tabWidth],
        p.tabWidth * 0.37,
      );
      f.ring("hanger", "brass", p.loop, 0.5 * h, 2.6, [x - p.tab - p.loop + 3, 0, 0]);
    }
  },
});
