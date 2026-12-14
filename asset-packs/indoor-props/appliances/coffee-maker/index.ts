import { push } from "../../technical/actuators";
import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Espresso station with group heads, pressure gauge, raised cup rail and channelled drip tray. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "coffee-maker",
  name: "Coffee maker",
  description:
    "Espresso station with group heads, pressure gauge, raised cup rail and channelled drip tray.",
  category: "Appliances",
  axes: {
    width: [185, 542, 316, 1, "mm", "Width of the housing."],
    height: [265, 610, 402, 1, "mm", "Overall height."],
    depth: [210, 536, 342, 1, "mm", "Footprint depth."],
    heads: [1, 3, 1, 1, "", "Brew groups above the tray."],
    slots: [4, 18, 11, 1, "", "Tray drainage grooves."],
    dial: [0, 44, 28, 1, "mm", "Pressure gauge radius; zero omits the gauge."],
    buttons: [1, 7, 3, 1, "", "Selector buttons."],
    rail: [0, 42, 20, 1, "mm", "Raised cup-surround height."],
  },
  examples: [
    [
      "Home espresso",
      "Single brew head and a brass-ring gauge.",
      { paint: 0x984336, trim: 0xe8b360 },
    ],
    [
      "Coffee bar",
      "Three groups and a broad cup warmer.",
      {
        width: 532,
        depth: 457,
        height: 533,
        heads: 3,
        slots: 17,
        buttons: 6,
        rail: 37,
        paint: 0x96a2ab,
        trim: 0x312c2a,
        metallic: 0.8,
      },
    ],
    [
      "Counter compact",
      "Slim button-operated unit without gauge or rail.",
      {
        width: 199,
        depth: 247,
        height: 281,
        dial: 0,
        rail: 0,
        buttons: 2,
        paint: 0x294237,
        trim: 0xefcd89,
      },
    ],
  ],
  make(g, p) {
    const { width: w, height: h, depth: d, heads, slots, dial, buttons, rail } = p;
    const z = d / 2;
    g.box("frame.column", "shell", [0, h / 2, -0.21 * d], [w, h, d * 0.58], 12);
    g.box("frame.header", "shell", [0, h * 0.84, 0], [w, h * 0.32, d], 9);
    if (g.interactive) {
      // Only the exposed front is a tray. The rear column stands on the
      // counter independently; pulling the tray must never cut through it.
      g.box("tray.body", "rubber", [0, h * 0.05, d * 0.29], [w, h * 0.1, d * 0.42], 7);
      g.joint({
        path: ["tray"],
        id: "withdraw",
        label: "Drip tray",
        initial: 0,
        durationTicks: 48,
        stops: detents(["Docked", "Halfway", "Removed"]),
        motions: [{ root: "tray", kind: "translate", delta: [0, 0, d * 0.45] }],
      });
    } else g.box("tray.body", "rubber", [0, h * 0.05, 0], [w, h * 0.1, d], 7);
    g.box("tray.steel", "steel", [0, h * 0.103, d * 0.281], [w * 0.9, 5, d * 0.39], 2);
    for (let i = 0; i < slots; i++)
      g.box(
        "tray.drain" + String(i),
        "ink",
        [w * 0.84 * ((i + 0.5) / slots - 0.5), h * 0.103 + 3, d * 0.282],
        [(w * 0.4) / slots, 2, d * 0.33],
        0,
        1,
      );
    // Centre each head over its own drainage cell. Three groups still fit the smallest body.
    for (let i = 0; i < heads; i++) {
      const x = w * ((i + 0.5) / heads - 0.5),
        r = Math.min(36, (w * 0.27) / heads);
      g.rod(
        "brew.group" + String(i),
        "steel",
        [x, h * 0.68, d * 0.296],
        [x, h * 0.59, d * 0.296],
        r * 1.24,
        r,
      );
      g.rod(
        "brew.outlet" + String(i),
        "brass",
        [x, h * 0.59, d * 0.296],
        [x, h * 0.53, d * 0.296],
        r * 0.32,
      );
      g.rod(
        "brew.handle" + String(i),
        "rubber",
        [x, h * 0.61, d * 0.296],
        [x + (w * 0.12) / heads, h * 0.61, z + 55],
        11,
      );
    }
    if (dial) {
      const r = Math.min(dial, h * 0.119, w * 0.149);
      // Keep the surveyed as-built needle angle. The normalized reading
      // sweeps from 165 to 15 degrees; calibration belongs to the host.
      if (r > 3)
        g.joint(
          {
            path: ["gauge"],
            id: "reading",
            label: "Gauge reading",
            initial: ((Math.PI * 11) / 12 - Math.atan2(0.33, 0.66)) / ((Math.PI * 5) / 6),
            durationTicks: 32,
            motions: [
              {
                root: "gauge.needle",
                kind: "hinge",
                axis: [0, 0, 1],
                pivot: [-w * 0.275, h * 0.839, z + 13],
                radians: (-Math.PI * 5) / 6,
              },
            ],
          },
          0,
        );
      g.rod(
        "gauge.rim",
        "brass",
        [-w * 0.275, h * 0.839, z],
        [-w * 0.275, h * 0.839, z + 10],
        r + 4,
      );
      g.rod(
        "gauge.face",
        "dial",
        [-w * 0.275, h * 0.839, z + 10],
        [-w * 0.275, h * 0.839, z + 12],
        r,
      );
      g.rod(
        "gauge.needle",
        "ink",
        [-w * 0.275, h * 0.839, z + 13],
        [-w * 0.275 + r * 0.66, h * 0.839 + r * 0.33, z + 13],
        1.5,
        1.5,
        0,
        true,
      );
    }
    for (let i = 0; i < buttons; i++)
      g.rod(
        "control.key" + String(i),
        "accent",
        [(w * 0.43 * (i + 0.5)) / buttons, h * 0.84, z],
        [(w * 0.43 * (i + 0.5)) / buttons, h * 0.84, z + 8],
        Math.min(11, (w * 0.19) / buttons),
        Math.min(11, (w * 0.19) / buttons),
        1,
        true,
      );
    if (rail)
      for (const side of [-1, 1])
        g.box(
          "warmer.rail" + String(side),
          "steel",
          [side * w * 0.46, h + rail / 2, 0],
          [6, rail, d * 0.85],
          2,
        );

    for (let i = 0; i < buttons; i++)
      push(g, "control.key" + String(i), "Brew key " + String(i + 1), [0, 0, -4]);
  },
});
