import { article } from "../../technical/builder";

/** Insulated cold-storage cabinet with independently divided doors, cooling slots, pull rails and configurable instrumentation. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "refrigerator",
  name: "Refrigerator",
  description:
    "Insulated cold-storage cabinet with independently divided doors, cooling slots, pull rails and configurable instrumentation.",
  category: "Appliances",
  axes: {
    width: [490, 1350, 890, 1, "mm", "Overall width before side ribs."],
    height: [860, 2430, 1870, 1, "mm", "Cabinet height including the compressor plinth."],
    depth: [450, 990, 710, 1, "mm", "Depth before the seal and insulated door."],
    doors: [1, 3, 2, 1, "", "Upper door count across the cabinet."],
    drawers: [
      0,
      4,
      2,
      1,
      "",
      "Full-width lower freezer drawers. Zero makes the upper doors full height.",
    ],
    freezerShare: [
      0.2,
      0.58,
      0.34,
      0.01,
      "",
      "Height reserved for the lower drawers, when present.",
    ],
    doorDepth: [22, 85, 53, 1, "mm", "Thickness of the insulated fascia."],
    edge: [2, 38, 18, 1, "mm", "Edge break before clamping to narrow panels."],
    vents: [4, 29, 17, 1, "", "Front cooling louvres."],
    plinth: [40, 156, 84, 1, "mm", "Compressor compartment cover height."],
    pullLength: [
      0,
      0.91,
      0.57,
      0.01,
      "",
      "Handle length as a fraction of panel height. Zero leaves handleless fronts.",
    ],
    pullGap: [12, 64, 33, 1, "mm", "Stand-off of the door pull above its panel."],
    display: [
      0,
      0.76,
      0.4,
      0.01,
      "",
      "Instrument width relative to a door. Zero removes instrumentation.",
    ],
    lightRails: [0, 3, 0, 1, "", "Number of thin lit status rails per door."],
    sideRibs: [0, 9, 0, 1, "", "Number of lateral heat-exchanger ribs per side."],
    trimWidth: [0, 19, 3, 1, "mm", "Edge insert thickness. Zero leaves flush fronts."],
  },
  examples: [
    [
      "French door",
      "Contemporary twin doors, two freezer drawers and a small control panel.",
      { paint: 0xb5bfc6, trim: 0x146575, metallic: 0.69, polish: 0.78 },
    ],
    [
      "Compact apartment",
      "Single enamel door, short chrome pull and a plain compressor grille.",
      {
        width: 545,
        height: 1195,
        depth: 559,
        doors: 1,
        drawers: 0,
        display: 0,
        edge: 24,
        pullLength: 0.36,
        trimWidth: 0,
        vents: 9,
        paint: 0x96c2b4,
        trim: 0xddd0a9,
      },
    ],
    [
      "Orbital galley",
      "Three independently sealed columns, four drawers, glowing status lines and external radiator ribs.",
      {
        width: 1250,
        height: 2200,
        depth: 894,
        doors: 3,
        drawers: 4,
        freezerShare: 0.42,
        plinth: 136,
        vents: 25,
        pullLength: 0,
        lightRails: 2,
        display: 0.66,
        sideRibs: 7,
        trimWidth: 14,
        edge: 32,
        paint: 0x354854,
        trim: 0x61e0cc,
        metallic: 0.85,
      },
    ],
    [
      "Clinical cold store",
      "Tall two-bay cabinet with a continuous lower drawer and simple serviceable handles.",
      {
        height: 2090,
        width: 1120,
        doors: 2,
        drawers: 1,
        freezerShare: 0.26,
        pullLength: 0.79,
        lightRails: 1,
        display: 0.55,
        paint: 0xf5f4e9,
        trim: 0x25659a,
        sideRibs: 3,
      },
    ],
  ],
  make(g, p) {
    const {
      width: w,
      height: h,
      depth: d,
      doors,
      drawers,
      freezerShare,
      doorDepth: t,
      edge,
      vents,
      plinth,
      pullLength,
      pullGap,
      display,
      lightRails,
      sideRibs,
      trimWidth,
    } = p;
    const z = d / 2 + t,
      available = h - plinth,
      lower = drawers ? available * freezerShare : 0,
      upper = available - lower;
    if (!g.interactive) {
      g.box("cabinet.insulation", "shell", [0, h / 2, 0], [w, h, d], edge);
      g.box(
        "cabinet.gasket",
        "rubber",
        [0, plinth + available / 2, d / 2],
        [w - 9, available - 6, 12],
        3,
      );
    } else {
      const skin = Math.min(34, w * 0.035),
        clear = d - skin;
      g.box("cabinet.back", "shell", [0, h / 2, -(d - skin) / 2], [w, h, skin], 3);
      for (const side of [-1, 1])
        g.box(
          "cabinet.wall" + String(side),
          "shell",
          [(side * (w - skin)) / 2, h / 2, 0],
          [skin, h, d],
          3,
        );
      g.box("cabinet.cap", "shell", [0, h - skin / 2, 0], [w - skin * 2, skin, d], 2);
      // The source belongs to the fixed top liner. It never follows a
      // moving door, whose own screen/trim are independent circuits.
      const lampY = h - skin - 20,
        lampZ = skin - d / 2;
      g.rod("cabinet.lamp", "glass", [0, lampY, lampZ], [0, lampY, lampZ + 9], 16);
      g.practical(
        "cabinet",
        "cabinet.lamp",
        [0, lampY, lampZ + 13],
        0xd7f2ff,
        d * 0.00126,
        0.27,
        0.82,
        false,
        "Cabinet light",
      );
      g.box("cabinet.lowerDeck", "shell", [0, plinth / 2, 0], [w - skin * 2, plinth, d], 2);
      if (drawers)
        g.box(
          "cabinet.divider",
          "rubber",
          [0, h - upper, skin / 2],
          [w - skin * 2, skin * 0.5, clear],
          2,
        );
      for (let j = 1; j <= 3; j++)
        g.box(
          "cabinet.shelf" + String(j),
          "shell",
          [0, h - upper + (upper * j) / 4, -6],
          [w - skin * 2, skin * 0.27, d - skin * 2],
          2,
        );
    }
    g.box(
      "cooling.plinth",
      "rubber",
      [0, plinth / 2, d / 2 + t * 0.23],
      [w - 18, plinth - 5, t * 0.58],
      6,
    );
    for (let i = 0; i < vents; i++)
      g.box(
        "cooling.louvre" + String(i),
        "steel",
        [w * 0.89 * ((i + 0.5) / vents - 0.5), plinth / 2, d / 2 + t * 0.54],
        [(w * 0.49) / vents, plinth * 0.53, 5],
        1,
        1,
      );
    for (const side of [-1, 1])
      for (let i = 0; i < sideRibs; i++)
        g.box(
          "radiator.side" + String(side) + "rib" + String(i),
          "accent",
          [side * w * 0.5, h * 0.59, d * (0.36 - ((i + 0.5) * 0.72) / sideRibs)],
          [17, h * 0.69, 21],
          4,
          i % 2 ? 1 : 2,
        );
    // Allocate height once. Moving the freezer seam updates doors, pulls, trims and labels together.
    const cell = w / doors,
      y = h - upper * 0.5;
    for (let i = 0; i < doors; i++) {
      const x = (i - (doors - 1) / 2) * cell,
        name = "doors.leaf" + String(i);
      const side = i === 0 ? -1 : 1;
      const pull = x + (i === 0 ? 1 : -1) * cell * 0.366;
      g.hinge(
        "door" + String(i),
        "Refrigerator door " + String(i + 1),
        [x + (side * (cell - 8)) / 2, 0, z],
        [0, side, 0],
        Math.PI / 2,
        [name],
      );

      g.box(name + ".skin", "shell", [x, y, z - t / 2], [cell - 8, upper - 9, t], edge);
      if (trimWidth)
        g.box(
          name + ".trim",
          "accent",
          [x, h - upper + upper * 0.082, z],
          [cell * 0.84, trimWidth, 6],
          2,
          1,
        );
      if (pullLength) {
        const len = upper * pullLength;
        for (const end of [-1, 1])
          g.rod(
            name + ".bracket" + String(end),
            "steel",
            [pull, y + end * len * 0.46, z],
            [pull, y + end * len * 0.46, z + pullGap],
            9,
          );
        g.rod(
          name + ".pull",
          "steel",
          [pull, y - len * 0.5, z + pullGap],
          [pull, y + len * 0.5, z + pullGap],
          12,
        );
      }
      if (display) {
        const width = display * cell;
        g.display(name + ".instrument", "Door " + String(i + 1) + " display");
        g.box(
          name + ".instrument",
          "screen",
          [x, y + 0.252 * upper, z],
          [width, 0.172 * upper, 11],
          4,
        );
        for (let j = 0; j < 3; j++)
          g.box(
            name + ".readout" + String(j),
            j === 0 ? "accent" : "dial",
            [x, y + (0.21 + j * 0.04) * upper, z + 6],
            [width * (0.64 - 0.13 * j), Math.min(9, upper * 0.018), 3],
            1,
            1,
          );
      }
      if (lightRails)
        g.display(name + ".rail0", "Door " + String(i + 1) + " status light", "glow", 1, 0.58);
      for (let j = 0; j < lightRails; j++)
        g.box(
          name + ".rail" + String(j),
          j ? "accent" : "glow",
          [x, y - (0.11 + 0.045 * j) * upper, z],
          [0.55 * cell, 6, 5],
          1,
          1,
        );
    }
    for (let i = 0; i < drawers; i++) {
      const hd = lower / drawers,
        y = plinth + (i + 0.5) * hd;
      g.box("drawers.front" + String(i), "shell", [0, y, z - t / 2], [w - 8, hd - 6, t], edge);
      if (g.interactive) {
        const tray = "liners.tray" + String(i),
          skin = Math.min(18, w * 0.025, hd * 0.04);
        const depth = d - 90;
        g.box(
          tray + ".bottom",
          "rubber",
          [0, y - hd * 0.38, (d - depth) / 2],
          [w - 85, skin, depth],
          1,
        );
        g.box(tray + ".back", "rubber", [0, y, d / 2 - depth], [w - 85, hd * 0.72, skin], 1);
        for (const s of [-1, 1])
          g.box(
            tray + ".side" + String(s),
            "rubber",
            [(s * (w - 85 - skin)) / 2, y, (d - depth) / 2],
            [skin, hd * 0.72, depth],
            1,
          );
        g.slide(
          "drawer" + String(i),
          "Freezer drawer " + String(i + 1),
          [0, 0, depth * 0.52],
          [tray, ...["front", "recess", "pull"].map((part) => "drawers." + part + String(i))],
        );
      }
      g.box(
        "drawers.recess" + String(i),
        "rubber",
        [0, y + hd * 0.18, z],
        [w * 0.54, Math.min(22, hd * 0.21), 11],
        3,
      );
      if (pullLength)
        g.box(
          "drawers.pull" + String(i),
          "steel",
          [0, y + hd * 0.22, z + 0.38 * pullGap],
          [w * 0.59, Math.min(14, hd * 0.2), pullGap * 0.9],
          4,
          1,
        );
    }
  },
});
