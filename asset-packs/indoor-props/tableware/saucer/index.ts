import { design } from "../../home/design";
import { around, orbit } from "../../home/forge";

export default design({
  id: "saucer",
  category: "tableware",
  name: "Saucer",
  description: "A stepped saucer with a recessed cup seat, lifting rim and radial glaze strokes.",
  tags: ["tea", "saucer", "coaster"],
  palette: [0xf9efd6, 0x426086, 0xbe9357],
  controls: {
    radius: [78, 56, 114, "Outer radius.", "mm"],
    height: [17, 13, 31, "Raised lip height.", "mm"],
    seat: [41, 28, 52, "Seat radius relative to the lip.", "%"],
    wellDepth: [4, 2, 6, "Cup locating shoulder height.", "mm"],
    skirt: [72, 62, 84, "Start of the outer slope.", "%"],
    rimBand: [3, 1, 5, "Rolled rim radius.", "mm"],
    strokes: [18, 0, 32, "Radial accent count."],
    ink: [2, 1, 3, "Painted stroke width scale.", "mm"],
  },
  defaultName: "Patterned tea service",
  examples: [
    [
      "Plain stoneware",
      "Deep unpainted rim.",
      {
        radius: 91,
        height: 24,
        seat: 47,
        strokes: 0,
        rimBand: 5,
        body: 0x866449,
        accent: 0x5a4c38,
      },
    ],
    [
      "Espresso saucer",
      "Tight seat and fine border rays.",
      { radius: 58, height: 15, seat: 38, skirt: 69, ink: 1, strokes: 26, accent: 0x245453 },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, wellDepth: w } = p;
    const a = (r * p.seat) / 100,
      b = (r * p.skirt) / 100;
    f.turn("seat", "ceramic", [
      [0, 0],
      [a, 0],
      [b, w],
      [r, h - 3],
      [r, h],
      [b, w + 4],
      [a + 3, w + 4],
      [a, 4],
      [0, 4],
    ]);
    f.ring("locator", "glaze", a + 2, w + 4, 1.5);
    f.ring("ridge", "glaze", r, h, p.rimBand);
    // The strokes follow the exact incline, leaving the locating well clear.
    if (f.level < 2)
      around(p.strokes, (angle, i) => {
        const point = (t: number) => orbit(b + (r - b) * t, 4 + w + (h - w - 4) * t, angle);
        f.rod("ray." + String(i), "slip", point(0.07), point(0.77), p.ink, 0.7);
      });
  },
});
