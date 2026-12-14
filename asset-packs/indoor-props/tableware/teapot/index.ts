import { design } from "../../home/design";
import { samples, tau, type P } from "../../home/forge";

export default design({
  id: "teapot",
  category: "tableware",
  name: "Teapot",
  description: "A porcelain server with swan spout, fitted lid, finial and side ear.",
  tags: ["tea", "porcelain", "pot"],
  palette: [0xf0dfbd, 0x2c6970, 0xb1833c],
  controls: {
    radius: [98, 64, 129, "Belly radius.", "mm"],
    height: [114, 79, 157, "Height to lid.", "mm"],
    mouth: [54, 38, 68, "Diameter fraction of cover.", "%"],
    knob: [14, 8, 22, "Finial radius.", "mm"],
    length: [80, 51, 118, "Pouring extension.", "mm"],
    bend: [28, 0, 37, "Spout curve amplitude.", "mm"],
    outlet: [12, 7, 17, "Mouth radius.", "mm"],
    loop: [51, 32, 81, "Depth of rear handle.", "mm"],
    grip: [7, 4, 12, "Ear radius.", "mm"],
    rings: [2, 0, 4, "Pinstripes on lid."],
  },
  defaultName: "Jade service",
  examples: [
    [
      "Victorian pot",
      "Low belly with a tall finial and long spout.",
      {
        radius: 120,
        height: 98,
        knob: 21,
        length: 114,
        bend: 35,
        mouth: 48,
        accent: 0x334375,
        trim: 0xcd9756,
        rings: 4,
      },
    ],
    [
      "Morning tea",
      "Plain terracotta and short spout.",
      {
        radius: 70,
        height: 106,
        length: 53,
        bend: 9,
        knob: 10,
        loop: 36,
        body: 0x98532e,
        accent: 0x68361c,
        rings: 0,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, knob: k } = p;
    const m = (r * p.mouth) / 100;
    // The flattened foot, belly and shoulder form a single revolved shell.
    f.turn("pot", "ceramic", [
      [0, 0],
      [0.54 * r, 0],
      [0.57 * r, 7],
      [0.83 * r, 0.19 * h],
      [0.98 * r, 0.39 * h],
      [r, 0.55 * h],
      [0.9 * r, 0.76 * h],
      [m, h],
      // The original native recipe remains closed. In the interactive
      // projection the silhouette returns down the inner wall to the foot.
      ...(f.live
        ? ([
            [m - 4, h],
            [r * 0.9 - 4, h * 0.76],
            [r - 4, h * 0.55],
            [r * 0.98 - 4, h * 0.39],
            [r * 0.83 - 4, h * 0.19],
            [r * 0.57 - 4, 7],
            [0, 7],
          ] as const)
        : ([[0, h]] as const)),
    ]);
    f.turn("lid", "slip", [
      [0, h],
      [m + 4, h],
      [m + 4, h + 4],
      [m * 0.56, h + 14],
      [0, h + 18],
    ]);
    f.orb("finial", "glaze", [0, h + 17 + k * 0.66, 0], [k, k, k]);
    f.tube(
      "ear",
      "slip",
      samples(
        f.steps,
        (t) =>
          [
            -r * 0.73 - p.loop * 1.42 * Math.sin(t * Math.PI),
            h * (0.535 + 0.31 * Math.cos(t * Math.PI)),
            0,
          ] as P,
      ),
      p.grip,
    );
    const spout = (t: number): P => [
      r * 0.77 + (r * 0.23 + p.length) * t,
      h * (0.39 + 0.62 * t) - p.bend * 0.59 * Math.sin(t * tau),
      0,
    ];
    f.tube(
      "pourer",
      "ceramic",
      samples(f.steps, spout),
      (t) => p.outlet + 14 * (1 - t) ** 2,
      f.wire,
      false,
    );
    f.rod("lip", "glaze", spout(0.96), spout(1), p.outlet + 2);
    f.rod("opening", "iron", spout(1), spout(1.005), p.outlet - 1);
    for (let i = 0; i < p.rings && f.level < 2; i++) {
      const t = 0.22 + 0.18 * i;
      f.ring("line." + String(i), "glaze", m + 4 - (m * 0.44 + 4) * t, h + 4 + 10 * t, 1.6);
    }

    f.live?.parkLid(
      [
        "lid",
        "finial",
        ...Array.from({ length: f.level < 2 ? p.rings : 0 }, (_, i) => "line." + String(i)),
      ],
      h,
      r + m + 19,
    );
  },
});
