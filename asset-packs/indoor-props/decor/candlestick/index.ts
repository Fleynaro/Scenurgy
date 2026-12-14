import { design } from "../../home/design";
import { around, orbit, samples, type P } from "../../home/forge";

export default design({
  id: "candlestick",
  category: "decor",
  name: "Candlestick",
  description:
    "A turned metal candlestick with a flared drip tray, wax taper, wick and optional finger loop.",
  tags: ["candle", "stand", "taper", "decor"],
  palette: [0xb98949, 0xf3dbb5, 0x815934],
  controls: {
    foot: [61, 37, 93, "Foot radius.", "mm"],
    stem: [137, 47, 243, "Height to drip tray.", "mm"],
    shaft: [11, 7, 17, "Main stem radius.", "mm"],
    dish: [43, 29, 64, "Drip tray radius.", "mm"],
    collars: [3, 0, 6, "Decorative ring count."],
    wax: [129, 0, 261, "Candle height above socket.", "mm"],
    radius: [14, 8, 24, "Candle radius.", "mm"],
    loop: [0, 0, 46, "Optional carry loop projection.", "mm"],
    drips: [3, 0, 7, "Wax run count."],
  },
  defaultName: "Parlour brass",
  examples: [
    [
      "Bedside chamberstick",
      "Wide low base with a finger loop and short taper.",
      { foot: 81, stem: 54, loop: 42, wax: 92, collars: 1, body: 0x75422c },
    ],
    [
      "Tall altar stand",
      "High stem and an unburnt ivory candle.",
      { stem: 216, wax: 234, radius: 18, dish: 54, drips: 0, body: 0xbbc2c1, accent: 0xfff7dc },
    ],
  ],
  draw(f, p) {
    const { foot: b, stem: h, shaft: s, dish: r, radius: w } = p;
    // The stem flares into both the base and the catch dish. Scale stations
    // with stem height to avoid inverted sections on the shortest chambersticks.
    f.turn("stand", "copper", [
      [0, 0],
      [b, 0],
      [b, 6],
      [b * 0.77, 10],
      [s * 1.3, h * 0.28],
      [s, h * 0.42],
      [s, h * 0.79],
      [s * 1.6, h],
      [0, h],
    ]);
    f.turn("dish", "copper", [
      [0, h - 5],
      [r * 0.6, h - 4],
      [r, h + 8],
      [r - 3, h + 10],
      [r * 0.6, h + 1],
      [0, h + 1],
    ]);
    f.cyl("socket", "edge", w + 5, h, h + 22);
    for (let i = 0; i < p.collars; i++)
      f.ring(
        "collar." + String(i),
        "edge",
        s * 1.19,
        h * (0.38 + (0.38 * i) / Math.max(1, p.collars - 1)),
        s * 0.31,
      );
    if (p.loop)
      f.tube(
        "loop",
        "copper",
        samples(
          f.steps,
          (t) =>
            [s + p.loop * Math.sin(Math.PI * t), h * (0.55 + 0.32 * Math.cos(Math.PI * t)), 0] as P,
        ),
        4,
      );
    if (p.wax) {
      const y = h + 22 + p.wax;
      f.cyl("taper", "wax", w, h + 17, y);
      f.rod("wick", "wick", [0, y, 0], [2, y + 9, 0], 1.55);
      if (f.live) {
        // Extinguishing a taper removes only its flame; the wick and wax
        // remain visible. There are no halos painted onto adjacent stock.
        f.turn("flame", "flame", [
          [0, y + 3],
          [4.4, y + 9],
          [3.4, y + 15],
          [0, y + 27],
        ]);
        f.live.practical({
          id: "flame",
          lens: "flame",
          at: [0, y + 13, 0],
          color: 0xffb454,
          emission: 1.55,
          on: true,
          range: 0.7,
          intensity: 0.22,
          hideWhenOff: true,
          label: "Candle flame",
        });
      }
      if (f.level < 2)
        around(p.drips, (a, i) => {
          const end = orbit(w, y - p.wax * (0.07 + 0.13 * Math.sin(a + 1) ** 2), a);
          f.rod("drip." + String(i), "wax", orbit(w, y, a), end, 1.8, 2.2);
          f.orb("drop." + String(i), "wax", end, [2.4, 3, 2.4], true);
        });
    }
  },
});
