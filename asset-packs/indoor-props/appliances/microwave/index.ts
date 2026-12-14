import { rotation, selector, push } from "../../technical/actuators";
import { article } from "../../technical/builder";

/** Countertop oven with glazed door, service vents, button panel and independent handle. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "microwave",
  name: "Microwave oven",
  description:
    "Countertop oven with glazed door, service vents, button panel and independent handle.",
  category: "Appliances",
  axes: {
    width: [350, 720, 514, 1, "mm", "Case width."],
    height: [198, 492, 305, 1, "mm", "Case height."],
    depth: [239, 540, 373, 1, "mm", "Case depth."],
    console: [55, 158, 109, 1, "mm", "Control column width."],
    rim: [12, 52, 31, 1, "mm", "Window border."],
    keys: [0, 5, 3, 1, "", "Number of control rows."],
    vents: [3, 24, 12, 1, "", "Exhaust slot count."],
    standOff: [0, 38, 19, 1, "mm", "Handle clearance. Zero gives a flush glass door."],
  },
  examples: [
    [
      "Countertop",
      "Digital keypad with a steel handle.",
      { paint: 0xc8cbce, trim: 0x53839e, metallic: 0.5 },
    ],
    [
      "Mechanical compact",
      "Small front with only a rotary control.",
      {
        width: 389,
        height: 231,
        depth: 276,
        rim: 23,
        console: 72,
        keys: 0,
        paint: 0xf1dfbf,
        trim: 0xce6c52,
      },
    ],
    [
      "Flush black",
      "Handleless dark glass with broad touch controls.",
      { width: 609, console: 146, keys: 5, standOff: 0, paint: 0x27303a, trim: 0x56ddd3 },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, depth: d, console: c, rim, keys, vents, standOff } = p;
    const z = d / 2,
      y = h / 2;
    if (!g.interactive) g.box("case.housing", "shell", [0, y, 0], [w, h, d], 7);
    else {
      // Plate cabinet, not a moving decoration over a solid cube. The sill,
      // header and 2 side returns frame a true open cooking compartment.
      const skin = 12,
        clear = w - c,
        x = -c / 2;
      g.box("case.back", "shell", [x, y, -z + skin / 2], [clear, h, skin], 2);
      for (const side of [-1, 1]) {
        g.box(
          "case.wall" + String(side),
          "shell",
          [x + (side * (clear - skin)) / 2, y, 0],
          [skin, h, d],
          2,
        );
        g.box(
          "case.deck" + String(side),
          "shell",
          [x, y + (side * (h - skin)) / 2, 0],
          [clear - 2 * skin, skin, d],
          2,
        );
      }
      g.box("case.controls", "shell", [(w - c) / 2, y, 0], [c, h, d], 4);
      const radius = Math.min(clear * 0.38, d * 0.39);
      g.rod("chamber.turntable", "glass", [x, skin, -d * 0.06], [x, skin + 4, -d * 0.06], radius);
      g.hinge("door", "Microwave door", [-w / 2 + 6, 0, z + 6], [0, -1, 0], 1.82, [
        "door",
        "handle",
      ]);
      // An asymmetric registration dash is bonded to the glass itself.
      // A rotating bare disc would give no reliable cue to a viewer.
      g.box(
        "chamber.index",
        "dial",
        [x + 0.72 * radius, skin + 4, -d * 0.06],
        [radius * 0.24, 1.4, radius * 0.07],
        0,
        1,
      );
      rotation(g, "chamber", "Turntable rotation", [x, skin, -d * 0.06], [0, 1, 0], 1);
      const lampX = x + clear * 0.31,
        lampY = 0.73 * h;
      g.rod(
        "case.cavityLamp",
        "glass",
        [lampX, lampY, -z + skin],
        [lampX, lampY, -z + skin + 6],
        Math.min(h, clear) * 0.055,
      );
      g.practical(
        "cavity",
        "case.cavityLamp",
        [lampX, lampY, -z + skin + 9],
        0xffe7bf,
        d * 0.00112,
        0.054,
        0.8,
        false,
        "Cavity light",
      );
    }
    g.box("door.frame", "rubber", [-c / 2, y, z + 6], [w - c - 12, h - 15, 18], 4);
    g.box("door.glass", "screen", [-c / 2, y, z + 16], [w - c - 2 * rim, h - 2 * rim, 3], 1);
    const x = w / 2 - c / 2;
    g.box("panel.display", "screen", [x, h * 0.84, z], [c * 0.81, h * 0.167, 5], 2);
    g.rod(
      "panel.dial",
      "accent",
      [x, h * 0.19, z],
      [x, h * 0.19, z + 20],
      Math.min(c * 0.33, h * 0.12),
    );
    for (let row = 0; row < keys; row++)
      for (let i = 0; i < 3; i++)
        g.box(
          "panel.r" + String(row) + "key" + String(i),
          "rubber",
          [x + (i - 1) * c * 0.27, h * (0.345 + (0.35 * (row + 0.5)) / keys), z + 3],
          [c * 0.21, (h * 0.265) / keys, 7],
          1,
          1,
        );
    if (standOff) {
      const px = w / 2 - c - rim / 2 - 5;
      for (const side of [-1, 1])
        g.rod(
          "handle.bracket" + String(side),
          "steel",
          [px, y + side * 0.33 * h, z + 14],
          [px, y + side * 0.33 * h, z + 16 + standOff],
          7,
        );
      g.rod(
        "handle.bar",
        "steel",
        [px, h * 0.14, z + 16 + standOff],
        [px, h * 0.86, z + 16 + standOff],
        9,
      );
    }
    // Side cooling slots stop short of the frame so the glazing cannot intersect a vent.
    for (let i = 0; i < vents; i++)
      g.box(
        "exhaust.vent" + String(i),
        "ink",
        [w / 2, h * (0.23 + (0.58 * (i + 0.5)) / vents), -d * 0.16],
        [3, (h * 0.25) / vents, d * 0.42],
        0,
        0,
      );

    selector(g, "panel.dial", "Timer dial", [x, h * 0.19, z + 20], Math.min(c * 0.33, h * 0.12));
    for (let row = 0; row < keys; row++)
      for (let i = 0; i < 3; i++)
        push(
          g,
          "panel.r" + String(row) + "key" + String(i),
          "Keypad " + String(row * 3 + i + 1),
          [0, 0, -3.6],
        );
    g.display("panel.display");
  },
});
