import { article } from "../../technical/builder";

/** Hinged desk stapler with a steel feed magazine, inset anvil and an inclined press. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "stapler",
  name: "Stapler",
  description: "Hinged desk stapler with a steel feed magazine, inset anvil and an inclined press.",
  category: "Office",
  axes: {
    length: [92, 311, 174, 1, "mm", "Length along the desk."],
    width: [21, 84, 46, 1, "mm", "Base width."],
    sole: [5, 23, 11, 1, "mm", "Thickness of the anti-slip pad."],
    clearance: [5, 54, 21, 1, "mm", "Distance between anvil and magazine."],
    pressHeight: [9, 56, 26, 1, "mm", "Height of the pressing cover."],
    slope: [0, 21, 9, 1, "mm", "Change in nose height along the press."],
    pins: [1, 5, 2, 1, "", "Pivot-side fasteners."],
    ribs: [0, 16, 8, 1, "", "Rubber thumb ribs on the press."],
  },
  examples: [
    [
      "Desk press",
      "Compact blue shell with a ribbed thumb pad.",
      { paint: 0x375c77, trim: 0xe68448 },
    ],
    [
      "Pocket stapler",
      "Short body and a smooth slim cover.",
      {
        length: 101,
        width: 25,
        pressHeight: 12,
        sole: 6,
        clearance: 8,
        ribs: 0,
        paint: 0xaf433e,
        trim: 0xe2d8bc,
      },
    ],
    [
      "Archive press",
      "Long lever, large throat and extra side fittings.",
      {
        length: 282,
        width: 71,
        clearance: 43,
        pressHeight: 45,
        slope: 17,
        pins: 4,
        paint: 0x3d4744,
        trim: 0xbe9763,
      },
    ],
  ],
  make(g, p) {
    const { length: l, width: w, sole, clearance, pressHeight: h, slope, pins, ribs } = p;
    // The anvil rises 4.5 mm above the pad; the magazine extends 9.5 mm
    // below the lever. Their throat must equal the requested clear distance.
    const y = sole + clearance + 14;
    g.box("base.pad", "rubber", [0, sole / 2, 0], [w, sole, l], 3);
    g.box("base.anvil", "steel", [0, sole + 2, l * 0.34], [w * 0.75, 5, l * 0.216], 1.2);
    g.box("hinge.tower", "accent", [0, y * 0.5, -l * 0.356], [w * 0.89, y, l * 0.212], 3);
    g.box("feed.magazine", "steel", [0, y - 4, 0], [w * 0.64, 11, l * 0.91], 2);
    // Both the cover and its anti-slip ribs use the same longitudinal slope.
    g.wedge("lever.cover", "shell", [0, y, -l * 0.48], [0, y, l * 0.47], w * 0.91, w, h, h + slope);
    for (let i = 0; i < ribs; i++) {
      const t = 0.56 + (0.34 * (i + 0.5)) / ribs;
      g.box(
        "lever.rib" + String(i),
        "rubber",
        [0, y + h + slope * t, l * (-0.48 + 0.95 * t)],
        [w * 0.67, 2.4, (l * 0.17) / ribs],
        0.6,
        1,
      );
    }
    const hingeY = y - 4,
      hingeZ = -l * 0.356;
    if (g.interactive) {
      // Lowest forward magazine point must never tunnel into the anvil.
      // Solve its vertical displacement from the actual pivot and stop
      // just before contact, independent of short/deep throat settings.
      const leverRun = l * 0.455 - hingeZ,
        drop = clearance + 5.5 - 0.65;
      const angle =
        Math.asin(Math.min(0.97, drop / Math.hypot(leverRun, 5.5))) - Math.atan2(5.5, leverRun);
      g.hinge("press", "Stapler press", [0, hingeY, hingeZ], [1, 0, 0], Math.min(0.65, angle), [
        "lever",
        "feed.magazine",
      ]);
    }
    for (let i = 0; i < pins; i++) {
      const py = g.interactive && i === pins - 1 ? hingeY : y * (0.26 + (0.62 * (i + 0.5)) / pins);
      g.rod(
        "hinge.pin" + String(i),
        "steel",
        [-w * 0.49, py, -l * 0.356],
        [w * 0.49, py, -l * 0.356],
        Math.min(5, (y * 0.22) / pins),
        Math.min(5, (y * 0.22) / pins),
        1,
        true,
      );
    }
  },
});
