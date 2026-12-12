import { article } from "../../technical/builder";

/** Combination spanner with a real open mouth, ring end, recessed handle strip and optional grip ridges. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "wrench",
  name: "Combination wrench",
  description:
    "Combination spanner with a real open mouth, ring end, recessed handle strip and optional grip ridges.",
  category: "Workshop",
  axes: {
    length: [105, 355, 214, 1, "mm", "Span between the ring and the shoulder of the open jaw."],
    opening: [6, 39, 19, 1, "mm", "Free width between the opposing jaw faces."],
    jawDepth: [10, 58, 29, 1, "mm", "Reach of the open jaw."],
    cheek: [3, 13, 8, 1, "mm", "Material left on each side of the open jaw."],
    ringRadius: [5, 29, 12, 1, "mm", "Inside radius at the other end."],
    stock: [4, 17, 9, 1, "mm", "Section thickness of the forging."],
    shank: [9, 33, 16, 1, "mm", "Shaft width."],
    ribCount: [0, 12, 5, 1, "", "Number of grip ridges over the handle inlay."],
  },
  examples: [
    [
      "Combination spanner",
      "Long satin shank and an orange size marker.",
      { paint: 0xb7c7cf, trim: 0xe58c38, metallic: 0.92 },
    ],
    [
      "Pocket repair",
      "Narrow small opening and a short untextured handle.",
      {
        length: 112,
        opening: 9,
        jawDepth: 15,
        stock: 5,
        ringRadius: 6,
        cheek: 4,
        shank: 10,
        ribCount: 0,
        paint: 0x859098,
        trim: 0x2a725a,
      },
    ],
    [
      "Heavy shop",
      "Broad cheeks, large eye and eleven raised grip strips.",
      {
        length: 319,
        opening: 34,
        jawDepth: 51,
        stock: 15,
        ringRadius: 22,
        cheek: 12,
        shank: 28,
        ribCount: 11,
        paint: 0x6b7276,
        trim: 0xa93d31,
      },
    ],
  ],
  make(g, p) {
    const { length: l, opening, cheek, jawDepth, ringRadius: r, stock: h, shank: w, ribCount } = p;
    const shoulder = l / 2,
      eye = -l / 2,
      rim = Math.min(h * 0.59, r * 0.76),
      start = eye + r + rim * 0.4;
    g.box(
      "handle.forging",
      "shell",
      [(start + shoulder) / 2, 0, 0],
      [shoulder - start + rim, h, w],
      h * 0.19,
    );
    g.loop("socket.eye", "steel", [eye, 0, 0], "xz", r + rim, r + rim, rim);
    // The mouth is negative space: the bridge stops at x=shoulder and each cheek
    // begins half the opening from the centreline. The ring remains open on all tiers.
    g.box(
      "jaw.bridge",
      "steel",
      [shoulder - cheek * 0.58, 0, 0],
      [cheek * 1.16, h * 1.29, opening + 2 * cheek],
      2,
    );
    for (const side of [-1, 1]) {
      const z = side * (opening + cheek) * 0.5;
      g.box(
        "jaw.cheek" + String(side),
        "steel",
        [shoulder + jawDepth * 0.47, 0, z],
        [jawDepth * 1.06, h * 1.29, cheek],
        1.6,
      );
      g.strip(
        "jaw.haunch" + String(side),
        "steel",
        [shoulder - Math.min(l * 0.19, opening + 2 * cheek), 0, 0],
        [shoulder - cheek * 0.55, 0, z],
        cheek,
        h,
        1.4,
      );
    }
    const span = (shoulder - start) * 0.58;
    g.box(
      "handle.inlay",
      "accent",
      [(start + shoulder) / 2, h * 0.5, 0],
      [span, 1.1, w * 0.58],
      0.4,
    );
    for (let i = 0; i < ribCount; i++)
      g.box(
        "handle.rib" + String(i),
        "rubber",
        [(start + shoulder) / 2 + span * 0.87 * ((i + 0.5) / ribCount - 0.5), h * 0.54, 0],
        [Math.min(4, (span * 0.48) / ribCount), 1.6, w * 0.7],
        0.35,
        1,
      );
  },
});
