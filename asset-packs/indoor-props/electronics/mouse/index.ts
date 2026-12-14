import { rotation, push } from "../../technical/actuators";
import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Sculpted pointing device with a palm dome, separate rocker buttons, encoder and grip inserts. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "mouse",
  name: "Computer mouse",
  description:
    "Sculpted pointing device with a palm dome, separate rocker buttons, encoder and grip inserts.",
  category: "Electronics",
  axes: {
    length: [75, 168, 121, 1, "mm", "Front to rear span."],
    width: [42, 96, 65, 1, "mm", "Grip width."],
    rise: [22, 66, 39, 1, "mm", "Height of the palm cap."],
    split: [1, 8, 3, 1, "mm", "Separation of the main buttons."],
    rollerWidth: [4, 13, 9, 1, "mm", "Width of the wheel."],
    rollerRadius: [4, 13, 9, 1, "mm", "Wheel radius."],
    buttons: [0, 4, 2, 1, "", "Count of thumb controls on the side."],
    grip: [0, 8, 4, 1, "", "Flutes on each side skirt."],
  },
  examples: [
    ["Office mouse", "Rounded shell and two thumb switches.", { paint: 0xe9e8dd, trim: 0xf57946 }],
    [
      "Compact pointer",
      "Low narrow shell without side buttons.",
      { length: 91, width: 50, rise: 26, buttons: 0, grip: 1, paint: 0x47545e, trim: 0x6ed6dc },
    ],
    [
      "Wide palm rest",
      "High grip, four auxiliary buttons and a wide scroll wheel.",
      { width: 84, rise: 52, rollerWidth: 13, buttons: 4, paint: 0x284163, trim: 0x7aefaa },
    ],
  ],
  make(g, p) {
    const { length: d, width: w, rise: h, split, rollerWidth, rollerRadius, buttons, grip } = p;
    // Two overlapping ovoids leave a dark seam at the shoe without a costly cut mesh.
    g.oval("base.shoe", "rubber", [0, 7, 0], [w * 0.5, 7, d * 0.5]);
    g.oval("palm.shell", "shell", [0, h * 0.48 + 4, -d * 0.066], [w * 0.5, h * 0.48, d * 0.43]);
    for (const side of [-1, 1]) {
      g.oval(
        "switches.key" + String(side),
        "shell",
        [(side * (w + split)) / 4, h * 0.43, d * 0.21],
        [(w - split) / 4, h * 0.32, d * 0.27],
      );
      // Both key shells pivot at their heels. Keep a short, bounded stroke:
      // even the longest narrow pointer must clear its supporting shoe.
      if (g.interactive)
        g.joint({
          path: ["switches.key" + String(side)],
          id: "travel",
          label: (side < 0 ? "Left" : "Right") + " rocker",
          initial: 0,
          durationTicks: 8,
          stops: detents(["Released", "Depressed"]),
          motions: [
            {
              root: "switches.key" + String(side),
              kind: "hinge",
              pivot: [0, h * 0.43, 0],
              axis: [1, 0, 0],
              radians: Math.atan2(Math.min(2, h * 0.065), d * 0.43),
            },
          ],
        });
      for (let i = 0; i < grip; i++)
        g.rod(
          "grips.side" + String(side) + "rib" + String(i),
          "rubber",
          [side * w * 0.474, 10, (i - grip / 2) * 3],
          [side * w * 0.485, h * 0.51, (i - grip / 2) * 3 + 3],
          0.82,
          0.82,
          0,
          true,
        );
    }
    g.rod(
      "scroll.wheel",
      "accent",
      [-rollerWidth / 2, 0.8 * h, 0.27 * d],
      [rollerWidth / 2, 0.8 * h, 0.27 * d],
      rollerRadius,
    );
    for (let i = 0; i < buttons; i++)
      g.oval(
        "thumb.button" + String(i),
        "accent",
        [0.472 * w, h * 0.52, (i - (buttons - 1) / 2) * d * 0.105],
        [3, 3, d * 0.05],
        1,
      );

    if (!g.interactive) return;
    // A contrasting wheel tread provides a physical phase witness. It
    // is narrower than the wheel so it cannot scrape the rocker caps.
    g.box(
      "scroll.tread",
      "ink",
      [0, 0.8 * h + rollerRadius, 0.27 * d],
      [rollerWidth * 0.78, 0.65, rollerRadius * 0.21],
      0,
      1,
    );
    rotation(g, "scroll", "Scroll wheel", [0, 0.8 * h, 0.27 * d], [1, 0, 0], 1);
    for (let i = 0; i < buttons; i++)
      push(g, "thumb.button" + String(i), "Thumb key " + String(i + 1), [-1.35, 0, 0]);
  },
});
