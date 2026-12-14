import { design } from "../../home/design";
import { add, pair, samples, type P } from "../../home/forge";

export default design({
  id: "incense-holder",
  category: "decor",
  name: "Incense holder",
  description: "A ceramic ash boat with a rising tip, rolled sides, stick socket and inlaid dots.",
  tags: ["aroma", "holder", "incense", "decor"],
  palette: [0x2d5d69, 0x8d4c34, 0xe5b657],
  controls: {
    length: [281, 175, 377, "Boat length.", "mm"],
    width: [52, 39, 94, "Outside width.", "mm"],
    rise: [21, 8, 46, "Upturn at ends.", "mm"],
    scoop: [8, 3, 15, "Channel depth.", "mm"],
    rim: [3, 1, 5, "Edge piping radius.", "mm"],
    stick: [216, 0, 287, "Optional incense stick length.", "mm"],
    angle: [31, 17, 69, "Inclination above horizontal.", "deg"],
    socket: [12, 7, 16, "Radius of the seat.", "mm"],
    dots: [8, 0, 16, "Inlaid dot count."],
  },
  defaultName: "Sandalwood boat",
  examples: [
    [
      "Porcelain tray",
      "Broad empty rest with a deep scoop.",
      { angle: 51, width: 84, stick: 0, rise: 32, scoop: 14, dots: 0, body: 0xe6d8b6 },
    ],
    [
      "Altar rest",
      "A long slim tray with close gilt inlay.",
      { length: 339, width: 43, angle: 49, stick: 211, dots: 13, trim: 0xdba249, body: 0x654351 },
    ],
  ],
  draw(f, p) {
    const { length: l, width: w } = p;
    const arc = (t: number, u: number): P => [
      l * (t - 0.5),
      4 + p.rise * (2 * t - 1) ** 6 + p.scoop * u * u,
      0.5 * w * u * (0.84 + 0.16 * Math.sin(t * Math.PI)),
    ];
    // Both raised edges and the socket sample the same channel function.
    f.sheet("boat", "ceramic", f.steps * 2, f.steps / 2, (t, v) => arc(t, 2 * v - 1));
    for (const s of pair)
      f.tube(
        "lip." + String(s),
        "glaze",
        samples(f.steps * 2, (t) => arc(t, s)),
        p.rim,
      );
    f.panel("foot", "ceramic", [0, 2, 0], [0.54 * l, 4, 0.5 * w], 5);
    const root = arc(0.069, 0),
      u = (p.angle * Math.PI) / 180;
    f.orb("socket", "glaze", root, [p.socket, p.socket, p.socket], true);
    if (p.stick) {
      const end = add(root, [p.stick * Math.cos(u), p.stick * Math.sin(u), 0]);
      f.rod("stick", "handle", root, end, 2.1);
      f.orb("ash", "iron", end, [2.4, 2.4, 2.4], true);
      if (f.live) {
        // The glowing tip sits ahead of the cold ash, not at the centre
        // of the stand. No stick means no ember and no light or switch.
        const hot = add(end, [1.7 * Math.cos(u), 1.7 * Math.sin(u), 0]);
        f.orb("ember", "ember", hot, [2.25, 2.25, 2.25], true);
        f.live.practical({
          id: "ember",
          lens: "ember",
          at: hot,
          color: 0xe75724,
          emission: 0.95,
          on: true,
          range: 0.14,
          intensity: 0.007,
          hideWhenOff: true,
          label: "Incense ember",
        });
      }
    }
    if (f.level < 2)
      for (let i = 0; i < p.dots; i++)
        f.orb(
          "dot." + String(i),
          "glaze",
          arc(0.18 + (0.71 * i) / Math.max(1, p.dots - 1), 0),
          [2.4, 0.8, 2.4],
          true,
        );
  },
});
