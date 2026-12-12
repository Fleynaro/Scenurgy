import { design } from "../../home/design";
import { around, orbit, origin, pair, samples } from "../../home/forge";

export default design({
  id: "hourglass",
  category: "decor",
  name: "Hourglass",
  description: "A framed sand timer with twin glass bulbs, sand mounds and an adjustable stream.",
  tags: ["timer", "sand", "glass"],
  palette: [0xabc8c3, 0xd09952, 0x774023],
  controls: {
    radius: [62, 41, 93, "End plate radius.", "mm"],
    height: [216, 137, 322, "Total height.", "mm"],
    plate: [14, 8, 22, "Thickness of wooden plates.", "mm"],
    bulb: [66, 49, 74, "Bulb diameter relative to frame.", "%"],
    throat: [5, 3, 9, "Width scale of the throat.", "mm"],
    columns: [4, 3, 7, "Post count."],
    shaft: [5, 3, 8, "Post radius.", "mm"],
    remaining: [42, 0, 100, "Sand remaining in the upper chamber.", "%"],
    stream: [1, 0, 2, "Visible falling thread radius.", "mm"],
  },
  defaultName: "Walnut timer",
  examples: [
    [
      "Apothecary timer",
      "Small broad bulbs and a simple three-post frame.",
      { radius: 47, height: 159, bulb: 71, columns: 3, remaining: 71, trim: 0xb98b51 },
    ],
    [
      "Spent sandglass",
      "Tall heavily guarded timer with sand at rest.",
      { height: 293, radius: 73, columns: 6, shaft: 7, remaining: 0, trim: 0x48312b },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, plate: t, throat: k } = p;
    const b = r * p.bulb * 0.01,
      y = h / 2,
      a = y - t;
    f.cyl("bottom", "inlay", r, 0, t);
    f.cyl("top", "inlay", r, h - t, h);
    around(p.columns, (u, i) => {
      const radius = r * 0.88;
      f.rod("post." + String(i), "inlay", orbit(radius, t, u), orbit(radius, h - t, u), p.shaft);
      if (f.level < 2)
        for (const s of pair)
          f.orb(
            "collar." + String(i) + "." + String(s),
            "brass",
            orbit(radius, y + s * (a - 8), u),
            [p.shaft * 1.5, 6, p.shaft * 1.5],
            true,
          );
    });
    // Symmetric lobes share a narrow waist. Derive sand radii from the same
    // bulb function to keep the fill inside the glass, including at empty/full.
    const width = (u: number) => k + (b - k) * Math.sin(Math.abs(u) * 2.18) ** 1.45;
    f.turn(
      "bulbs",
      "glass",
      samples(f.steps * 2, (t) => [width(t * 2 - 1), t * 2 * a + p.plate] as const),
    );
    const ratio = p.remaining * 0.01;
    if (ratio > 0)
      f.turn("upper-sand", "sand", [
        [0, y],
        ...samples(
          f.steps / 2,
          (t) => [width(t * ratio * 0.76) * 0.84, y + t * ratio * 0.76 * a] as const,
        ),
        [0, y + ratio * 0.76 * a],
      ]);
    if (ratio < 1)
      f.turn("lower-sand", "sand", [
        [0, t],
        [b * 0.61, t],
        [b * 0.58, t + 0.17 * a * (1 - ratio)],
        [0, t + 0.66 * a * (1 - ratio)],
      ]);
    if (ratio > 0 && ratio < 1 && p.stream)
      f.cyl("stream", "sand", p.stream, t + 0.62 * a * (1 - ratio), y, origin, p.stream, 1, f.wire);
  },
});
