import { article } from "../../technical/builder";

/** Rounded craft scissors with independently proportioned finger loops, offset shanks and a pivot cap. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "scissors",
  name: "Paper scissors",
  description:
    "Rounded craft scissors with independently proportioned finger loops, offset shanks and a pivot cap.",
  category: "Office",
  axes: {
    length: [58, 163, 101, 1, "mm", "Span from pivot to rounded ends."],
    width: [5, 21, 12, 1, "mm", "Width of each metal arm."],
    handle: [38, 103, 67, 1, "mm", "Distance from pivot to loop centres."],
    loopWidth: [11, 31, 17, 1, "mm", "Thumb opening radius."],
    fingerRatio: [1, 2.2, 1.58, 0.01, "", "Ratio between the long finger loop and the thumb loop."],
    padding: [2, 7, 4, 1, "mm", "Radius of the molded edge before curvature fitting."],
    spread: [0, 27, 10, 1, "deg", "Opening half-angle of the two arms."],
    pivot: [4, 13, 8, 1, "mm", "Radius of the fastener."],
  },
  examples: [
    [
      "Stationery",
      "Wide lower loop and contrasting fastener.",
      { paint: 0x33769d, trim: 0xf4a243 },
    ],
    [
      "School craft",
      "Short broad ends, symmetric small loops and soft rims.",
      {
        length: 63,
        width: 14,
        handle: 45,
        spread: 5,
        loopWidth: 13,
        fingerRatio: 1,
        padding: 5,
        paint: 0xb53d45,
        trim: 0xefe284,
      },
    ],
    [
      "Tailoring desk",
      "Extended shanks with long asymmetric loops.",
      {
        length: 149,
        handle: 93,
        spread: 16,
        loopWidth: 23,
        fingerRatio: 1.77,
        padding: 6,
        paint: 0x303136,
        trim: 0xba8947,
        metallic: 0.61,
      },
    ],
  ],
  make(g, p) {
    const { length: l, width: w, handle: h, loopWidth: r, fingerRatio, padding, spread, pivot } = p;
    const a = (spread * Math.PI) / 180;
    for (const side of [-1, 1]) {
      const y = side * 1.32,
        b = side === 1 ? r : r * fingerRatio;
      const x = l * Math.cos(a),
        z = side * (w * 0.41 + l * Math.sin(a)),
        tail = -side * (r + padding + h * Math.sin(a));
      // Lower and upper stampings occupy separate planes. The rounded cheeks are
      // real geometry rather than a painted silhouette on a single flat plate.
      g.strip("arms.body" + String(side), "steel", [0, y, 0], [x, y, z], w, 2.3, 0.55);
      g.rod("arms.end" + String(side), "steel", [x, y - 1.15, z], [x, y + 1.15, z], w * 0.5);
      const cx = -Math.max(h, b + 12);
      g.strip("grip.shaft" + String(side), "shell", [0, y, 0], [cx + b, y, tail], w * 0.84, 4, 1.1);
      g.loop(
        "grip.ring" + String(side),
        "shell",
        [cx, y, tail],
        "xz",
        b,
        r,
        Math.min(padding, (0.81 * r * r) / b),
      );
    }
    g.rod("joint.pin", "accent", [0, -4.2, 0], [0, 4.2, 0], pivot);
    g.box("joint.slot", "ink", [0, 4.22, 0], [pivot * 1.33, 0.6, 1.3], 0, 0, 0.63);
  },
});
