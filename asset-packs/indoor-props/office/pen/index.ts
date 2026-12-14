import { detents } from "../../technical/detents";
import { article } from "../../technical/builder";

/** Turned writing pen with contrasting section, shoulder rings, pocket clip and retractable tip. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "pen",
  name: "Writing pen",
  description:
    "Turned writing pen with contrasting section, shoulder rings, pocket clip and retractable tip.",
  category: "Office",
  axes: {
    length: [72, 189, 126, 1, "mm", "Barrel length before the nose and button."],
    radius: [3, 11, 6, 1, "mm", "Barrel radius."],
    section: [0.15, 0.51, 0.28, 0.01, "", "Grip length as a fraction of the barrel."],
    nose: [7, 31, 17, 1, "mm", "Metal nose length."],
    tip: [0, 7, 3, 1, "mm", "Exposed tip projection. Zero is retracted."],
    cap: [0, 15, 6, 1, "mm", "Rear button projection."],
    clip: [0, 0.43, 0.31, 0.01, "", "Pocket clip length as a fraction of the barrel."],
    bands: [0, 8, 3, 1, "", "Textured relief bands on the section."],
  },
  examples: [
    [
      "Office roller",
      "Blue lacquer and a short banded grip.",
      { paint: 0x1b4d70, trim: 0x2d3642, metallic: 0.35 },
    ],
    [
      "Pocket clicker",
      "Compact barrel, exposed button and slim clip.",
      {
        length: 86,
        radius: 4,
        tip: 0,
        clip: 0.26,
        nose: 9,
        cap: 8,
        bands: 1,
        paint: 0x313c43,
        trim: 0x55c6c3,
      },
    ],
    [
      "Writing desk",
      "Large turned barrel with a brass ferrule and no clip.",
      {
        length: 151,
        radius: 8,
        section: 0.33,
        cap: 0,
        clip: 0,
        bands: 5,
        paint: 0x732b2b,
        trim: 0x321f25,
        polish: 0.88,
      },
    ],
  ],
  make(g, p) {
    const { length: l, radius: r, section, nose, tip, cap, clip, bands } = p;
    const a = l * (0.5 - section),
      b = l * 0.5;
    g.rod("barrel.body", "shell", [-b, 0, 0], [a, 0, 0], r, r * 0.96);
    g.rod("barrel.section", "accent", [a, 0, 0], [b, 0, 0], r * 0.96, r * 0.85);
    g.rod("barrel.ferrule", "brass", [a - 1, 0, 0], [a + 1, 0, 0], r * 1.04);
    g.rod("front.nose", "steel", [b, 0, 0], [b + nose, 0, 0], r * 0.84, r * 0.22);
    if (tip) g.rod("front.point", "ink", [b + nose, 0, 0], [b + nose + tip, 0, 0], r * 0.17, 0.42);
    if (cap) g.rod("rear.button", "brass", [-b - cap, 0, 0], [-b, 0, 0], r * 0.62);
    if (clip) {
      // Start at the heel, leaving a free working gap under the spring strip.
      const x = -b + l * clip * 0.5;
      g.box("clip.anchor", "brass", [-b + 2, r, 0], [4, r * 0.86, r * 0.7], 0.48);
      g.box("clip.spring", "steel", [x, r * 1.35, 0], [l * clip, 1.22, r * 0.7], 0.41);
    }
    for (let i = 0; i < bands; i++) {
      const t = (i + 0.5) / bands,
        x = a + (b - a) * t;
      g.rod(
        "grip.line" + String(i),
        "rubber",
        [x - 0.29, 0, 0],
        [x + 0.29, 0, 0],
        r * (1 - 0.105 * t),
        r * (1 - 0.105 * t),
        1,
        true,
      );
    }

    if (!g.interactive || !cap) return;
    // A retracted cartridge lives just behind the nose instead of needing
    // a second build when clicked. Keep the old native recipe untouched.
    const stroke = tip || 3;
    if (!tip)
      g.rod(
        "front.point",
        "ink",
        [b + nose - stroke - 0.1, 0, 0],
        [b + nose - 0.1, 0, 0],
        r * 0.17,
        0.42,
      );
    g.joint({
      id: "click",
      path: ["cartridge"],
      label: "Writing point",
      initial: tip ? 1 : 0,
      durationTicks: 12,
      stops: detents(["Retracted", "Extended"]),
      motions: [{ root: "front.point", kind: "translate", delta: [stroke + 0.1, 0, 0] }],
    });
  },
});
