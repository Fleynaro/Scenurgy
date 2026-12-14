import { detents } from "../../technical/detents";
import { article } from "../../technical/builder";

/** Multi-slot toaster with lever track, browning dial, crumb tray and top trim. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "toaster",
  name: "Toaster",
  description: "Multi-slot toaster with lever track, browning dial, crumb tray and top trim.",
  category: "Appliances",
  axes: {
    slots: [1, 4, 2, 1, "", "Bread openings across the top."],
    length: [152, 416, 274, 1, "mm", "Bread slot length."],
    gap: [18, 47, 32, 1, "mm", "Slot mouth width."],
    rib: [12, 38, 21, 1, "mm", "Distance across the bridge between slots."],
    height: [112, 265, 171, 1, "mm", "Shell height."],
    rounding: [3, 28, 16, 1, "mm", "Edge bevel."],
    lever: [0.15, 0.8, 0.69, 0.01, "", "Lever position as a fraction of the appliance height."],
    dialRadius: [9, 33, 19, 1, "mm", "Browning knob radius before fitting."],
  },
  examples: [
    [
      "Breakfast toaster",
      "Two deep slots and high side lever.",
      { paint: 0xbb4436, trim: 0xe9c179 },
    ],
    [
      "Long bread",
      "Single wide chamber in brushed metal.",
      {
        slots: 1,
        gap: 42,
        length: 392,
        height: 154,
        rounding: 8,
        paint: 0x909da6,
        trim: 0x2d464f,
        metallic: 0.81,
      },
    ],
    [
      "Family size",
      "Four narrow slots and a lowered lever.",
      { slots: 4, gap: 27, height: 195, lever: 0.28, paint: 0xf3e4cf, trim: 0x2b816d },
    ],
  ],
  make(g, p) {
    const { slots, length, gap, rib, height: h, rounding, lever, dialRadius } = p;
    const w = length + 2 * rib,
      d = slots * (gap + rib) + rib;
    g.box("body.shell", "shell", [0, h / 2, 0], [w, h, d], rounding);
    g.box("body.crown", "steel", [0, h, 0], [w - 6, 8, d - 6], 3);
    g.box("body.tray", "rubber", [0, 8, 0], [w + 5, 15, d + 5], 4);
    for (let i = 0; i < slots; i++) {
      const z = (i - (slots - 1) / 2) * (gap + rib);
      g.box("rack.mouth" + String(i), "ink", [0, h + 4, z], [length, 3, gap], 1);
      for (let j = 0; j < 6; j++)
        g.box(
          "rack.slot" + String(i) + "bar" + String(j),
          "steel",
          [((j - 2.5) * length) / 6, h + 6, z],
          [1.5, 1.4, gap],
          0,
          0,
        );
    }
    // Put the controls on different faces so a single slot still has room for a full travel lever.
    g.box("lever.track", "rubber", [w / 2, h * 0.5, 0], [4, h * 0.78, 8], 1, 1);
    g.box("lever.paddle", "accent", [w / 2 + 13, h * lever, 0], [29, 9, 39], 3);
    const r = Math.min(h * 0.23, dialRadius);
    g.rod(
      "control.knob",
      "rubber",
      [w * 0.28, h * 0.33, d / 2],
      [w * 0.28, h * 0.33, d / 2 + 14],
      r,
    );
    g.box(
      "control.line",
      "accent",
      [w * 0.28, h * 0.33 + r * 0.45, d / 2 + 15],
      [3, r * 0.69, 3],
      0,
      1,
    );

    if (!g.interactive) return;
    // Restore the authored lever fraction exactly. Travel lies inside the
    // vertical rubber guide and never scales the already built paddle.
    const initial = Math.min(1, Math.max(0, (lever - 0.15) / 0.65));
    g.joint({
      id: "position",
      path: ["lever"],
      label: "Lift carriage",
      initial,
      durationTicks: 22,
      stops: detents(["Lowered", "Raised"], initial),
      motions: [{ root: "lever.paddle", kind: "translate", delta: [0, 0.65 * h, 0] }],
    });
    // Never present a rotating round knob after its index stripe vanishes.
    g.joint(
      {
        id: "turn",
        path: ["control"],
        label: "Browning dial",
        initial: 0.5,
        durationTicks: 28,
        stops: detents(["Light", "Medium", "Dark"]),
        motions: [
          {
            root: "control",
            kind: "hinge",
            pivot: [w * 0.28, h * 0.33, d / 2],
            axis: [0, 0, 1],
            radians: -Math.PI * 1.35,
          },
        ],
      },
      1,
    );
  },
});
