import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";

/** Over-ear headphones with adjustable cups, padded headband, ear seals and an optional microphone boom. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "headphones",
  name: "Headphones",
  description:
    "Over-ear headphones with adjustable cups, padded headband, ear seals and an optional microphone boom.",
  category: "Electronics",
  axes: {
    gap: [85, 192, 136, 1, "mm", "Clear spacing between ear cushions."],
    radius: [24, 64, 46, 1, "mm", "Outside radius of each cup."],
    cupDepth: [15, 56, 28, 1, "mm", "Depth of each driver cup."],
    pad: [4, 19, 12, 1, "mm", "Ear cushion thickness before fit."],
    arch: [73, 206, 148, 1, "mm", "Height from ear centres to the headband crown."],
    band: [5, 17, 11, 1, "mm", "Padding radius before fitting to headband curvature."],
    boom: [0, 154, 0, 1, "mm", "Forward microphone reach. Zero omits the microphone."],
    rings: [0, 3, 1, 1, "", "Trim lines on the exterior of each ear."],
  },
  examples: [
    [
      "Studio cans",
      "Deep cushions with large over-ear drivers.",
      { paint: 0x43556b, trim: 0xc2844b },
    ],
    [
      "Communications headset",
      "Slim cups, short arch and forward microphone.",
      {
        gap: 122,
        radius: 34,
        arch: 125,
        band: 7,
        boom: 128,
        rings: 2,
        paint: 0x343635,
        trim: 0xa1d652,
      },
    ],
    [
      "Personal stereo",
      "Lightweight small earphones and bright headband.",
      {
        radius: 28,
        pad: 8,
        gap: 143,
        arch: 113,
        cupDepth: 17,
        band: 5,
        rings: 0,
        paint: 0xe3e2dd,
        trim: 0xff882a,
      },
    ],
  ],
  make(g, p) {
    const { gap, radius: r, cupDepth: d, pad, arch, boom, rings } = p;
    const t = Math.min(r * 0.38, pad),
      x = gap / 2 + 2 * t,
      a = x + d * 0.48;
    // Ellipse curvature is tightest at the axis with the largest radius.
    // Limit broad padding to 80% of that bend radius to keep the inner arc regular.
    const band = Math.min(p.band, (0.8 * Math.min(a, arch) ** 2) / Math.max(a, arch));
    // The arch endpoints intersect the two driver axes, regardless of the independent head width.
    g.path(
      "band.bridge",
      "shell",
      (u) => [a * Math.cos(Math.PI * u), r + arch * Math.sin(Math.PI * u), 0],
      band,
      40,
    );
    g.path(
      "band.cushion",
      "rubber",
      (u) => [
        a * Math.cos(Math.PI * (0.17 + 0.66 * u)),
        r + arch * Math.sin(Math.PI * (0.17 + 0.66 * u)) - band * 0.72,
        0,
      ],
      band * 0.82,
      24,
      1,
    );
    for (const side of [-1, 1]) {
      const name = "ears.cup" + String(side);
      g.rod(name + ".driver", "shell", [side * x, r, 0], [side * (x + d), r, 0], r, r * 0.8);
      g.loop(name + ".pad", "rubber", [side * (x - t), r, 0], "yz", r - t, r - t, t);
      g.rod(
        name + ".insert",
        "accent",
        [side * (x + d), r, 0],
        [side * (x + d + 3), r, 0],
        r * 0.45,
        r * 0.4,
      );
      for (let i = 0; i < rings; i++)
        g.loop(
          name + ".inlay" + String(i),
          "brass",
          [side * (x + d), r, 0],
          "yz",
          r * (0.52 + i * 0.095),
          r * (0.52 + i * 0.095),
          0.77,
          1,
        );
    }
    if (boom && g.interactive) {
      // Route the first arm outside the earcup and only turn in towards the
      // mouth beyond the ear radius. A very short request gets a fitted stub:
      // no phantom microphone passing through the ear seal during the sweep.
      const pin = x + d + 9,
        reach = Math.max(r + 20, boom);
      g.rod("ears.socket", "accent", [x + d + 2, r, 0], [pin + 3, r, 0], 7);
      g.rod("mic.arm", "steel", [pin, r, 0], [pin, r * 0.35, reach], 3.3);
      g.rod("mic.elbow", "steel", [pin, r * 0.35, reach], [a * 0.62, r * 0.25, reach], 3.3);
      g.oval("mic.capsule", "rubber", [a * 0.62, r * 0.25, reach], [15, 10, 10]);
      // Do not bring the elbow right over the headband: keep positive Z
      // clearance between it and the bridge, even on the smallest cup.
      g.joint({
        path: ["mic"],
        id: "raise",
        label: "Microphone boom",
        initial: 0,
        durationTicks: 38,
        stops: detents(["Speaking", "Raised", "Stowed"]),
        motions: [
          { root: "mic", kind: "hinge", pivot: [pin, r, 0], axis: [1, 0, 0], radians: -1.35 },
        ],
      });
    } else if (boom) {
      g.rod("mic.arm", "steel", [a, r, 0], [a * 0.62, r * 0.25, boom], 3.3);
      g.oval("mic.capsule", "rubber", [a * 0.62, r * 0.25, boom], [15, 10, 10]);
    }
  },
});
