import { design } from "../../home/design";
import { origin, samples, type P } from "../../home/forge";

export default design({
  id: "teacup",
  category: "tableware",
  name: "Teacup",
  description: "A flared porcelain cup on a pedestal with a recurved ear and painted bands.",
  tags: ["tea", "coffee", "cup", "porcelain"],
  palette: [0xece3c7, 0x445c8b, 0xd39845],
  controls: {
    radius: [51, 32, 74, "Rim radius.", "mm"],
    height: [69, 51, 115, "Overall height.", "mm"],
    foot: [8, 4, 16, "Raised foot height.", "mm"],
    flare: [34, 10, 52, "Lower narrowing relative to rim.", "%"],
    wall: [3, 2, 5, "Porcelain gauge.", "mm"],
    reach: [31, 21, 54, "Projection of the ear.", "mm"],
    handle: [4, 3, 8, "Ear radius.", "mm"],
    span: [58, 42, 77, "Vertical spread of the ear.", "%"],
    stripes: [2, 0, 4, "Painted lines under the rim."],
  },
  defaultName: "Chinoiserie blue",
  examples: [
    [
      "Fluted café",
      "Tall, narrow vessel and a deep handle.",
      {
        radius: 38,
        height: 99,
        flare: 17,
        span: 69,
        handle: 6,
        reach: 39,
        body: 0x702f31,
        accent: 0x382f2c,
        stripes: 1,
      },
    ],
    [
      "Afternoon tea",
      "Wide fine china and three gold lines.",
      {
        radius: 65,
        height: 63,
        foot: 12,
        flare: 49,
        wall: 2,
        stripes: 3,
        accent: 0xc59753,
        trim: 0x275354,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, foot: y, wall: w } = p;
    const b = r * (1 - p.flare * 0.01);
    const width = (t: number) => b + (r - b) * Math.sin(t * Math.PI * 0.5);
    const level = (t: number) => y + (h - y) * t;
    f.cyl("foot", "slip", b * 0.84, 0, y, origin, b * 0.71);
    f.turn("bowl", "ceramic", [
      [0, y],
      ...samples(f.steps / 2, (t) => [width(t), level(t)] as const),
      ...samples(f.steps / 2, (t) => [width(1 - t) - w, h - (h - y - w) * t] as const),
      [0, y + w],
    ]);
    // Both ear roots follow the actual side profile rather than the rim width.
    f.tube(
      "ear",
      "ceramic",
      samples(f.steps, (t) => {
        const u = 0.5 + 0.005 * p.span * Math.cos(Math.PI * t);
        return [width(u) - w / 2 + p.reach * Math.sin(t * Math.PI), level(u), 0] as P;
      }),
      p.handle,
    );
    f.ring("lip", "glaze", r - w * 0.5, h, 1.8);
    for (let i = 0; i < p.stripes; i++) {
      const t = 0.84 - 0.097 * i;
      f.ring("border." + String(i), "slip", width(t), level(t), i === 0 ? 1.7 : 0.8);
    }
  },
});
