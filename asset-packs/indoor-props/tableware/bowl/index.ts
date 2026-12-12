import { design } from "../../home/design";
import { samples } from "../../home/forge";

export default design({
  id: "bowl",
  category: "tableware",
  name: "Bowl",
  description: "An open bowl with a shaped ceramic wall, raised foot and underglaze bands.",
  tags: ["rice", "soup", "bowl"],
  palette: [0x24676d, 0xd2ad61, 0xece0be],
  controls: {
    radius: [86, 55, 153, "Mouth radius.", "mm"],
    height: [67, 43, 121, "Height to the lip.", "mm"],
    heel: [42, 27, 67, "Foot diameter relative to mouth.", "%"],
    roundness: [38, 8, 87, "Bow of the profile.", "%"],
    wall: [5, 3, 7, "Approximate shell thickness.", "mm"],
    stand: [7, 3, 13, "Height of the foot ring.", "mm"],
    lip: [3, 1, 5, "Rolled lip radius.", "mm"],
    bands: [3, 0, 6, "Stripes under the lip."],
    spacing: [6, 3, 9, "Stripe spacing relative to height.", "%"],
  },
  defaultName: "Sea glaze",
  examples: [
    [
      "Deep rice bowl",
      "Tight foot and steep sides.",
      {
        radius: 66,
        height: 94,
        heel: 32,
        roundness: 18,
        body: 0xe5d9bf,
        accent: 0x274963,
        bands: 1,
      },
    ],
    [
      "Carved basin",
      "Wide foot and heavy rolled rim.",
      {
        radius: 142,
        height: 59,
        roundness: 70,
        heel: 54,
        lip: 5,
        body: 0x924c2d,
        bands: 4,
        spacing: 8,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, stand: y, wall: w } = p;
    const b = (r * p.heel) / 100;
    const radius = (t: number) => b + (r - b) * (t + p.roundness * 0.01 * t * (1 - t));
    const outer = (t: number): [number, number] => [radius(t), y + (h - y) * t];
    const inner = (t: number): [number, number] => [radius(1 - t) - w, h - (h - y - w) * t];
    // The quadratic derivative stays positive for every admitted roundness.
    f.turn("foot", "slip", [
      [b * 0.72, y],
      [b * 0.72, 0],
      [b * 0.9, 0],
      [b * 0.9, y],
    ]);
    f.turn("ceramic", "ceramic", [
      [0, y],
      ...samples(f.steps / 2, outer),
      ...samples(f.steps / 2, inner),
      [0, y + w],
    ]);
    f.ring("lip", "glaze", r - w / 2, h, p.lip);
    for (let i = 0; i < p.bands && f.level < 2; i++) {
      const [x, Y] = outer(0.86 - (p.spacing * i) / 100);
      f.ring("stripe." + String(i), i % 2 ? "slip" : "glaze", x, Y, 1.2);
    }
  },
});
