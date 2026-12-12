import { article } from "../../technical/builder";
import { turn } from "../../technical/mesh";

/** A continuous wound lead with adjustable turns, open ends, conductor exposure and termination sleeves. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "wire",
  name: "Insulated wire",
  description:
    "A continuous wound lead with adjustable turns, open ends, conductor exposure and termination sleeves.",
  category: "Electronics",
  axes: {
    radius: [14, 145, 48, 1, "mm", "Coil centreline radius."],
    turns: [1, 8, 3, 1, "", "Complete turns around the coil axis."],
    gauge: [1, 6, 2.6, 0.1, "mm", "Outside radius of the jacket."],
    gap: [0, 10, 1, 1, "mm", "Free vertical space between neighbouring turns."],
    tail: [20, 158, 72, 1, "mm", "Tangent length of each lead."],
    strip: [0, 32, 13, 1, "mm", "Exposed copper at either end. Zero leaves both ends insulated."],
    sleeve: [0, 18, 8, 1, "mm", "Length of the terminal sleeve."],
    flatten: [
      0.6,
      1,
      0.86,
      0.01,
      "",
      "Depth-to-width ratio, fitted to the minimum jacket bend radius.",
    ],
  },
  examples: [
    [
      "Patch lead",
      "Three oval windings and exposed copper tips.",
      { paint: 0x156a88, trim: 0xec8e4c },
    ],
    [
      "Short jumper",
      "Single winding with minimal terminal sleeves.",
      { turns: 1, gauge: 1.5, tail: 41, radius: 25, sleeve: 3, paint: 0xca4e3c, trim: 0xf3c942 },
    ],
    [
      "Coiled extension",
      "Large six-turn jacketed cable without bare conductor.",
      { turns: 6, gauge: 4, radius: 112, tail: 146, strip: 0, paint: 0xecad42, trim: 0x273443 },
    ],
  ],
  make(g, p) {
    const { radius: r, turns, gauge, gap, tail, strip, sleeve } = p;
    // At the tight end of an ellipse the curvature radius is b²/a. Keep 45% bend
    // margin over the jacket radius even on the coarse ten-chord winding.
    const flatten = Math.max(p.flatten, Math.sqrt((1.45 * gauge) / r));
    const rise = turns * (2 * gauge + gap);
    // Pitch never falls below a full jacket diameter. The two tangent extensions emerge
    // from opposite ends of one helix; the coil does not contain disconnected rings.
    g.path(
      "lead.winding",
      "shell",
      (t) => [r * Math.sin(t * turn * turns), rise * t, r * flatten * Math.cos(t * turn * turns)],
      gauge,
      turns * 40,
    );
    for (const end of [-1, 1]) {
      const y = end === 1 ? rise : 0,
        z = r * flatten;
      g.rod("lead.end" + String(end), "shell", [0, y, z], [end * tail, y, z], gauge);
      if (sleeve)
        g.rod(
          "sleeve.end" + String(end),
          "accent",
          [end * (tail - sleeve), y, z],
          [end * tail, y, z],
          gauge * 1.28,
          gauge * 1.18,
          1,
        );
      if (strip)
        g.rod(
          "copper.end" + String(end),
          "copper",
          [end * tail, y, z],
          [end * (tail + strip), y, z],
          gauge * 0.52,
          gauge * 0.52,
          1,
        );
    }
  },
});
