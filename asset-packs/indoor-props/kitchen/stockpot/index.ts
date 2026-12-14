import { design } from "../../home/design";
import { pair, samples, type P } from "../../home/forge";

export default design({
  id: "stockpot",
  category: "kitchen",
  name: "Stockpot",
  description: "A twin-handled stockpot with an optional domed lid and rolled reinforcing hoops.",
  tags: ["kitchen", "pot", "soup", "stew"],
  palette: [0xb55132, 0x31292a, 0xb6c1cb],
  controls: {
    radius: [133, 90, 195, "Outer wall radius.", "mm"],
    height: [188, 120, 260, "Side wall height.", "mm"],
    belly: [5, 0, 21, "Extra swell at the middle of the vessel.", "%"],
    handle: [49, 30, 86, "Side loop projection.", "mm"],
    span: [88, 47, 135, "Distance between loop anchors.", "mm"],
    gauge: [7, 4, 11, "Carry loop cross section.", "mm"],
    dome: [32, 0, 73, "Lid rise; zero removes the lid and exposes the inside.", "mm"],
    loopHeight: [28, 17, 56, "Clearance under the raised lid loop.", "mm"],
    hoops: [2, 0, 4, "Independent steel reinforcements near the foot."],
  },
  defaultName: "Tomato enamel",
  examples: [
    [
      "Open stew pot",
      "An open wider pot with a rounded belly and deeper carry loops.",
      { body: 0x43413c, radius: 154, height: 147, dome: 0, belly: 15, handle: 61, hoops: 3 },
    ],
    [
      "Tall preserving pot",
      "Straight walls, high lid and narrow fittings.",
      {
        body: 0xf2ecdb,
        trim: 0x7b8551,
        height: 232,
        belly: 0,
        dome: 51,
        span: 61,
        handle: 33,
        hoops: 1,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, span: w, dome: d } = p;
    const bulge = (r * p.belly) / 100;
    // Handle anchors are at the same relative station as the shoulder ring.
    const side = r + bulge * 0.45;
    f.turn("vessel", "enamel", [
      [0, 0],
      [r - 10, 0],
      [r, 5],
      [r + bulge, 0.47 * h],
      [side, 0.78 * h],
      [r, h],
      [r - 4, h],
      [side - 4, 0.78 * h],
      [r + bulge - 4, 0.47 * h],
      [r - 4, 8],
      [0, 8],
    ]);
    f.ring("rolled-rim", "edge", r, h, 3);
    for (const s of pair) {
      const x = Math.sqrt(side ** 2 - (w / 2) ** 2);
      f.tube(
        "ear." + String(s),
        "grip",
        samples(
          f.steps,
          (t) =>
            [
              s * (x + p.handle * Math.sin(t * Math.PI)),
              0.78 * h,
              w * 0.5 * Math.cos(t * Math.PI),
            ] as P,
        ),
        p.gauge,
      );
      for (const end of pair)
        f.orb(
          "anchor." + String(s) + "." + String(end),
          "edge",
          [s * x, 0.78 * h, end * w * 0.5],
          [10, 14, 10],
          true,
        );
    }
    if (d) {
      f.turn("cover", "enamel", [
        [0, h + 1],
        [r + 5, h + 1],
        [r + 3, h + 5],
        [0.67 * r, h + 5 + d * 0.77],
        [0, h + 5 + d],
      ]);
      f.ring("lid-trim", "edge", r + 3, h + 4, 2);
      f.tube(
        "lid-grip",
        "grip",
        samples(
          f.steps,
          (t) =>
            [
              r * 0.25 * Math.cos(t * Math.PI),
              h + d * 0.9 + 4 + (p.loopHeight + 0.1 * d) * Math.sin(t * Math.PI),
              0,
            ] as P,
        ),
        f.live ? Math.min(7, 2 + 0.9 * d) : 7,
      );
      // Omit the entire action when the design has no cover. Include
      // the belly swell, otherwise the domed cover can land in the wall.
      f.live?.parkLid(["cover", "lid-trim", "lid-grip"], h + 1, 2 * r + bulge + 22);
    }
    for (let i = 0; i < p.hoops && f.level < 2; i++) {
      const y = 12 + 9 * i;
      f.ring("hoop." + String(i), "edge", r + (bulge * (y - 5)) / (0.47 * h - 5), y, 2.4);
    }
  },
});
