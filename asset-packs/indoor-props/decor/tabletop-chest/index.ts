import { design } from "../../home/design";
import { pair, type P } from "../../home/forge";

export default design({
  id: "tabletop-chest",
  category: "decor",
  name: "Tabletop chest",
  description:
    "A small keepsake box with arched lid, separately bound straps, front clasp and mounted corner studs.",
  tags: ["chest", "jewelry", "box", "keepsake"],
  palette: [0x844d2d, 0x473025, 0xc29852],
  controls: {
    length: [251, 134, 368, "Width across front.", "mm"],
    span: [144, 92, 232, "Front to back depth.", "mm"],
    height: [104, 67, 192, "Height to the lid seam.", "mm"],
    crown: [43, 13, 92, "Rise of the domed lid.", "mm"],
    straps: [2, 0, 4, "Binding straps over lid."],
    band: [14, 7, 23, "Strap width.", "mm"],
    foot: [11, 0, 25, "Height of feet.", "mm"],
    clasp: [37, 17, 59, "Width of plated clasp.", "mm"],
    pins: [4, 0, 6, "Decorative studs on each side of clasp."],
  },
  defaultName: "Carved casket",
  examples: [
    [
      "Travel box",
      "Shallow dome, close straps and no feet.",
      { length: 291, height: 94, crown: 21, foot: 0, straps: 4, band: 10, body: 0x553928 },
    ],
    [
      "Jewellery chest",
      "Fine arched lid set on brass feet.",
      {
        length: 185,
        span: 133,
        height: 88,
        crown: 51,
        straps: 2,
        clasp: 28,
        pins: 2,
        body: 0x733745,
        trim: 0xe6bd60,
      },
    ],
  ],
  draw(f, p) {
    const { length: l, span: d, height: h, foot: b, crown: c } = p;
    const y = h + b;
    if (b)
      for (const s of pair)
        for (const j of pair)
          f.cyl("foot." + String(s) + "." + String(j), "edge", 11, 0, b, [
            s * 0.39 * l,
            0,
            j * 0.36 * d,
          ]);
    if (!f.live) f.panel("coffer", "wood", [0, b + h / 2, 0], [l, h, d], 7);
    else {
      const wall = Math.min(9, d * 0.074);
      f.panel("coffer", "wood", [0, b + wall / 2, 0], [l, wall, d], 4);
      for (const s of pair) {
        f.panel(
          "end." + String(s),
          "wood",
          [(s * (l - wall)) / 2, b + (wall + h) / 2, 0],
          [wall, h - wall, d],
          1,
        );
        f.panel(
          "wall." + String(s),
          "wood",
          [0, b + (wall + h) / 2, (s * (d - wall)) / 2],
          [l - 2 * wall, h - wall, wall],
          1,
        );
      }
    }
    f.panel("rim", "handle", [0, y, 0], [l + 3, 8, d + 2], 4);
    // Project all trims and end cheeks from the same elliptic arc so a deep
    // crown never exposes open ends or strips hovering above the shell.
    const arc = (t: number, x: number, delta = 0): P => [
      x,
      y + (c + delta) * Math.sin(t * Math.PI),
      (d / 2 + delta) * Math.cos(t * Math.PI),
    ];
    f.sheet("lid", "wood", f.steps, 1, (t, u) => arc(t, (u - 0.5) * l));
    for (const s of pair)
      f.sheet("cheek." + String(s), "wood", f.steps, 1, (t, u) => {
        const [x, Y, z] = arc(t, (s * l) / 2);
        return [x, y + (Y - y) * u, z];
      });
    for (let i = 0; i < p.straps; i++) {
      const x = (p.straps === 1 ? 0 : (i / (p.straps - 1) - 0.5) * 0.73) * l;
      f.sheet("strap." + String(i), "edge", f.steps, 1, (t, u) =>
        arc(t, x + (u - 0.5) * p.band, 1.7),
      );
      for (const s of pair)
        f.panel(
          "binding." + String(i) + "." + String(s),
          "edge",
          [x, b + h * 0.5, s * (d / 2 + 1)],
          [p.band, h, 4],
          1,
        );
    }
    f.panel("clasp", "edge", [0, y - h * 0.19, d * 0.5 + 4], [p.clasp, 0.47 * h, 7], 3);
    f.orb("catch", "iron", [0, y - h * 0.22, d * 0.5 + 9], [5, 7, 3], true);
    for (const s of pair)
      if (f.level < 2)
        for (let i = 0; i < p.pins; i++)
          f.orb(
            "stud." + String(s) + "." + String(i),
            "edge",
            [s * 0.42 * l, b + (h * (i + 1)) / (p.pins + 1), d * 0.5],
            [3, 3, 2],
            true,
          );

    if (f.live) {
      // The clasp is attached to the case. The rim, domed lid, end
      // cheeks and metal bands share the same rear pin, even after Z fit.
      const lid = [
        "rim",
        "lid",
        "cheek.-1",
        "cheek.1",
        ...Array.from({ length: p.straps }, (_, i) => "strap." + String(i)),
      ];
      f.live.add({
        id: "open",
        path: ["lid"],
        label: "Chest lid",
        initial: 0,
        durationTicks: 48,
        outputs: lid.map((part) => ({
          part,
          kind: "hinge",
          pivot: [0, y, -d / 2 - 1],
          axis: [-1, 0, 0],
          radians: Math.PI * 0.55,
        })),
      });
    }
  },
});
