import { article } from "../../technical/builder";

/** Dual inline package with separate metal legs, pin-one witness, bent shoulders and printed traces. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "integrated-circuit",
  name: "Integrated circuit",
  description:
    "Dual inline package with separate metal legs, pin-one witness, bent shoulders and printed traces.",
  category: "Electronics",
  axes: {
    pins: [3, 24, 8, 1, "", "Leads per long side. The package grows with pitch."],
    pitch: [1, 5, 2.54, 0.01, "mm", "Lead centre spacing."],
    bodyWidth: [4, 18, 7.4, 0.1, "mm", "Moulding width excluding the leads."],
    thickness: [1, 6, 3.4, 0.1, "mm", "Vertical body thickness."],
    standoff: [1, 9, 3.3, 0.1, "mm", "Lead drop to the board."],
    reach: [0.5, 5, 1.4, 0.1, "mm", "Shoulder projection on each side."],
    leadShare: [0.12, 0.8, 0.27, 0.01, "", "Lead width divided by pitch."],
    markLines: [0, 5, 3, 1, "", "Printed identification strokes."],
  },
  examples: [
    [
      "Logic package",
      "Sixteen leads on a 2.54 mm grid.",
      { paint: 0x2e3035, trim: 0xefe7c9, metallic: 0.02 },
    ],
    [
      "Ceramic DIP",
      "Wide ceramic body and closely spaced shoulders.",
      { pins: 12, bodyWidth: 14.2, thickness: 4.3, reach: 1.1, paint: 0xe7cbaa, trim: 0x635343 },
    ],
    [
      "Miniature package",
      "Short six-pin housing with a single index line.",
      {
        pins: 3,
        pitch: 1.8,
        bodyWidth: 5,
        reach: 0.8,
        markLines: 1,
        paint: 0x1f313c,
        trim: 0xffcd7e,
      },
    ],
  ],
  make(g, p) {
    const { pins, pitch, bodyWidth: w, thickness: h, standoff: y, reach, leadShare, markLines } = p;
    const length = pins * pitch,
      lead = pitch * leadShare;
    g.box("package.moulding", "shell", [0, y + h / 2, 0], [length, h, w], 0.14 * h);
    // Folded leads are two separate solids so a side pick can distinguish the board contact.
    // Number from the witness on one side; the opposite row counts back in the other direction.
    for (const side of [-1, 1])
      for (let i = 0; i < pins; i++) {
        const name = "pins.pin" + String(side > 0 ? i + 1 : 2 * pins - i),
          x = (i - (pins - 1) / 2) * pitch,
          z = side * (w / 2 + reach);
        g.box(
          name + ".shoulder",
          "steel",
          [x, y + h * 0.4, side * (w / 2 + reach * 0.5)],
          [lead, 0.21, reach + 0.2],
          0.04,
          i === 0 || i === pins - 1 ? 2 : 1,
        );
        g.box(
          name + ".terminal",
          "steel",
          [x, (y + h * 0.4) / 2, z],
          [lead, y + h * 0.4, 0.21],
          0.04,
          i === 0 || i === pins - 1 ? 2 : 1,
        );
      }
    g.rod(
      "package.witness",
      "accent",
      [-0.4 * length, y + h - 0.02, w * 0.27],
      [-0.4 * length, y + h + 0.05, w * 0.27],
      Math.min(0.5, length * 0.055),
      Math.min(0.5, length * 0.055),
      1,
      true,
    );
    for (let i = 0; i < markLines; i++)
      g.box(
        "mark.stroke" + String(i),
        "accent",
        [0, y + h + 0.02, (i - (markLines - 1) / 2) * w * 0.11],
        [length * (0.49 - i * 0.045), 0.06, w * 0.044],
        0,
        0,
      );
  },
});
