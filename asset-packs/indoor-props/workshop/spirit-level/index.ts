import { article } from "../../technical/builder";
import { type Point } from "../../technical/mesh";

/** Box-section level with two offset round witnesses and an independent central vial. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "spirit-level",
  name: "Spirit level",
  description: "Box-section level with two offset round witnesses and an independent central vial.",
  category: "Workshop",
  axes: {
    length: [175, 1190, 538, 1, "mm", "Length of the level body."],
    height: [31, 96, 57, 1, "mm", "Height of the rail."],
    depth: [15, 57, 28, 1, "mm", "Thickness of the body."],
    endCap: [4, 35, 15, 1, "mm", "Soft cap length."],
    inset: [0.12, 0.32, 0.21, 0.01, "", "Side vial position relative to body length."],
    bubble: [0.09, 0.31, 0.17, 0.01, "", "Bubble radius as a fraction of the vial diameter."],
    marks: [0, 16, 9, 1, "", "Scale ticks along the bottom face."],
    angle: [0, 90, 45, 1, "deg", "Axis of the right vial relative to horizontal."],
  },
  examples: [
    [
      "Masonry level",
      "Long beam with an angled reference vial.",
      { paint: 0xe4a737, trim: 0xb7e768 },
    ],
    [
      "Pocket level",
      "Small body with a horizontal side witness.",
      {
        length: 189,
        height: 42,
        depth: 21,
        endCap: 6,
        angle: 0,
        marks: 4,
        paint: 0xab4633,
        trim: 0xd2e75a,
      },
    ],
    [
      "Joinery level",
      "Extra-long reference beam and two vertical end vials.",
      {
        length: 1078,
        inset: 0.18,
        height: 69,
        angle: 90,
        marks: 16,
        paint: 0x347076,
        trim: 0xb4db47,
      },
    ],
  ],
  make(g, p) {
    const { length: l, height: h, depth: d, endCap, inset, bubble, marks, angle } = p;
    const r = Math.min(h * 0.355, l * 0.081);
    g.box("beam.body", "shell", [0, 0, 0], [l, h, d], 3);
    for (const side of [-1, 1])
      g.box("beam.cap" + String(side), "rubber", [side * l * 0.5, 0, 0], [endCap, h + 2, d + 3], 3);
    for (const side of [-1, 0, 1]) {
      const x = side * l * (0.5 - inset),
        a = ((side < 0 ? 90 : side === 0 ? 0 : angle) * Math.PI) / 180;
      g.rod("vial.mount" + String(side), "rubber", [x, 0, d / 2], [x, 0, d / 2 + 3], r);
      const at = (s: number): Point => [
        x + s * r * 0.72 * Math.cos(a),
        s * r * 0.72 * Math.sin(a),
        d / 2 + 4,
      ];
      g.rod("vial.window" + String(side), "accent", at(-1), at(1), r * 0.3);
      const root = "vial.bubble" + String(side);
      // A renderer receives readings from the host. Preserve the fixed
      // transparent vial and slide only its witness along its true angle.
      const travel = 2 * r * (0.72 - bubble);
      g.joint(
        {
          path: [root],
          id: "read",
          label: (side < 0 ? "Left" : side === 0 ? "Centre" : "Right") + " vial",
          initial: 0.5,
          durationTicks: 18,
          motions: [
            { root, kind: "translate", delta: [Math.cos(a) * travel, Math.sin(a) * travel, 0] },
          ],
        },
        1,
      );
      g.oval(
        "vial.bubble" + String(side),
        "dial",
        [x, 0, d / 2 + 4 + r * 0.294],
        [r * bubble, r * bubble, r * 0.1],
        1,
      );
    }
    for (let i = 0; i < marks; i++)
      g.box(
        "scale.tick" + String(i),
        "ink",
        [l * 0.77 * ((i + 0.5) / marks - 0.5), -h * 0.401, d / 2],
        [1.5, h * 0.13, 1],
        0,
        0,
      );
  },
});
