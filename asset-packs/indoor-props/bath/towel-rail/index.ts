import { design } from "../../home/design";
import { around, pair, type P } from "../../home/forge";

export default design({
  id: "towel-rail",
  category: "bath",
  name: "Towel rail",
  description: "A wall bar with return brackets, mounting roses and optional second rail.",
  tags: ["bath", "towel", "rack", "wall"],
  palette: [0xbbc3cb, 0x343e42, 0xd0a354],
  controls: {
    span: [609, 323, 922, "Span between mounting roses.", "mm"],
    reach: [87, 49, 143, "Stand-off from the wall.", "mm"],
    rail: [12, 8, 19, "Primary bar radius.", "mm"],
    rose: [35, 22, 51, "Radius of mounting roses.", "mm"],
    plate: [13, 7, 24, "Depth of mounting plates.", "mm"],
    returnGauge: [11, 7, 19, "Bracket radius.", "mm"],
    gap: [77, 0, 142, "Second bar drop, zero for a single rail.", "mm"],
    collar: [22, 9, 37, "Width of the contrasting collar.", "mm"],
    pins: [3, 0, 5, "Fasteners around each plate."],
  },
  defaultName: "Hotel rail",
  examples: [
    [
      "Single bar",
      "Tight standoff and one slim bar.",
      { span: 414, reach: 60, gap: 0, rail: 9, rose: 28, pins: 2, body: 0xa67d4c },
    ],
    [
      "Wide rack",
      "Heavy brackets and deep drop.",
      {
        span: 838,
        gap: 121,
        rail: 17,
        returnGauge: 16,
        rose: 46,
        accent: 0x29393e,
        trim: 0x936d37,
      },
    ],
  ],
  draw(f, p) {
    const { reach: d, rose: r, plate: t, rail: q } = p;
    const half = p.span * 0.5,
      y = p.gap + r;
    for (const s of pair) {
      const x = s * half;
      f.rod("rose." + String(s), "steel", [x, y, 0], [x, y, t], r, r, f.sides);
      f.rod("arm." + String(s), "silver", [x, y, t], [x, y, d], p.returnGauge);
      f.rod("sleeve." + String(s), "edge", [x, y, d], [x - s * p.collar, y, d], q + 3);
      if (f.level < 2)
        around(p.pins, (a, i) => {
          const center: P = [x + r * 0.72 * Math.cos(a), y + r * 0.72 * Math.sin(a), t];
          f.orb("fastener." + String(s) + "." + String(i), "iron", center, [2.6, 2.6, 1.4], true);
        });
      // The lower return follows the main standoff. Removing the second bar also
      // removes both brackets rather than exposing two floating support stubs.
      if (p.gap)
        f.rod(
          "lower-return." + String(s),
          "silver",
          [x, y, d * 0.56],
          [x, r, d * 1.38],
          p.returnGauge,
        );
    }
    f.rod("bar", "steel", [-half, y, d], [half, y, d], q, q, f.sides);
    if (p.gap)
      f.rod(
        "second-bar",
        "steel",
        [-half, r, d * 1.38],
        [half, r, d * 1.38],
        q * 0.87,
        q * 0.87,
        f.sides,
      );
  },
});
