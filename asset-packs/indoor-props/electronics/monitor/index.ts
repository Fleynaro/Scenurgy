import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Flat-panel display with adjustable bezel, stand offset, chin, status strip and desktop foot. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "monitor",
  name: "Monitor",
  description:
    "Flat-panel display with adjustable bezel, stand offset, chin, status strip and desktop foot.",
  category: "Electronics",
  axes: {
    width: [305, 940, 585, 1, "mm", "Outside horizontal extent."],
    height: [210, 560, 342, 1, "mm", "Outside panel height."],
    thickness: [12, 86, 31, 1, "mm", "Housing thickness."],
    bezel: [3, 34, 11, 1, "mm", "Width of the border around the active area."],
    chin: [6, 45, 17, 1, "mm", "Extra space below the image."],
    lift: [28, 250, 85, 1, "mm", "Space under the screen."],
    postWidth: [18, 130, 54, 1, "mm", "Centre support width."],
    footDepth: [100, 340, 194, 1, "mm", "Front to back span of the stand."],
  },
  examples: [
    ["Studio panel", "Narrow trim and broad display.", { paint: 0x313a45, trim: 0x6dbdff }],
    [
      "Tall reference",
      "Portrait-oriented thick bezel and high support.",
      {
        width: 340,
        height: 520,
        bezel: 18,
        lift: 137,
        postWidth: 88,
        paint: 0xede8d6,
        trim: 0x748045,
      },
    ],
    [
      "Panoramic",
      "Wide low panel with an extended base.",
      {
        width: 900,
        height: 298,
        chin: 10,
        footDepth: 313,
        lift: 57,
        paint: 0x1c282d,
        trim: 0xff9338,
      },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, thickness: t, bezel: b, chin, lift, postWidth, footDepth } = p;
    g.box("stand.foot", "shell", [0, 8, 0], [w * 0.48, 16, footDepth], 4);
    g.box(
      "stand.spine",
      "steel",
      [0, lift / 2 + 16, -t * 0.56],
      [postWidth, lift + 20, Math.max(14, t * 0.7)],
      4,
    );
    g.box("display.frame", "shell", [0, lift + h / 2, 0], [w, h, t], 5);
    g.box(
      "display.image",
      "screen",
      [0, lift + (h + chin) / 2, t / 2 + 1],
      [w - 2 * b, h - 2 * b - chin, 3],
      1,
    );
    g.box(
      "controls.light",
      "accent",
      [w * 0.39, lift + (chin + b) / 2, t / 2 + 1],
      [w * 0.068, 3, 3],
      1,
    );
    for (let i = 0; i < 5; i++)
      g.rod(
        "controls.key" + String(i),
        "rubber",
        [w * 0.18 + i * 10, lift + 6, t / 2],
        [w * 0.18 + i * 10, lift + 6, t / 2 + 2],
        2,
        2,
        1,
        true,
      );
    // Rear vent pitch follows the actual chassis width, not the preset aspect ratio.
    for (let i = 0; i < 18; i++)
      g.box(
        "cooling.vent" + String(i),
        "ink",
        [((i - 8.5) * w) / 23, lift + h * 0.8, -t / 2],
        [w / 40, h * 0.12, 1],
        0,
        0,
      );

    if (!g.interactive) return;
    // The spine's lower cut stays buried 10 mm in the stationary foot. Its
    // upper 26 mm stay inside the moving case, including at both end stops.
    const initial = (lift - 28) / 222;
    const raise = { kind: "translate" as const, delta: [0, 222, 0] as const };
    g.joint({
      path: ["stand"],
      id: "lift",
      label: "Panel height",
      initial,
      durationTicks: 69,
      stops: detents(["Low", "Lower", "Centre", "Higher", "High"], initial),
      motions: [
        { root: "display", ...raise },
        { root: "controls", ...raise },
        { root: "cooling", ...raise },
        {
          root: "stand.spine",
          kind: "axialScale",
          axis: [0, 1, 0],
          anchor: [0, 6, 0],
          initialScale: 1,
          finalScale: 270 / 48,
        },
      ],
    });
    g.display("display.image");
  },
});
