import { add, mix, noise, radial, tau, up } from "../../tree/growth/arbor";
import { linear } from "../../tree/growth/mesh";
import type { Curve } from "../../tree/growth/arbor";
import { colour, detail, finish, form, seed, structure, weather } from "../controls";
import type { Shape } from "../controls";
import { blade, bud, mul, shoot, turn } from "../forms";
import type { Pass } from "../mesh";
import { family } from "../stock";

/** A tuft is one rooted clump, not a rectangular tile of repeated cards.
 * Root width, mature blade lean and the treatment of its seeds are independent. */
const axes = {
  seed,
  height: form("Mature blade height", 0.48, 0.06, 2.8, 0.01, "m"),
  radius: form("Basal spread", 0.13, 0.02, 0.8, 0.01, "m"),
  depth: form("Depth / width", 0.85, 0.15, 1.8, 0.01),
  blades: form("Blade count", 116, 12, 280, 1),
  irregularity: form("Length variation", 0.37),
  fan: form("Outward spread / height", 0.58, 0, 1.8),
  arch: form("Tip droop", 0.44),
  drift: form("Wind bend toward +X", 0.12, -1, 1),
  width: structure("Blade width", 11, 2, 85, 1, "mm"),
  taper: structure("Taper exponent", 0.59, 0.04, 2),
  twist: structure("Twist", 0.65),
  fold: structure("Midrib fold", 0.26, -0.75, 0.75),
  waves: structure("Edge undulation", 0.12),
  culms: detail("Flowering stems", 7, 0, 18, 1),
  stemHeight: detail("Culm / mature blade", 1.42, 0.7, 2.2),
  stemRadius: detail("Stem radius", 2, 1, 14, 0.5, "mm"),
  spikeLength: detail("Seed head / culm", 0.16, 0.04, 0.5),
  spikeWidth: detail("Head radius", 6, 1, 38, 1, "mm"),
  grains: detail("Individual spikelets", 12, 0, 21, 1),
  grainSplay: detail("Spikelet splay", 0.45),
  dry: weather("Dry blade fraction", 0.15),
  scorch: weather("Heat-stressed tips", 0.06),
  broken: weather("Shortened shoots", 0.04),
  root: colour("Basal sheath", 0x34431c),
  green: colour("Blade body", 0x739331),
  young: colour("New tips", 0xb4c65e),
  straw: colour("Dry blades", 0xb38c54),
  grain: colour("Seed husks", 0xe1c798),
  ...finish,
};
export type Grass = Shape<typeof axes>;

/** @param p - Growth vector. @param pass - Exact tier.
 * A golden-angle sequence fills the crown using sqrt(area fraction). Each
 * tier thins the *same* ordinal stream, instead of re-seeding plant sites. */
function walk(p: Grass, pass: Pass) {
  const l = pass.level,
    wood = linear(p.root),
    dry = linear(p.straw),
    green = linear(p.green),
    fresh = linear(p.young),
    grain = linear(p.grain);
  const a0 = tau * noise(p.seed, 0, 0);
  const baseRadius = Math.min(p.height * 0.077, p.radius * 0.38);
  pass.part("crown", "Crown", undefined, "root", "rootBark", () => {
    bud(
      pass,
      [0, -baseRadius * 0.38, 0],
      baseRadius,
      baseRadius,
      wood,
      ([8, 6, 5, 4] as const)[l],
      l === 0 ? 2 : 1,
    );
  });
  // Repeating every 2/4/8 survivors can create a resonant angular stripe;
  // the addressed azimuth jitter also breaks up those far-view rows.
  const keep = ([1, 2, 4, 8] as const)[l];
  for (let i = 0; i < p.blades; i += keep) {
    const rnd = (k: number) => noise(p.seed, i, 10 + k);
    const bearing = a0 + turn * i + 0.42 * (rnd(0) - 0.5);
    const dir = radial(bearing),
      edge = Math.sqrt((i + 0.5) / p.blades);
    const foot = add([0, -0.012 * p.height, 0], [dir[0], 0, p.depth * dir[2]], p.radius * edge);
    const broken = rnd(7) < p.broken,
      dead = rnd(6) < p.dry;
    const length =
      p.height *
      (1 - p.irregularity * 0.73 * rnd(1)) *
      (1 - 0.24 * edge ** 2) *
      (broken ? 0.24 + 0.3 * rnd(2) : 1);
    const run = length * (0.035 + p.fan * (0.18 + 0.87 * edge) * (0.64 + 0.63 * rnd(3)));
    const droop = p.arch * (0.18 + 0.73 * edge) * (0.7 + 0.33 * rnd(4));
    // Quadratic horizontal throw and cubic fall preserve an upright sheath,
    // but leave older exterior blades arched almost back to the soil.
    const axis: Curve = (t) =>
      add(
        add(add(foot, up, length * (t - droop * t ** 3)), dir, run * (0.19 * t + 0.81 * t * t)),
        [1, 0, 0],
        length * p.drift * t * t * 0.7,
      );
    const w = p.width * 0.0005 * (0.7 + 0.55 * rnd(5)) * ([1, 1.23, 1.65, 2.15] as const)[l];
    const pigment = mul(
      dead ? dry : mix(green, fresh, rnd(8) * 0.55),
      1 + p.variance * (rnd(9) - 0.5),
    );
    pass.part("blade-" + String(i), "Blade", "crown", "foliage", dead ? "straw" : "blade", () => {
      blade(pass, {
        axis,
        angle: bearing,
        fold: p.fold,
        twist: (rnd(11) - 0.5) * p.twist * 2.7,
        width: (t) =>
          w * (1 - t) ** (broken ? 0.05 : p.taper) * (1 + 0.24 * p.waves * Math.sin(t * 12 + i)),
        base: mix(wood, pigment, 0.12),
        tip: mix(pigment, dead ? fresh : dry, dead ? 0.12 : p.scorch),
        segments: ([6, 4, 3, 2] as const)[l],
        rib: l === 0,
      });
    });
  }
  // Heads and grains remain children of their own culm, so a missing stem
  // cannot leave its seeds hovering or steal the next stem's optical ID.
  for (let i = 0; i < p.culms; i += ([1, 1, 2, 4] as const)[l]) {
    const rnd = (k: number) => noise(p.seed, 500 + i, k);
    const d = radial(a0 + i * turn + 0.17),
      length = p.height * p.stemHeight * (1 - p.irregularity * rnd(1) * 0.57);
    const stalk = "culm-" + String(i);
    const axis: Curve = (t) =>
      add(
        add([length * p.drift * 0.5 * t * t, t * length, 0], d, p.radius * rnd(2) * 0.72),
        d,
        length * (0.01 + 0.2 * p.fan) * rnd(3) * t * t,
      );
    const top = axis(1),
      isDry = rnd(5) < p.dry,
      tint = isDry ? dry : green;
    pass.part(stalk, "Culm", "crown", "stalk", isDry ? "dryStem" : "greenStem", () => {
      shoot(
        pass,
        axis,
        p.stemRadius * 0.001,
        0.58,
        tint,
        ([5, 3, 2, 1] as const)[l],
        ([5, 4, 3, 3] as const)[l],
      );
    });
    const spike = stalk + "-spike",
      h = length * p.spikeLength * 0.5,
      w = p.spikeWidth * 0.001;
    const head = add(top, up, 0.83 * h);
    pass.part(spike, "Spike", stalk, "seed", "husk", () => {
      bud(
        pass,
        head,
        w,
        h,
        mix(grain, tint, 0.34),
        ([7, 5, 4, 3] as const)[l],
        ([4, 3, 2, 1] as const)[l],
      );
    });
    if (l >= 2) continue;
    for (let j = 0; j < p.grains; j += l + 1) {
      const f = (j + 0.5) / p.grains,
        a = a0 + turn * j;
      const origin = add(head, up, (f - 0.5) * h * 1.65);
      const reach = w * (1.2 + 4 * p.grainSplay) * (1 - 0.52 * f);
      pass.part(spike + "-" + String(j), "Spikelet", spike, "seed", "spikelet", () => {
        blade(pass, {
          axis: (t) =>
            add(add(origin, radial(a), reach * t), up, h * t * (0.23 + 0.38 * p.grainSplay)),
          width: (t) => w * (0.23 + 0.55 * Math.sin(t * Math.PI)),
          angle: a,
          fold: 0.23,
          twist: 0.15,
          base: mul(grain, 0.62),
          tip: grain,
          rib: false,
          segments: l ? 2 : 3,
        });
      });
    }
  }
}

export const grass = family<typeof axes>({
  id: "grass",
  name: "Grass & reeds",
  description: "Grow folded blades, flowering grasses, sedges and wetland rushes.",
  sheet: new URL("./presets.jpg", import.meta.url).href,
  controls: axes,
  tags: ["Meadow", "Reeds", "Grass", "Tuft", "Wild", "Sedge"],
  walk,
  // Longest culm is 2.2 heights, plus half its length in grain. Include
  // azimuthal spread, row depth, wind, grain radius and broadened far tips.
  extent: (p) => 4.4 * p.height + 2 * p.radius + 0.4,
  presets: [
    ["Meadow fescue", "Bent, folded blades with loose seed heads.", {}],
    [
      "Mown verge",
      "Short upright blades and no spikes.",
      {
        seed: 17,
        height: 0.1,
        blades: 192,
        width: 5,
        fan: 0.32,
        arch: 0.13,
        radius: 0.18,
        culms: 0,
        dry: 0.02,
        green: 0x4c8e26,
      },
    ],
    [
      "Wetland rush",
      "Tall stiff blades and thick brown cylindrical heads.",
      {
        seed: 522,
        height: 1.28,
        blades: 36,
        culms: 5,
        stemHeight: 1.26,
        stemRadius: 6,
        spikeWidth: 19,
        spikeLength: 0.18,
        grains: 0,
        grain: 0x673118,
        green: 0x477039,
        width: 26,
        arch: 0.14,
        fan: 0.26,
        drift: 0.02,
        dry: 0.08,
      },
    ],
    [
      "Dune grass",
      "Pale, narrow tips strongly swept by wind.",
      {
        seed: 87,
        height: 0.62,
        blades: 146,
        radius: 0.23,
        drift: -0.87,
        fan: 0.47,
        arch: 0.54,
        dry: 0.74,
        width: 8,
        culms: 2,
        straw: 0xe2c28b,
      },
    ],
    [
      "Ripe grain",
      "Copper seed rows above amber blades.",
      {
        seed: 865,
        height: 0.73,
        blades: 62,
        radius: 0.21,
        culms: 14,
        grains: 20,
        grainSplay: 0.27,
        spikeWidth: 10,
        grain: 0xe9be62,
        stemHeight: 1.32,
        fan: 0.25,
        dry: 0.91,
        straw: 0xc89240,
      },
    ],
    [
      "Blue tussock",
      "Fine, almost spherical glaucous growth.",
      {
        seed: 65,
        blades: 216,
        height: 0.36,
        fan: 1.2,
        arch: 0.68,
        drift: 0,
        width: 5,
        green: 0x5d909d,
        young: 0x87bfd1,
        culms: 0,
        dry: 0.03,
      },
    ],
    [
      "Trampled bank",
      "Irregular stubble and drought damage.",
      {
        seed: 115,
        broken: 0.71,
        arch: 0.88,
        scorch: 0.94,
        dry: 0.47,
        culms: 0,
        drift: 0.52,
        radius: 0.28,
      },
    ],
    [
      "Plume grass",
      "Pale panicles on a broad fountain of leaves.",
      {
        seed: 651,
        height: 0.85,
        stemHeight: 1.6,
        grains: 21,
        spikeLength: 0.32,
        grainSplay: 0.96,
        spikeWidth: 16,
        width: 16,
        arch: 0.78,
        fan: 0.86,
        grain: 0xffedcd,
      },
    ],
  ],
});
