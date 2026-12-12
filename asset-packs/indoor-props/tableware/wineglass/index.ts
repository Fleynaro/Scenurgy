import { design } from "../../home/design";
import { samples } from "../../home/forge";

export default design({
  id: "wineglass",
  category: "tableware",
  name: "Wineglass",
  description: "A transparent curved bowl and flared foot on a slim glass stem.",
  tags: ["goblet", "stemware", "wine"],
  palette: [0x9dc8cc, 0x658e94, 0xd4ad64],
  controls: {
    radius: [41, 28, 63, "Maximum bowl radius.", "mm"],
    bowl: [93, 60, 141, "Bowl height.", "mm"],
    stem: [83, 42, 139, "Stem length.", "mm"],
    neck: [79, 58, 100, "Mouth diameter relative to bowl.", "%"],
    bulge: [49, 31, 68, "Height of the widest point.", "%"],
    wall: [2, 1, 4, "Lip thickness.", "mm"],
    foot: [38, 24, 58, "Radius of spread foot.", "mm"],
    shaft: [4, 3, 8, "Stem radius.", "mm"],
    bead: [8, 0, 14, "Coloured foot bead radius.", "mm"],
    rim: [1, 0, 3, "Gilded edging radius.", "mm"],
  },
  defaultName: "Etched glass",
  examples: [
    [
      "Flute",
      "Tall narrow glass with undressed stem.",
      {
        radius: 29,
        bowl: 133,
        stem: 115,
        neck: 82,
        bulge: 64,
        bead: 0,
        foot: 31,
        body: 0xd4ddd5,
        rim: 0,
      },
    ],
    [
      "Festive goblet",
      "Wide tinted goblet with a large bead.",
      {
        radius: 58,
        bowl: 85,
        stem: 57,
        neck: 90,
        foot: 51,
        shaft: 6,
        bead: 13,
        rim: 2,
        body: 0xb77773,
        accent: 0x704342,
      },
    ],
  ],
  draw(f, p) {
    const { radius: r, stem: l, bowl: h, shaft: s, foot: b, wall: w } = p;
    const y = l + 8,
      a = p.bulge / 100;
    f.turn("foot", "glass", [
      [0, 0],
      [b, 0],
      [b, 3],
      [b * 0.6, 5],
      [s * 1.7, 9],
      [0, 9],
    ]);
    f.turn("stem", "glass", [
      [s * 1.75, 7],
      [s, 16],
      [s, y - 9],
      [s * 2.4, y + 2],
      [0, y + 2],
    ]);
    if (p.bead) f.orb("knot", "slip", [0, l * 0.36 + 6, 0], [p.bead, p.bead * 1.32, p.bead]);
    // The quadratic and sine meet at a common tangent at the widest point.
    // Return to the centre below the lip so the bowl is genuinely hollow.
    const width = (t: number) =>
      t < a
        ? r * Math.sin((Math.PI * 0.5 * t) / a)
        : r * (1 - (1 - p.neck / 100) * ((t - a) / (1 - a)) ** 2);
    f.turn("bowl", "glass", [
      ...samples(f.steps, (t) => [width(t), y + t * h] as const),
      ...samples(f.steps, (t) => [Math.max(0, width(1 - t) - w), y + h - t * (h - w)] as const),
    ]);
    if (p.rim) f.ring("rim", "edge", width(1) - w / 2, y + h, p.rim);
  },
});
