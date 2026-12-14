import { article } from "../../technical/builder";
import { turn } from "../../technical/mesh";

/** Desk ink vessel with domed reservoir, foot, hinge, raised lid and visible ink meniscus. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "inkwell",
  name: "Inkwell",
  description:
    "Desk ink vessel with domed reservoir, foot, hinge, raised lid and visible ink meniscus.",
  category: "Office",
  axes: {
    radius: [19, 76, 46, 1, "mm", "Reservoir radius."],
    height: [23, 103, 54, 1, "mm", "Height from plinth to neck."],
    neck: [8, 34, 21, 1, "mm", "Neck opening radius before fitting."],
    foot: [2, 21, 8, 1, "mm", "Thickness of the broad foot."],
    rim: [2, 9, 4, 1, "mm", "Width of the mouth ring."],
    fill: [0.1, 1, 0.8, 0.01, "", "Position of the ink surface within the neck."],
    ornaments: [0, 12, 6, 1, "", "Small metal points around the foot."],
    lid: [0, 34, 15, 1, "mm", "Height of the opened stopper. Zero omits lid and hinge."],
  },
  examples: [
    [
      "Writing room",
      "Lacquered bottle with open brass cap.",
      { paint: 0x22374a, trim: 0xbc9254, metallic: 0.45 },
    ],
    [
      "Monastic desk",
      "Plain squat vessel with an open mouth and no fittings.",
      {
        radius: 38,
        height: 39,
        foot: 6,
        neck: 17,
        ornaments: 0,
        lid: 0,
        paint: 0x6a4a38,
        trim: 0xb98b62,
      },
    ],
    [
      "Calligraphy set",
      "High reservoir, raised foot and twelve small brass studs.",
      {
        radius: 53,
        height: 84,
        foot: 18,
        neck: 26,
        ornaments: 12,
        fill: 0.55,
        paint: 0x245140,
        trim: 0xd6b560,
      },
    ],
  ],
  make(g, p) {
    const { radius: r, height: h, neck, foot, rim, fill, ornaments, lid } = p;
    const a = Math.min(neck, r * 0.68),
      t = Math.min(rim, a * 0.37),
      mouth = h + foot;
    g.rod("base.foot", "accent", [0, 0, 0], [0, foot, 0], r * 1.24, r * 1.21);
    g.oval("bottle.body", "shell", [0, foot + h * 0.47, 0], [r, h * 0.5, r]);
    g.rod("bottle.neck", "shell", [0, mouth - 7, 0], [0, mouth + 4, 0], a + t);
    g.rod("ink.pool", "ink", [0, mouth + 4, 0], [0, mouth + 4 + fill * t, 0], a - 0.42 * t);
    g.loop("bottle.rim", "brass", [0, mouth + 4, 0], "xz", a, a, t);
    // An opened lid stands behind the opening. The hinge follows the diameter of the neck.
    if (lid && g.interactive) {
      const closure = mouth + 4 + t + 0.65,
        z = -a - t,
        depth = Math.min(9, 2 + lid * 0.18);
      g.rod("stopper.hinge", "brass", [-a, closure, z], [a, closure, z], 2.9);
      g.rod("stopper.seat", "brass", [0, mouth + 2, z + 2], [0, closure, z], 2.5);
      g.rod("stopper.lid", "accent", [0, closure, 0], [0, closure + depth, 0], a + t);
      g.hinge("stopper", "Inkwell lid", [0, closure, z], [-1, 0, 0], 1.75, ["stopper.lid"]);
    } else if (lid) {
      g.rod("stopper.hinge", "brass", [-a, mouth + 4, -a - t], [a, mouth + 4, -a - t], 2.9);
      g.rod(
        "stopper.lid",
        "accent",
        [0, mouth + 4 + a, -a - t - lid],
        [0, mouth + 4 + a, -a - t],
        a + t,
      );
    }
    for (let i = 0; i < ornaments; i++)
      g.oval(
        "base.stud" + String(i),
        "brass",
        [
          r * 1.065 * Math.cos((turn * i) / ornaments),
          foot,
          r * 1.065 * Math.sin((turn * i) / ornaments),
        ],
        [2.5, 1.8, 2.5],
        1,
      );
  },
});
