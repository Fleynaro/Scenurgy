import { design } from "../../home/design";
import { add, samples, tau, type P } from "../../home/forge";

export default design({
  id: "frying-pan",
  category: "kitchen",
  name: "Frying pan",
  description:
    "A shallow skillet with a contrasting cooking surface, flared sides and a hanging eye.",
  tags: ["cookware", "skillet", "frying"],
  palette: [0x37516a, 0x825434, 0xbda05a],
  controls: {
    radius: [128, 82, 185, "Outer lip radius.", "mm"],
    height: [43, 26, 76, "Rise from table to rim.", "mm"],
    flare: [21, 7, 35, "Side flare measured as a fraction of lip radius.", "%"],
    floor: [6, 3, 10, "Heat spreader thickness.", "mm"],
    reach: [186, 116, 255, "Projecting handle length.", "mm"],
    rise: [33, 12, 69, "Lift at the end of the grip.", "mm"],
    width: [33, 22, 49, "Wooden grip width.", "mm"],
    eye: [10, 5, 15, "Radius of the brass hanging loop.", "mm"],
    pins: [2, 0, 4, "Number of inset brass rivets."],
  },
  defaultName: "Blue camp skillet",
  examples: [
    [
      "Heavy cast iron",
      "Short dark grip and a thick base, deep upright walls.",
      {
        radius: 157,
        height: 62,
        floor: 10,
        flare: 10,
        reach: 139,
        pins: 3,
        body: 0x373534,
        accent: 0x452d20,
        wear: 41,
      },
    ],
    [
      "Crêpe pan",
      "Thin low wall, generous flare and a raised handle.",
      { height: 26, flare: 31, rise: 48, reach: 215, width: 27, body: 0x963d23, pins: 1 },
    ],
  ],
  draw(f, p) {
    const { radius: r, height: h, floor: b, reach: l, width: w, rise: a } = p;
    const foot = r * (1 - p.flare / 100);
    // Split the coating and the shell at an actual seam rather than overlaying
    // two coincident discs, which would flicker as the camera moves away.
    f.turn("shell", "enamel", [
      [0, 0],
      [foot, 0],
      [foot + 6, 4],
      [r, h - 2],
      [r - 1, h],
      [r - 4, h],
    ]);
    f.turn("lining", "iron", [
      [r - 4, h],
      [foot + 1, b + 2],
      [foot - 5, b],
      [0, b],
    ]);
    f.ring("edge", "edge", r - 2, h, 2);
    const axis = (t: number): P => [r + t * l, h * 0.73 + t * a, 0];
    f.rod("anchor", "iron", axis(-0.19), axis(0.45), 9, 7);
    f.tube(
      "handle",
      "handle",
      samples(f.steps, (t) => axis(0.21 + t * 0.79)),
      (t) => w * (0.34 + 0.14 * t + 0.08 * Math.cos(t * tau)),
    );
    f.ring("eye", "edge", p.eye, h * 0.73 + a, 3.2, [r + l + p.eye, 0, 0]);
    for (let i = 0; i < p.pins && f.level < 2; i++) {
      const t = 0.29 + (0.55 * i) / Math.max(1, p.pins - 1);
      const center = axis(0.21 + 0.79 * t);
      const y = w * (0.34 + 0.14 * t + 0.08 * Math.cos(t * tau));
      f.orb("pin." + String(i), "edge", add(center, [0, y, 0]), [3, 1.1, 3], true);
    }
  },
});
