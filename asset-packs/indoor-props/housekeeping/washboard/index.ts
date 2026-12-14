import { design } from "../../home/design";
import { pair } from "../../home/forge";

export default design({
  id: "washboard",
  category: "housekeeping",
  name: "Washboard",
  description: "A corrugated metal insert in a standing wooden frame with exposed legs.",
  tags: ["laundry", "scrub", "board"],
  palette: [0x966636, 0xabb4b7, 0xdbb779],
  controls: {
    width: [326, 211, 447, "Outer width.", "mm"],
    height: [545, 361, 748, "Overall height.", "mm"],
    rail: [29, 17, 39, "Timber rail width.", "mm"],
    thickness: [27, 14, 35, "Front to back depth.", "mm"],
    feet: [110, 48, 154, "Clear leg length.", "mm"],
    header: [84, 39, 104, "Top rail height.", "mm"],
    ribs: [18, 9, 28, "Raised ridge count."],
    rise: [7, 3, 11, "Depth of each curved ridge.", "mm"],
    bolts: [4, 0, 6, "Fasteners on each side."],
  },
  defaultName: "Galvanized insert",
  examples: [
    [
      "Cottage board",
      "Short legs and a thick top rail.",
      { height: 445, width: 271, header: 99, ribs: 12, feet: 76, body: 0x5e3c24 },
    ],
    [
      "Laundry house",
      "Tall frame and dense ridges.",
      { height: 687, width: 407, ribs: 25, rise: 9, bolts: 6, accent: 0xc1bb9d },
    ],
  ],
  draw(f, p) {
    const { width: w, height: h, rail: r, thickness: d } = p;
    const a = p.feet + r,
      b = h - p.header;
    for (const s of pair)
      f.panel("post." + String(s), "wood", [(s * (w - r)) / 2, h / 2, 0], [r, h, d], 4);
    f.panel("header", "wood", [0, h - p.header / 2, 0], [w - 2 * r, p.header, d], 2);
    f.panel("rail", "wood", [0, p.feet + r / 2, 0], [w - 2 * r, r, d], 2);
    f.panel("sheet", "silver", [0, (a + b) / 2, 0], [w - r * 2, b - a, 3]);
    // The ribs return to a shared sheet at every period, not a separate block
    // for every wave. An integer number of ribs fits the available opening.
    for (let i = 0; i < p.ribs; i++)
      f.sheet("ridge." + String(i), "silver", f.steps / 2, 1, (u, v) => [
        (v - 0.5) * (w - 2 * r),
        a + ((b - a) * (i + u)) / p.ribs,
        1.5 + p.rise * Math.sin(u * Math.PI),
      ]);
    if (f.level < 2)
      for (const s of pair)
        for (let i = 0; i < p.bolts; i++)
          f.orb(
            "bolt." + String(s) + "." + String(i),
            "edge",
            [(s * (w - r)) / 2, a + ((b - a) * i) / Math.max(1, p.bolts - 1), d / 2],
            [4, 4, 2],
            true,
          );
  },
});
