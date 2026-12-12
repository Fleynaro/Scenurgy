import { article } from "../../technical/builder";

/** Desk scale with independently marked edges, measuring groove and coloured end blocks. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "ruler",
  name: "Graduated ruler",
  description:
    "Desk scale with independently marked edges, measuring groove and coloured end blocks.",
  category: "Office",
  axes: {
    length: [92, 772, 308, 1, "mm", "Total length."],
    width: [16, 83, 35, 1, "mm", "Rule width."],
    thickness: [2, 17, 6, 1, "mm", "Stock thickness."],
    margin: [3, 19, 7, 1, "mm", "Unmarked allowance at each end."],
    division: [2, 17, 5, 1, "mm", "Tick pitch on the first edge."],
    major: [2, 10, 5, 1, "", "Number of minor ticks between large strokes."],
    secondPitch: [
      0,
      19,
      8,
      1,
      "mm",
      "Tick spacing opposite the primary edge. Zero disables the second scale.",
    ],
    channel: [0, 9, 4, 1, "mm", "Width of the central coloured insert."],
  },
  examples: [
    [
      "School ruler",
      "Two independent printed scales and an inset blue stripe.",
      { paint: 0xe3bb77, trim: 0x265277 },
    ],
    [
      "Drafting rule",
      "Long metal body with dense graduation marks.",
      {
        length: 618,
        width: 55,
        thickness: 4,
        division: 2,
        major: 10,
        secondPitch: 5,
        paint: 0xbac3c3,
        trim: 0x475360,
        metallic: 0.73,
      },
    ],
    [
      "Workshop stick",
      "Thick single scale with large marks.",
      {
        length: 435,
        width: 39,
        thickness: 12,
        division: 10,
        major: 5,
        secondPitch: 0,
        channel: 0,
        paint: 0x986337,
        trim: 0x382820,
      },
    ],
  ],
  make(g, p) {
    const { length: l, width: w, thickness: h, margin, division, major, secondPitch, channel } = p;
    g.box("rule.stock", "shell", [0, h / 2, 0], [l, h, w], 1.1);
    for (const side of [-1, 1]) {
      g.box(
        "rule.cap" + String(side),
        "accent",
        [(side * (l - margin * 0.49)) / 2, h / 2, 0],
        [margin * 0.53, h + 0.38, w + 0.52],
        0.45,
      );
      const pitch = side === 1 ? division : secondPitch;
      if (!pitch) continue;
      // Anchor every scale at its margin. Never stretch a fixed count of marks to fit.
      for (let i = 0; i * pitch <= l - 2 * margin; i++) {
        const long = i % major === 0,
          height = w * (long ? 0.316 : 0.175);
        g.box(
          "marks.side" + String(side) + "division" + String(i),
          long ? "accent" : "ink",
          [-l / 2 + margin + i * pitch, h + 0.11, side * (w - height) * 0.5],
          [long ? 1.16 : 0.64, 0.26, height],
          0,
          long ? 1 : 0,
        );
      }
    }
    if (channel)
      g.box(
        "rule.channel",
        "accent",
        [0, h + 0.12, 0],
        [l - 2 * margin, 0.34, Math.min(channel, w * 0.223)],
        0,
        1,
      );
  },
});
