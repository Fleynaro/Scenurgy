import { article } from "../../technical/builder";

/** Decorative wall fixture with backplate, articulated radial branches, etched diffusers and metal bezels. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "wall-sconce",
  name: "Wall sconce",
  description:
    "Decorative wall fixture with backplate, articulated radial branches, etched diffusers and metal bezels.",
  category: "Lighting",
  mount: "wall",
  axes: {
    plateWidth: [63, 319, 129, 1, "mm", "Backplate width."],
    plateHeight: [124, 517, 256, 1, "mm", "Backplate height."],
    branches: [1, 5, 2, 1, "", "Number of illuminated arms."],
    spacing: [64, 277, 168, 1, "mm", "Horizontal gap between arm centres."],
    reach: [76, 339, 167, 1, "mm", "Projection from the wall."],
    shade: [23, 97, 49, 1, "mm", "Diffuser radius before fitting between neighbours."],
    rise: [69, 301, 163, 1, "mm", "Diffuser height."],
    bands: [0, 5, 2, 1, "", "Decorative lamp rings."],
    lightColor: [0, 0xffffff, 0xffd58d, 1, "", "Emissive glass colour, packed sRGB8."],
    brightness: [
      0,
      2,
      0.58,
      0.01,
      "",
      "Self-emission, not a scene light or luminous flux. Zero gives an unlit material.",
    ],
  },
  examples: [
    [
      "Twin wall lamps",
      "Two pale amber diffusers on polished arms.",
      { paint: 0x4f4140, trim: 0xd8a561, metallic: 0.78 },
    ],
    [
      "Bedside globe",
      "Single short diffuser with no decorative bands.",
      {
        branches: 1,
        rise: 82,
        reach: 95,
        bands: 0,
        plateWidth: 111,
        plateHeight: 167,
        paint: 0x426969,
        trim: 0xadd9d7,
      },
    ],
    [
      "Mirror light",
      "Five compact frosted heads with cool glass.",
      {
        branches: 5,
        spacing: 139,
        rise: 133,
        plateWidth: 280,
        shade: 38,
        bands: 1,
        paint: 0xb8c8cf,
        trim: 0x536778,
        lightColor: 0xe9f7ff,
      },
    ],
  ],
  make(g, p) {
    const { plateWidth: w, plateHeight: h, branches, spacing, reach, shade, rise, bands } = p;
    g.box("plate.back", "shell", [0, h / 2, 0], [w, h, 17], 6);
    g.box("plate.inlay", "accent", [0, h / 2, 9], [w * 0.69, h * 0.86, 3], 1);
    for (const side of [-1, 1])
      g.rod(
        "plate.bolt" + String(side),
        "steel",
        [0, h * (0.5 + side * 0.335), 8],
        [0, h * (0.5 + side * 0.335), 15],
        6,
        6,
        1,
        true,
      );
    const r = Math.min(shade, reach * 0.7, branches === 1 ? shade : spacing * 0.42);
    for (let i = 0; i < branches; i++) {
      const x = (i - (branches - 1) / 2) * spacing,
        name = "arms.branch" + String(i),
        y = h * 0.42;
      g.rod(name + ".bracket", "shell", [0, h * 0.26, 6], [x, y, reach], 8);
      g.rod(name + ".cup", "accent", [x, y - 6, reach], [x, y + 22, reach], r * 0.45, r);
      g.rod(
        name + ".diffuser",
        "glow",
        [x, y + 21, reach],
        [x, y + 21 + rise, reach],
        r * 0.96,
        r * 0.94,
      );
      // This preview has two practical slots. Larger fixtures keep their
      // existing static stage instead of exposing partial/fake power.
      if (branches <= 2)
        g.practical(
          "head" + String(i + 1),
          name + ".diffuser",
          [x, y + 21 + rise * 0.36, reach + r],
          p.lightColor,
          0.96,
          0.49,
          p.brightness || 0.58,
          p.brightness > 0,
          "Sconce head " + String(i + 1) + " power",
        );
      for (let j = 0; j < bands; j++)
        g.loop(
          name + ".band" + String(j),
          "shell",
          [x, y + 21 + (rise * (j + 1)) / (bands + 1), reach],
          "xz",
          r * 0.95,
          r * 0.95,
          2.6,
          1,
        );
    }
  },
});
