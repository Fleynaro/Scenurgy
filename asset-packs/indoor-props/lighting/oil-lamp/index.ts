import { article } from "../../technical/builder";
import { turn } from "../../technical/mesh";

/** Oil reservoir with a fitted burner, vented gallery, wick, chimney, flame and optional loop. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "oil-lamp",
  name: "Oil lamp",
  description:
    "Oil reservoir with a fitted burner, vented gallery, wick, chimney, flame and optional loop.",
  category: "Lighting",
  axes: {
    reservoir: [42, 121, 72, 1, "mm", "Maximum radius of the reservoir."],
    bowl: [22, 78, 41, 1, "mm", "Half height of the reservoir."],
    pedestal: [0, 165, 46, 1, "mm", "Height above the weighted foot."],
    chimney: [94, 298, 175, 1, "mm", "Chimney height."],
    waist: [15, 48, 28, 1, "mm", "Chimney radius at the rim."],
    flame: [9, 73, 41, 1, "mm", "Height of the flame inside the chimney."],
    vents: [4, 16, 9, 1, "", "Vertical gallery vents."],
    handle: [0, 75, 35, 1, "mm", "Loop reach beyond the bowl. Zero omits it."],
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
      "Reading lamp",
      "Brass fittings, tall chimney and side handle.",
      { paint: 0x866240, trim: 0xcf9e55, metallic: 0.74, lightColor: 0xff9c3d },
    ],
    [
      "Low chamber lamp",
      "Short foot, broad reservoir and low flame.",
      {
        pedestal: 0,
        reservoir: 96,
        bowl: 33,
        chimney: 128,
        flame: 22,
        handle: 58,
        paint: 0x2d745e,
        trim: 0xaa8b48,
      },
    ],
    [
      "Tall parlour lamp",
      "Long slender pedestal without a side loop.",
      {
        pedestal: 146,
        chimney: 252,
        waist: 34,
        handle: 0,
        vents: 13,
        paint: 0x733832,
        trim: 0xe0ad59,
        lightColor: 0xffb553,
      },
    ],
  ],
  make(g, p) {
    const { reservoir: r, bowl: b, pedestal, chimney, waist, flame, vents, handle } = p;
    const y = 14 + pedestal + b,
      h = y + b,
      neck = Math.min(r * 0.59, waist);
    g.rod("base.foot", "shell", [0, 0, 0], [0, 17, 0], r * 0.84, r * 0.55);
    if (pedestal)
      g.rod("base.post", "brass", [0, 14, 0], [0, 15 + pedestal, 0], r * 0.28, r * 0.19);
    g.oval("fuel.bowl", "shell", [0, y, 0], [r, b, r]);
    g.rod("burner.collar", "accent", [0, h - 6, 0], [0, h + 22, 0], neck * 1.16, neck * 1.29);
    g.rod("burner.wick", "ink", [0, h + 22, 0], [0, h + 32, 0], 4);
    g.oval(
      "burner.flame",
      "glow",
      [0, h + 29 + flame / 2, 0],
      [neck * 0.44, flame / 2, neck * 0.36],
    );
    // Only the flame itself disappears, never its wick or glass envelope.
    g.practical(
      "burner",
      "burner.flame",
      [0, h + 29 + flame / 2, 0],
      p.lightColor,
      0.84,
      0.24,
      p.brightness || 0.58,
      p.brightness > 0,
      "Flame",
      { hideWhenOff: true },
    );
    // Flare the lower chimney to make room for the burner; the neck narrows again above the flame.
    g.rod(
      "glass.flare",
      "glass",
      [0, h + 21, 0],
      [0, h + chimney * 0.48, 0],
      neck * 1.24,
      neck * 1.57,
    );
    g.rod(
      "glass.chimney",
      "glass",
      [0, h + chimney * 0.48, 0],
      [0, h + chimney + 22, 0],
      neck * 1.57,
      neck,
    );
    g.loop("glass.lip", "brass", [0, h + chimney + 22, 0], "xz", neck, neck, 1.95, 1);
    for (let i = 0; i < vents; i++)
      g.rod(
        "burner.vent" + String(i),
        "rubber",
        [0, h + 8, 0],
        [
          neck * 1.24 * Math.cos((turn * i) / vents),
          h + 8,
          neck * 1.24 * Math.sin((turn * i) / vents),
        ],
        2.2,
        2.2,
        0,
        true,
      );
    if (handle)
      g.loop(
        "bowl.loop",
        "brass",
        [r * 0.83, y, 0],
        "xy",
        Math.max(12, handle),
        b * 0.76,
        Math.min(4, (0.68 * Math.min(handle + 2, b * 0.76) ** 2) / Math.max(handle, b * 0.76)),
        1,
      );
  },
});
