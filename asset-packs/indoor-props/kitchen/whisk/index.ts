import { design } from "../../home/design";
import { samples, tau, type P } from "../../home/forge";

export default design({
  id: "whisk",
  category: "kitchen",
  name: "Balloon whisk",
  description: "A wire whisk with independently bowed loops, a turned handle and a crimped throat.",
  tags: ["beater", "baking", "kitchen", "wire"],
  palette: [0xb5c5c8, 0x613320, 0xd6ae6a],
  controls: {
    length: [177, 103, 242, "Balloon length from ferrule to tip.", "mm"],
    radius: [39, 24, 57, "Maximum loop radius.", "mm"],
    loops: [7, 3, 12, "Number of separate wire loops."],
    wire: [1, 1, 3, "Wire radius.", "mm"],
    bow: [64, 35, 95, "Controls how late the wire opens toward its tip.", "%"],
    stagger: [10, 0, 25, "Separation between the ends of successive loops.", "mm"],
    handle: [132, 83, 176, "Length of the turned grip.", "mm"],
    grip: [14, 8, 21, "Outer grip radius.", "mm"],
    ferrule: [20, 9, 31, "Length of the compressed metal binding.", "mm"],
  },
  defaultName: "Beech balloon",
  examples: [
    [
      "Sauce whisk",
      "Small stiff balloon with five thick loops and a long handle.",
      { length: 125, radius: 26, loops: 5, wire: 2, bow: 44, handle: 159, accent: 0x423d38 },
    ],
    [
      "Pastry whisk",
      "Wide fine loops with a long, close neck.",
      { length: 209, radius: 55, loops: 11, bow: 85, stagger: 16, handle: 124, accent: 0xb6743b },
    ],
  ],
  draw(f, p) {
    const { radius: r, length: l, handle: h, grip: g } = p;
    // Parallel strands leave the ferrule together. A cosine along X folds each
    // strand back at its tip; distributing planes over half a turn avoids copies.
    const axis = (t: number): P => [t, r, 0];
    f.tube(
      "handle",
      "handle",
      samples(f.steps, (t) => axis(-p.ferrule - h + h * t)),
      (t) => g * (0.76 + 0.24 * Math.sin((t + 0.15) * Math.PI)),
    );
    f.rod("ferrule", "edge", axis(-p.ferrule), axis(2), g * 0.85, g * 0.57);
    for (let i = 0; i < p.loops; i++) {
      const a = (Math.PI * i) / p.loops;
      const path = samples(f.steps * 2, (t) => {
        const u = Math.sin(t * Math.PI);
        const spread = r * Math.sin(t * tau) * u ** (p.bow * 0.015);
        return [
          u * (l - (p.stagger * i) / p.loops),
          r + spread * Math.cos(a),
          spread * Math.sin(a),
        ] as P;
      });
      f.tube("wire." + String(i), "steel", path, p.wire, ([7, 5, 3] as const)[f.level]);
    }
  },
});
