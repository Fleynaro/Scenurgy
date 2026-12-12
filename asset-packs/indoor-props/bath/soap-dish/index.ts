import { design } from "../../home/design";
import { pair } from "../../home/forge";

export default design({
  id: "soap-dish",
  category: "bath",
  name: "Soap dish",
  description:
    "A raised ceramic tray with draining ribs, rubber contacts and an optional soap bar.",
  tags: ["basin", "soap", "clean"],
  palette: [0xd3ded1, 0xb68b63, 0x4e8b86],
  controls: {
    length: [152, 108, 201, "External length.", "mm"],
    width: [102, 76, 141, "External width.", "mm"],
    floor: [10, 6, 18, "Tray stock.", "mm"],
    rim: [14, 6, 24, "Raised lip height.", "mm"],
    rounding: [16, 8, 26, "Corner radius.", "mm"],
    ribs: [7, 3, 11, "Number of drainage rails."],
    rail: [4, 2, 6, "Ridge height.", "mm"],
    feet: [5, 2, 9, "Rubber foot height.", "mm"],
    soap: [0, 0, 35, "Optional soap bar thickness.", "mm"],
  },
  defaultName: "Glazed tray",
  examples: [
    [
      "Guest soap",
      "Small tray with a new bar.",
      { length: 115, width: 85, ribs: 5, rim: 9, soap: 27, accent: 0xf5c489, body: 0xc4e1de },
    ],
    [
      "Travel tray",
      "Shallow lip and close slats.",
      { length: 143, width: 88, rim: 7, ribs: 10, rail: 3, trim: 0x523f35, body: 0xc0ab81 },
    ],
  ],
  draw(f, p) {
    const { length: l, width: w, floor: d, rim: h, feet: y } = p;
    f.panel("tray", "ceramic", [0, y + d / 2, 0], [l, d, w], p.rounding);
    // Corner drainage openings and four contacts on a common resting plane.
    for (const s of pair) {
      f.panel(
        "long." + String(s),
        "glaze",
        [0, y + d + h / 2, s * (w * 0.5 - 5)],
        [l - 2 * p.rounding, h, 8],
        3,
      );
      f.panel(
        "end." + String(s),
        "glaze",
        [s * (l * 0.5 - 5), y + d + h / 2, 0],
        [8, h, w - 2 * p.rounding],
        3,
      );
      for (const j of pair)
        f.cyl(
          "foot." + String(s) + "." + String(j),
          "rubber",
          6,
          0,
          y,
          [s * l * 0.33, 0, j * w * 0.32],
          6,
          1,
          f.wire,
        );
    }
    for (let i = 0; i < p.ribs; i++)
      f.panel(
        "rail." + String(i),
        "slip",
        [(l - 26) * ((i + 0.5) / p.ribs - 0.5), y + d + p.rail / 2, 0],
        [5, p.rail, w - 32],
        2,
      );
    if (p.soap)
      f.panel(
        "soap",
        "wax",
        [0, y + d + p.rail + p.soap / 2, 0],
        [l * 0.68, p.soap, w * 0.62],
        w * 0.21,
      );
  },
});
