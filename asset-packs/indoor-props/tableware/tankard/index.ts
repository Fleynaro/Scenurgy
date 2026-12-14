import { design } from "../../home/design";
import { around, orbit, samples, tau, type P } from "../../home/forge";

export default design({
  id: "tankard",
  category: "tableware",
  name: "Tankard",
  description: "A coopered mug with individually addressable timber staves and binding hoops.",
  tags: ["ale", "mug", "barrel"],
  palette: [0xa26130, 0x693519, 0xb9b9b7],
  controls: {
    radius: [54, 36, 74, "Outer radius at the base.", "mm"],
    height: [139, 90, 186, "Wall height.", "mm"],
    taper: [11, 0, 23, "Narrowing toward mouth.", "%"],
    staves: [14, 8, 23, "Timber stave count."],
    wall: [6, 3, 9, "Wall thickness.", "mm"],
    hoops: [3, 2, 5, "Binding hoop count."],
    band: [7, 3, 12, "Hoop width.", "mm"],
    ear: [41, 23, 60, "Handle extension.", "mm"],
    grip: [8, 5, 12, "Grip radius.", "mm"],
  },
  defaultName: "Alehouse oak",
  examples: [
    [
      "Fine mead vessel",
      "Slender dark wood and fine brass hoops.",
      {
        radius: 43,
        height: 164,
        taper: 5,
        staves: 19,
        hoops: 4,
        band: 5,
        ear: 34,
        body: 0x562e1a,
        trim: 0xdfae54,
      },
    ],
    [
      "Broad mug",
      "Low, wide staves and heavy bindings.",
      { radius: 66, height: 110, staves: 9, hoops: 2, band: 12, ear: 53, grip: 11, body: 0xbd8747 },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, wall: w } = p;
    const radius = (t: number) => r * (1 - (t * p.taper) / 100);
    // The liner closes the seams. Each hoop has its own fitting radius and
    // enough segments to stay outside the staves at the coarsest level.
    f.turn("liner", "handle", [
      [0, 0],
      [r - 1, 0],
      [radius(1) - 1, h],
      [radius(1) - w, h],
      [r - w, w],
      [0, w],
    ]);
    around(p.staves, (a, i) => {
      const z = tau / p.staves;
      f.sheet("stave." + String(i), "wood", 1, f.level === 0 ? 3 : 1, (u, v) =>
        orbit(radius(u), h * u, a + z * (0.025 + 0.95 * v)),
      );
    });
    for (let i = 0; i < p.hoops; i++) {
      const t = 0.09 + (0.82 * i) / (p.hoops - 1),
        s = radius(t),
        a = h * t;
      f.turn(
        "hoop." + String(i),
        "edge",
        [
          [s - 1, a - p.band / 2],
          [s + 1.7, a - p.band / 2],
          [s + 1.7, a + p.band / 2],
          [s - 1, a + p.band / 2],
        ],
        undefined,
        1,
        Math.max(f.sides, p.staves * 2),
      );
    }
    f.tube(
      "handle",
      "handle",
      samples(f.steps, (t) => {
        const u = 0.5 + 0.326 * Math.cos(t * Math.PI);
        return [radius(u) + p.ear * Math.sin(t * Math.PI) - 2, h * u, 0] as P;
      }),
      p.grip,
    );
  },
});
