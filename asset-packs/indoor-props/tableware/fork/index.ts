import { design } from "../../home/design";
import { samples, type P } from "../../home/forge";

export default design({
  id: "fork",
  category: "tableware",
  name: "Fork",
  description: "A dining fork with sprung tines, contrasting grip and fitted collar.",
  tags: ["cutlery", "fork", "dinner"],
  palette: [0xbcbec2, 0x602f1e, 0xc49758],
  controls: {
    handle: [119, 75, 162, "Handle length.", "mm"],
    width: [18, 11, 24, "Grip width.", "mm"],
    gauge: [7, 4, 11, "Grip thickness.", "mm"],
    neck: [41, 23, 62, "Bare metal neck length.", "mm"],
    prongs: [4, 3, 6, "Independent tine count."],
    span: [26, 19, 36, "Width at the shoulder.", "mm"],
    length: [42, 24, 58, "Tine length.", "mm"],
    lift: [7, 2, 15, "Tine upturn.", "mm"],
    rivetCount: [2, 0, 4, "Grip studs."],
  },
  defaultName: "Walnut service",
  examples: [
    [
      "Dessert fork",
      "Short narrow head and pearl grip.",
      { prongs: 3, span: 21, handle: 86, neck: 27, length: 31, accent: 0xe5d9c3, rivetCount: 1 },
    ],
    [
      "Serving fork",
      "Broad head with a gilded collar.",
      { prongs: 5, span: 35, handle: 146, length: 54, width: 23, trim: 0xe6b24d, rivetCount: 4 },
    ],
  ],
  draw(f, p) {
    const { handle: l, width: w, gauge: g, span: s, neck: n } = p;
    f.panel("grip", "handle", [-l / 2, g / 2, 0], [l, g, w], w * 0.47);
    f.panel("ferrule", "edge", [-6, 0.5 * g, 0], [11, g + 1, w], 3);
    f.panel("neck", "steel", [n / 2, 0.5 * g, 0], [n + 3, 3.5, w * 0.5], 3);
    f.panel("shoulder", "steel", [n, 0.5 * g, 0], [12, 3.5, s], 5);
    // Derive tine section from pitch so every allowed count leaves visible gaps.
    for (let i = 0; i < p.prongs; i++) {
      const pitch = s / p.prongs;
      const z = (i + 0.5 - p.prongs / 2) * pitch;
      f.tube(
        "tine." + String(i),
        "steel",
        samples(f.steps / 2, (t) => [n + 3 + p.length * t, 0.5 * g + p.lift * t * t, z] as P),
        (t) => Math.min(2.1, pitch * 0.33) * (1 - 0.66 * t),
      );
    }
    for (let i = 0; i < p.rivetCount && f.level < 2; i++)
      f.cyl(
        "stud." + String(i),
        "edge",
        2,
        g - 0.4,
        g + 0.6,
        [(-l * (i + 1)) / (p.rivetCount + 1), 0, 0],
        2,
        1,
        f.wire,
      );
  },
});
