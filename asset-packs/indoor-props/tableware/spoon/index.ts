import { design } from "../../home/design";
import { add, samples, type P } from "../../home/forge";

export default design({
  id: "spoon",
  category: "tableware",
  name: "Spoon",
  description: "A table spoon with a concave oval bowl and a raised, studded handle.",
  tags: ["cutlery", "metal", "spoon"],
  palette: [0xc6cacd, 0x6a4531, 0xd0a157],
  controls: {
    length: [67, 43, 88, "Scoop length.", "mm"],
    width: [42, 27, 57, "Scoop width.", "mm"],
    dip: [11, 6, 17, "Bowl depth.", "mm"],
    shank: [112, 74, 157, "Handle reach.", "mm"],
    grip: [17, 11, 28, "Sleeve width.", "mm"],
    rise: [8, 0, 22, "Grip rise.", "mm"],
    throat: [37, 23, 55, "Portion of shank left bare.", "%"],
    studs: [3, 0, 6, "Inset stud count."],
  },
  defaultName: "Walnut soup spoon",
  examples: [
    [
      "Teaspoon",
      "Small head with a narrow ebony handle.",
      { length: 45, width: 29, dip: 7, shank: 80, grip: 12, studs: 1, accent: 0x2f2420 },
    ],
    [
      "Serving spoon",
      "Deep scoop on a long raised grip.",
      { length: 86, width: 56, dip: 16, shank: 153, rise: 20, grip: 26, studs: 5 },
    ],
  ],
  draw(f, p) {
    const a = p.length / 2,
      b = p.width / 2,
      h = p.dip,
      k = p.throat / 100;
    // Return the profile down the inside of the rim to leave an actual hollow.
    const bowl = (t: number): [number, number] => [
      a * Math.sin((t * Math.PI) / 2),
      h * (1 - Math.cos((t * Math.PI) / 2)),
    ];
    f.turn(
      "bowl",
      "steel",
      [
        ...samples(f.steps / 2, bowl),
        ...samples(f.steps / 2, (t) => {
          const [r, y] = bowl(1 - t);
          return [Math.max(0, r - 1), y + 1.3] as const;
        }),
      ],
      undefined,
      b / a,
    );
    const axis = (t: number): P => [-a - t * p.shank, h + t * p.rise, 0];
    f.rod("neck", "steel", axis(-0.01), axis(k + 0.03), 3.1, 3.8);
    f.tube(
      "grip",
      "handle",
      samples(f.steps / 2, (t) => axis(k + (1 - k) * t)),
      (t) => p.grip * (0.31 + 0.17 * t),
    );
    for (let i = 0; i < p.studs && f.level < 2; i++) {
      const t = (i + 1) / (p.studs + 1);
      f.orb(
        "stud." + String(i),
        "edge",
        add(axis(k + t * (1 - k)), [0, p.grip * (0.31 + 0.17 * t), 0]),
        [2, 1, 2],
        true,
      );
    }
  },
});
