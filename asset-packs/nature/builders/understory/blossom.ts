import type { Vec3 } from "@scenurgy/contracts";
import { add, mix, noise, radial, tau, up } from "../tree/growth/arbor";
import { linear } from "../tree/growth/mesh";
import { colour, detail } from "./controls";
import { blade, bud, mul } from "./forms";
import type { Pass } from "./mesh";

/** One shared terminal module for herbaceous stems and woody sprigs.
 * Pin the opening independently from hue, count or placement. */
export const flowerAxes = {
  petals: detail("Petals per flower", 10, 3, 20, 1),
  petalLength: detail("Petal length", 27, 5, 98, 1, "mm"),
  petalWidth: detail("Petal width / length", 0.47, 0.08, 1.2),
  petalCup: detail("Petal cup (− = reflexed)", 0.08, -1, 1),
  petalArch: detail("Petal arch", 0.29, 0, 1),
  petalPoint: detail("Petal point", 0.25),
  disc: detail("Flower centre / petal length", 0.37, 0.08, 0.98),
  petal: colour("Petal base", 0xffe7a4),
  margin: colour("Petal edge", 0xfffaf1),
  pollen: colour("Flower heart", 0xefac2d),
};
type Flower = { readonly [K in keyof typeof flowerAxes]: number } & { readonly seed: number };

/** @param p - Low-level petal vector. @param pass - Requested mesh tier.
 * @param parent - Supporting stem or branch. @param center - Its actual
 * centreline endpoint. @param index - Stable bud address, not draw order. */
export function flower(p: Flower, pass: Pass, parent: string, center: Vec3, index: number) {
  const l = pass.level,
    rnd = (k: number) => noise(p.seed, index, 850 + k);
  const reach = p.petalLength * 0.001 * (0.9 + 0.2 * rnd(1)),
    r = reach * p.disc;
  const head = parent + "-disc",
    a0 = tau * rnd(2);
  const base = linear(p.petal),
    edge = linear(p.margin),
    heart = linear(p.pollen);
  pass.part(head, "Floret", parent, "pollen", "flowerDisc", () => {
    bud(pass, center, r, r * 0.56, heart, ([10, 7, 5, 4] as const)[l], ([4, 3, 2, 1] as const)[l]);
  });
  // Thinning removes exposed secondary petals, never their receptacle.
  // Reuse the original radial order, opening and hue at all tiers.
  const stride = l < 2 || p.petals < 8 ? 1 : l === 3 && p.petals >= 16 ? 4 : 2;
  for (let j = 0; j < p.petals; j += stride) {
    const a = a0 + (tau * (j + 0.075 * (rnd(j + 7) - 0.5))) / p.petals;
    const d = radial(a),
      length = reach * (0.9 + 0.2 * rnd(j + 40));
    const root = add(center, d, r * 0.54),
      cup = p.petalCup + 0.13 * (rnd(j + 70) - 0.5);
    const width = p.petalWidth * 0.5 * reach * Math.sqrt(stride);
    pass.part(head + "-petal-" + String(j), "Petal", head, "petal", "blossom", () => {
      blade(pass, {
        axis: (t) =>
          add(
            add(root, d, t * length * (1 - 0.44 * Math.abs(cup))),
            up,
            length * (t * cup + p.petalArch * t * (1 - t) * 1.55),
          ),
        width: (t) =>
          width *
          (0.27 + 0.73 * Math.sin(Math.PI * t) ** 0.65) *
          (1 - t) ** (0.06 + 0.82 * p.petalPoint),
        angle: a,
        base: mul(mix(base, edge, 0.13 * rnd(j + 110)), 0.89),
        tip: edge,
        twist: 0.2 * (rnd(j + 141) - 0.5),
        fold: 0.16,
        segments: ([6, 4, 2, 1] as const)[l],
        rib: l === 0,
      });
    });
  }
}
