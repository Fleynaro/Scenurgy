import { article } from "../../technical/builder";
import { turn } from "../../technical/mesh";

/** Ceiling rose with a suspended hub, radial arms and independently sized pendant shades. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "pendant-light",
  name: "Pendant light",
  description:
    "Ceiling rose with a suspended hub, radial arms and independently sized pendant shades.",
  category: "Lighting",
  mount: "ceiling",
  axes: {
    drop: [147, 1450, 480, 1, "mm", "Cable length to the hub."],
    arms: [1, 8, 4, 1, "", "Number of illuminated drops."],
    spread: [72, 577, 242, 1, "mm", "Radius of the pendant cluster."],
    shade: [28, 164, 87, 1, "mm", "Desired shade radius before fitting."],
    height: [37, 248, 124, 1, "mm", "Shade depth."],
    flare: [0.12, 0.99, 0.4, 0.01, "", "Top-to-bottom radius ratio of a shade."],
    stagger: [0, 167, 37, 1, "mm", "Height offset for alternating drops."],
    collar: [8, 51, 25, 1, "mm", "Length of the decorative socket."],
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
      "Cluster pendant",
      "Four lacquered shades on paired drops.",
      { paint: 0x1f5856, trim: 0xe7b869, metallic: 0.57 },
    ],
    [
      "Single dining light",
      "Single broad reflector under a long cable.",
      {
        arms: 1,
        shade: 158,
        drop: 756,
        height: 164,
        flare: 0.22,
        stagger: 0,
        paint: 0xebeee6,
        trim: 0x8c6243,
      },
    ],
    [
      "Gallery chandelier",
      "Eight shallow shades with strongly offset drops.",
      {
        arms: 8,
        spread: 429,
        height: 81,
        stagger: 111,
        flare: 0.82,
        paint: 0x464553,
        trim: 0xb88251,
        lightColor: 0xfbeedb,
      },
    ],
  ],
  make(g, p) {
    const { drop, arms, spread, shade, height: h, flare, stagger, collar } = p;
    const hub = h + collar + stagger + 63;
    g.rod("ceiling.rose", "shell", [0, hub + drop, 0], [0, hub + drop + 27, 0], 42, 59);
    g.rod("ceiling.line", "rubber", [0, hub, 0], [0, hub + drop, 0], 4);
    g.rod("cluster.hub", "accent", [0, hub - 22, 0], [0, hub + 12, 0], 24);
    // Neighbouring centres on a regular polygon are 2R sin(pi/n) apart.
    const r = arms === 1 ? shade : Math.min(shade, 0.89 * spread * Math.sin(Math.PI / arms));
    for (let i = 0; i < arms; i++) {
      const x = arms === 1 ? 0 : spread * Math.cos((turn * i) / arms),
        z = arms === 1 ? 0 : spread * Math.sin((turn * i) / arms),
        y = h + collar + (i % 2 ? stagger : 0);
      const name = "pendants.lamp" + String(i);
      if (arms > 1) g.rod(name + ".arm", "shell", [0, hub, 0], [x, hub, z], 6);
      g.rod(name + ".flex", "rubber", [x, hub, z], [x, y, z], 3);
      g.rod(
        name + ".socket",
        "accent",
        [x, y, z],
        [x, y - collar, z],
        Math.max(8, r * flare * 0.68),
      );
      g.rod(name + ".shade", "shell", [x, y - collar, z], [x, y - collar - h, z], r * flare, r);
      g.rod(
        name + ".lens",
        "glow",
        [x, y - collar - h + 2, z],
        [x, y - collar - h - 7, z],
        r * 0.92,
      );
      // Survey every diffuser; larger sets share the bounded live circuits.
      g.practical(
        "drop" + String(i + 1),
        name + ".lens",
        [x, y - collar - h - 10, z],
        p.lightColor,
        1.15,
        0.72,
        p.brightness || 0.58,
        p.brightness > 0,
        "Pendant " + String(i + 1) + " power",
      );
      g.loop(name + ".rim", "accent", [x, y - collar - h, z], "xz", r, r, 2.2, 1);
    }
  },
});
