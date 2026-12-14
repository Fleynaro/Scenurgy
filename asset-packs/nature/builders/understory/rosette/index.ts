import { add, mix, noise, radial, tau, up } from "../../tree/growth/arbor";
import type { Curve } from "../../tree/growth/arbor";
import { linear, onWood } from "../../tree/growth/mesh";
import { colour, finish, form, seed, structure, weather } from "../controls";
import type { Shape } from "../controls";
import { blade, bud, mul, shoot, turn } from "../forms";
import { flower, flowerAxes } from "../blossom";
import type { Pass } from "../mesh";
import { family } from "../stock";

const axes = {
  seed,
  spread: form("Longest frond reach", 0.23, 0.04, 1.6, 0.01, "m"),
  height: form("Leaf crown height", 0.16, 0.04, 1.8, 0.01, "m"),
  depth: form("Depth / width", 0.93, 0.22, 1.8),
  leaves: form("Primary leaves", 20, 5, 40, 1),
  inner: form("Centre leaf reach / outer", 0.36, 0.04, 1),
  divergence: form("Successive turn", 137, 5, 180, 1, "°"),
  sway: form("Leeward sweep", 0.01, -0.88, 0.88),
  irregularity: form("Frond length variation", 0.33),
  arch: structure("Mid-frond rise", 0.42),
  fall: structure("Outer leaf droop", 0.69),
  width: structure("Leaf width / reach", 0.21, 0.015, 0.9, 0.005),
  bend: structure("Blade curl", 0.53, -0.8, 0.8),
  taper: structure("Tip exponent", 0.63, 0.06, 2),
  shoulder: structure("Blade base fill", 0.34, 0.04, 1),
  lobes: structure("Edge lobes", 5, 0, 12, 1),
  notch: structure("Lobe depth", 0.16),
  twist: structure("Spiral twist", 0.21, -1, 1),
  pairs: structure("Pairs of leaflets", 0, 0, 16, 1),
  leafletLength: structure("Leaflet / parent reach", 0.24, 0.05, 0.58),
  leafletWidth: structure("Leaflet width / length", 0.28, 0.08, 0.78),
  sweep: structure("Leaflet retreat from axis", 0.61, 0.12, 1),
  stems: structure("Flowering stems", 6, 0, 18, 1),
  rise: structure("Flower stem height", 0.34, 0.03, 2.1, 0.01, "m"),
  reach: structure("Stem spread / leaf reach", 0.57, 0, 1.7),
  stalk: structure("Stem radius", 2.3, 0.8, 16, 0.1, "mm"),
  ...flowerAxes,
  wilt: weather("Wilted frond fraction", 0.06),
  broken: weather("Broken flower stalks", 0),
  mature: colour("Mature blade", 0x3e6b22),
  fresh: colour("Young blade", 0x96b938),
  litter: colour("Wilted blade", 0x966239),
  ...finish,
};
export type Rosette = Shape<typeof axes>;

/** @param p - Growth vector. @param pass - Output. A rosette is a spiral of
 * unequal leaves. Filling both sides of their retained midribs with leaflets
 * changes a broad plantain into a compound fern without a species code. */
function walk(p: Rosette, pass: Pass) {
  const l = pass.level,
    swatch = linear(p.mature),
    fresh = linear(p.fresh),
    dry = linear(p.litter);
  const a0 = tau * noise(p.seed, 0, 43),
    r = Math.min(p.spread, p.height) * 0.11;
  pass.part("crown", "Crown", undefined, "root", "rootBark", () => {
    bud(pass, [0, 0, 0], r, r * 0.84, swatch, ([8, 6, 5, 4] as const)[l], l === 0 ? 2 : 1);
  });
  for (let i = 0; i < p.leaves; i += ([1, 1, 2, 4] as const)[l]) {
    const rnd = (k: number) => noise(p.seed, i, 100 + k);
    const angle = a0 + (i * p.divergence * Math.PI) / 180 + 0.15 * (rnd(1) - 0.5);
    const edge = (i + 0.5) / p.leaves,
      d = radial(angle),
      wilt = rnd(2) < p.wilt;
    const height = p.height * (1 - 0.43 * p.irregularity * rnd(4)) * (wilt ? 0.42 : 1);
    const span = p.spread * (1 - p.irregularity * rnd(6) * 0.55) * (p.inner + (1 - p.inner) * edge);
    const pigment = mul(
      wilt ? dry : mix(swatch, fresh, 0.77 * (1 - edge)),
      1 + p.variance * (rnd(7) - 0.5),
    );
    const axis: Curve = (t) =>
      add(
        add([p.sway * height * t * t, 0, 0], [d[0], 0, d[2] * p.depth], span * t),
        up,
        height * (t * (1 - p.fall * edge) + 4 * p.arch * t * (1 - t)),
      );
    // Reserve extra stations for edge scallops at close range. At distance
    // the shape is low-pass filtered rather than sampling a false lobe count.
    const spans = ([Math.max(9, p.notch ? 3 * p.lobes : 0), 6, 4, 2] as const)[l];
    const id = "frond-" + String(i);
    pass.part(
      id,
      p.pairs ? "Frond" : "Blade",
      "crown",
      "foliage",
      wilt ? "litter" : "leaves",
      () => {
        blade(pass, {
          axis,
          angle,
          fold: p.bend,
          twist: p.twist * (rnd(8) - 0.5) * 2.5,
          width: (t) =>
            p.spread *
            p.width *
            0.5 *
            (p.shoulder + (1 - p.shoulder) * Math.sin(Math.PI * t) ** 0.65) *
            (1 - t) ** p.taper *
            (l || !p.lobes ? 1 : 1 - p.notch * 0.84 * Math.sin(Math.PI * p.lobes * t) ** 2),
          base: mul(swatch, 0.56),
          tip: pigment,
          segments: spans,
          rib: l < 2,
        });
      },
    );
    if (!p.pairs) continue;
    // Match the resampled blade exactly: a leaflet rooted on the old
    // chord would otherwise hover just below a highly arched frond.
    const stations = pass.samples(spans, 2);
    const spine = onWood(
      axis,
      Array.from({ length: stations + 1 }, (_, k) => k / stations),
    );
    for (let j = 0; j < p.pairs; j += ([1, 1, 2, 4] as const)[l]) {
      const fraction = (j + 0.5) / p.pairs,
        t = 0.13 + 0.81 * fraction;
      const reach =
        p.spread *
        p.leafletLength *
        (0.26 + 0.74 * Math.sin(Math.PI * fraction) ** 0.68) *
        (1 - 0.38 * fraction);
      const origin = spine(t);
      for (const sign of [-1, 1]) {
        const a = angle + sign * p.sweep * Math.PI * 0.5;
        pass.part(
          id + "-" + String(j) + (sign > 0 ? "-a" : "-b"),
          "Leaflet",
          id,
          "foliage",
          wilt ? "litter" : "pinnae",
          () => {
            blade(pass, {
              axis: (u) =>
                add(add(origin, radial(a), u * reach), up, reach * 0.25 * Math.sin(Math.PI * u)),
              angle: a,
              fold: p.bend * 0.4,
              twist: 0.1 * sign,
              width: (u) =>
                p.leafletWidth * reach * (0.2 + 0.34 * Math.sin(u * Math.PI)) * (1 - u) ** 0.25,
              base: mul(pigment, 0.72),
              tip: pigment,
              segments: ([4, 3, 2, 1] as const)[l],
              rib: false,
            });
          },
        );
      }
    }
  }
  for (let i = 0; i < p.stems; i += ([1, 1, 2, 4] as const)[l]) {
    const rnd = (k: number) => noise(p.seed, 100 + i, k),
      a = a0 + turn * i;
    const snapped = rnd(1) < p.broken;
    const run = p.reach * p.spread * Math.sqrt((i + 0.25) / p.stems) * (snapped ? 0.36 : 1);
    const rise = p.rise * (1 - rnd(2) * p.irregularity * 0.48) * (snapped ? 0.34 : 1);
    const axis: Curve = (t) =>
      add([p.sway * rise * t * t, rise * t, 0], radial(a), run * (0.48 * t + 0.52 * t * t));
    const stem = "stem-" + String(i);
    pass.part(stem, "Culm", "crown", "stalk", snapped ? "dryStem" : "greenStem", () => {
      shoot(
        pass,
        axis,
        p.stalk * 0.001,
        0.65,
        snapped ? dry : swatch,
        ([6, 4, 2, 1] as const)[l],
        ([6, 4, 3, 3] as const)[l],
      );
    });
    if (!snapped) flower(p, pass, stem, axis(1), i);
  }
}

export const rosette = family<typeof axes>({
  id: "rosette",
  name: "Wildflowers & fronds",
  description: "Compose root rosettes, compound fronds, flower stalks and individual petals.",
  sheet: new URL("./presets.jpg", import.meta.url).href,
  controls: axes,
  tags: ["Fern", "Flower", "Understory", "Groundcover", "Rosette"],
  walk,
  extent: (p) => 3 * p.spread + 2 * p.height + p.rise + 0.36,
  presets: [
    ["Field daisies", "Pale open rays, warm centres and toothed leaves.", {}],
    [
      "Lady fern",
      "Paired leaflets and overhanging outer fronds.",
      {
        seed: 550,
        stems: 0,
        leaves: 13,
        pairs: 14,
        width: 0.025,
        spread: 0.57,
        height: 0.42,
        arch: 0.65,
        fall: 0.91,
        leafletLength: 0.25,
        leafletWidth: 0.29,
        inner: 0.48,
        sweep: 0.77,
        mature: 0x306824,
        fresh: 0x8abb38,
        wilt: 0,
      },
    ],
    [
      "Poppy clump",
      "Four wide scarlet petals curving around a dark centre.",
      {
        seed: 738,
        stems: 5,
        rise: 0.52,
        reach: 1.1,
        petals: 4,
        petalCup: 0.43,
        petalWidth: 1.2,
        petalLength: 44,
        petal: 0x490f23,
        margin: 0xe92918,
        pollen: 0x332026,
        disc: 0.24,
        notch: 0.74,
      },
    ],
    [
      "Spiral succulent",
      "Fleshy, thick-ridged pointed rosette.",
      {
        seed: 99,
        stems: 0,
        leaves: 34,
        spread: 0.29,
        width: 0.39,
        shoulder: 0.72,
        taper: 0.72,
        arch: 0.08,
        bend: -0.64,
        fall: 0.89,
        notch: 0,
        height: 0.28,
        inner: 0.08,
        twist: 0.06,
        fresh: 0xb1c79c,
        mature: 0x497a72,
        wilt: 0,
      },
    ],
    [
      "Bell cups",
      "Purple narrow cups on a tall, airy tuft.",
      {
        seed: 405,
        leaves: 10,
        stems: 4,
        petals: 6,
        petalLength: 58,
        petalWidth: 0.86,
        petalCup: 0.91,
        petalArch: 0,
        margin: 0xa487ed,
        petal: 0x4b2371,
        rise: 0.49,
        width: 0.15,
        taper: 0.32,
      },
    ],
    [
      "Broad hosta",
      "Large folded leaves with no flowering stalks.",
      {
        seed: 60,
        leaves: 16,
        stems: 0,
        width: 0.86,
        taper: 0.47,
        notch: 0.04,
        spread: 0.35,
        height: 0.23,
        bend: 0.31,
        shoulder: 0.09,
        inner: 0.41,
        twist: 0.72,
        mature: 0x375d43,
        fresh: 0xabc956,
      },
    ],
    [
      "Dry meadow",
      "Wilted fronds, broken stems and spent daisies.",
      {
        seed: 271,
        leaves: 12,
        wilt: 0.88,
        broken: 0.62,
        petalCup: -0.74,
        margin: 0xaa8648,
        petal: 0x805233,
        pollen: 0x66452a,
        litter: 0xaa743b,
      },
    ],
    [
      "Golden rudbeckia",
      "Dark cone and elongated reflexed rays.",
      {
        seed: 404,
        stems: 8,
        rise: 0.49,
        spread: 0.35,
        reach: 0.86,
        petals: 14,
        petalLength: 36,
        petalCup: -0.58,
        petalArch: 0.32,
        disc: 0.48,
        margin: 0xffce21,
        petal: 0xf29b1f,
        pollen: 0x482a1e,
        petalWidth: 0.45,
      },
    ],
  ],
});
