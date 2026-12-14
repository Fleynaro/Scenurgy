import type { Vec3 } from "@scenurgy/contracts";
import { add, mix, noise, radial, tau, up } from "../../tree/growth/arbor";
import type { Curve } from "../../tree/growth/arbor";
import { linear } from "../../tree/growth/mesh";
import { colour, detail, finish, form, seed, structure, weather } from "../controls";
import type { Shape } from "../controls";
import { flower, flowerAxes } from "../blossom";
import { blade, bud, mul, shoot, turn } from "../forms";
import type { Pass } from "../mesh";
import { family } from "../stock";

const axes = {
  seed,
  height: form("Cane height", 1.08, 0.15, 4, 0.01, "m"),
  radius: form("Crown reach", 0.78, 0.08, 3, 0.01, "m"),
  depth: form("Depth / width", 0.85, 0.12, 1.9),
  spread: form("Basal spread / reach", 0.1, 0, 0.4),
  dome: form("Outer cane suppression", 0.39),
  lean: form("Wind lean toward +X", 0.07, -0.9, 0.9),
  arch: form("Cane arch", 0.35),
  crooked: form("Lateral sinuosity", 0.26),
  variation: form("Cane length variation", 0.34),
  canes: structure("Primary canes", 13, 3, 16, 1),
  woodRadius: structure("Basal cane radius", 13, 2, 55, 1, "mm"),
  taper: structure("Tip / basal radius", 0.21, 0.05, 0.72),
  forks: structure("Lateral sites per cane", 5, 0, 5, 1),
  occupied: structure("Lateral occupancy", 0.95),
  start: structure("First fork / cane", 0.22, 0.04, 0.82),
  forkLength: structure("Lateral / crown reach", 0.51, 0.06, 1),
  forkLift: structure("Lateral ascent", 0.47, -0.38, 1),
  leaves: structure("Leaf sites per twig", 11, 3, 12, 1),
  density: structure("Leaf occupancy", 0.96),
  clear: structure("Leaf-free basal fraction", 0.16, 0, 0.88),
  bladeLength: structure("Leaf length", 133, 14, 320, 1, "mm"),
  width: structure("Leaf width / length", 0.63, 0.06, 1),
  point: structure("Tip exponent", 0.38, 0.04, 1),
  fold: structure("Cross fold", 0.26, -0.61, 0.61),
  curl: structure("Blade arch", 0.17, -0.52, 0.52),
  lift: structure("Leaf lift", 0.39, -0.8, 0.95),
  twist: structure("Spiral twist", 0.39),
  divergence: structure("Successive leaf angle", 137, 10, 180, 1, "°"),
  flowers: detail("Blooming tips", 0.27),
  berries: detail("Fruit on non-flowering tips", 0.12),
  berrySize: detail("Berry radius", 16, 3, 42, 1, "mm"),
  cluster: detail("Fruits per tip", 4, 1, 6, 1),
  ...flowerAxes,
  broken: weather("Snapped cane fraction", 0.03),
  disease: weather("Leaf dieback", 0.02),
  fall: weather("Autumn pigment", 0),
  age: weather("Age and bark darkening", 0.34),
  bark: colour("Outer bark", 0x62503c),
  leaf: colour("Older leaves", 0x2a541f),
  fresh: colour("New growth", 0x94b944),
  senescent: colour("Autumn and dieback", 0xca6232),
  fruit: colour("Fruit", 0x9f1830),
  ...finish,
};
export type Shrub = Shape<typeof axes>;

/** @param p - Organic controls. @param pass - Requested LOD.
 * @param stem - Stable parent. @param line - Actual retained centreline.
 * @param branch - Unique lane for a primary or secondary stem. @param bearing -
 * Local azimuth. Compactly drooping leaves, flowers and fruit are separately
 * addressable. Losing a leaf must not re-seed the next berry cluster. */
function dress(p: Shrub, pass: Pass, stem: string, line: Curve, branch: number, bearing: number) {
  const l = pass.level,
    mature = linear(p.leaf),
    fresh = linear(p.fresh),
    fade = linear(p.senescent);
  const stride = ([1, 1, 2, 4] as const)[l];
  for (let j = 0; j < p.leaves; j += stride) {
    const rnd = (k: number) => noise(p.seed, 2000 + branch * 16 + j, k);
    if (rnd(0) >= p.density || rnd(1) < p.disease * 0.73) continue;
    const part = stem + "-leaf-" + String(j),
      fraction = (j + 0.5) / p.leaves;
    const origin = line(p.clear + (1 - p.clear) * fraction);
    const angle = bearing + (p.divergence * j * Math.PI) / 180 + 0.58 * (rnd(2) - 0.5);
    const len = p.bladeLength * 0.001 * (0.58 + 0.54 * rnd(3)) * ([1, 1, 1.19, 1.64] as const)[l];
    const dir = radial(angle),
      rise = p.lift + 0.54 * (rnd(4) - 0.5);
    const axis: Curve = (t) =>
      add(
        add(origin, dir, len * t * (1 - 0.31 * Math.abs(rise))),
        up,
        len * t * (rise + p.curl * 4 * (1 - t)),
      );
    const dead = rnd(5) < p.disease;
    const pigment = mul(
      mix(mix(mature, fresh, fraction * (0.38 + 0.58 * rnd(6))), fade, dead ? 1 : p.fall),
      (0.72 + 0.28 * fraction) * (1 + p.variance * (rnd(7) - 0.5)),
    );
    pass.part(part, "Leaf", stem, "foliage", dead ? "dieback" : "leaves", () => {
      blade(pass, {
        axis,
        angle,
        fold: p.fold,
        twist: p.twist * (rnd(8) - 0.5) * 2,
        width: (t) =>
          len * p.width * 0.5 * (0.12 + 0.88 * Math.sin(Math.PI * t) ** 0.62) * (1 - t) ** p.point,
        base: mul(pigment, 0.61),
        tip: mul(pigment, 1.21),
        rib: l === 0,
        segments: ([4, 3, 2, 2] as const)[l],
      });
    });
  }
  const tip = line(1);
  if (noise(p.seed, branch, 812) < p.flowers) {
    flower(p, pass, stem, tip, branch);
  } else if (noise(p.seed, branch, 813) < p.berries) {
    const r = p.berrySize * 0.001,
      red = linear(p.fruit);
    // A fruit cluster hugs its supporting bud. The centre offset is below
    // the fruit radius; distant tier thinning cannot leave a detached berry.
    for (let j = 0; j < p.cluster; j += ([1, 1, 2, 4] as const)[l]) {
      const dir = radial(bearing + (j * tau) / p.cluster);
      const centre = add(add(tip, dir, r * 0.78), up, (j % 2 ? 0.14 : -0.38) * r);
      pass.part(stem + "-fruit-" + String(j), "Berry", stem, "fruit", "berrySkin", () => {
        bud(
          pass,
          centre,
          r,
          1.09 * r,
          mul(red, 0.77 + 0.43 * noise(p.seed, branch, j + 822)),
          ([7, 5, 4, 3] as const)[l],
          ([4, 2, 1, 1] as const)[l],
        );
      });
    }
  }
}

/** @param p - Growth. @param pass - Tier. Primaries depart a shared woody
 * crown. Rim distance is a separate low-discrepancy sequence, so coarsening
 * the golden-angle fan does not remove every long outer branch. */
function walk(p: Shrub, pass: Pass) {
  const l = pass.level,
    bark = mul(linear(p.bark), 1 - 0.41 * p.age),
    base = p.woodRadius * 0.001;
  const rootRadius = p.spread * p.radius * 1.35 + 2 * base;
  const origin: Vec3 = [0, 0, 0];
  pass.part("stock", "Crown", undefined, "wood", "rootBark", () => {
    bud(
      pass,
      origin,
      rootRadius,
      Math.min(p.height * 0.051, rootRadius * 0.29),
      bark,
      ([10, 7, 5, 4] as const)[l],
      l ? 1 : 3,
    );
  });
  const count = l < 2 ? p.canes : Math.max(3, Math.ceil(p.canes * (l === 2 ? 0.68 : 0.35)));
  for (let i = 0; i < count; i++) {
    const rnd = (k: number) => noise(p.seed, i, k + 10),
      key = "cane-" + String(i);
    const a = turn * i + tau * noise(p.seed, 0, 9) + (rnd(0) - 0.5) * 0.32;
    const d = radial(a),
      side = radial(a + Math.PI / 2);
    const edge = Math.sqrt((0.31 + (i + 1) * Math.sqrt(2)) % 1);
    const snapped = rnd(1) < p.broken;
    const size = (1 - p.variation * rnd(2) * 0.64) * (snapped ? 0.32 + 0.25 * rnd(3) : 1);
    const length = p.radius * edge * size,
      height = p.height * size * (1 - p.dome * edge * edge * 0.8);
    const foot = add(origin, d, p.spread * p.radius * edge);
    const axis: Curve = (t) => {
      const centre = add(
        add(foot, [d[0], 0, d[2] * p.depth], length * (0.57 * t + 0.43 * t * t)),
        up,
        height * t * (1 + p.arch * 2 * (1 - t)),
      );
      return add(
        add(centre, side, p.crooked * length * 0.13 * Math.sin(t * 6.2)),
        [1, 0, 0],
        p.lean * height * t * t,
      );
    };
    let line = axis;
    pass.part(key, "Stem", "stock", "wood", snapped ? "snag" : "bark", () => {
      line = shoot(
        pass,
        axis,
        base * (0.8 + 0.33 * rnd(4)),
        snapped ? 0.66 : p.taper,
        bark,
        ([6, 4, 2, 1] as const)[l],
        ([6, 4, 3, 3] as const)[l],
      );
    });
    if (snapped) continue;
    // The branch lane reserves space for the five possible laterals even
    // when none are currently admitted. Adding one cannot move an older leaf.
    dress(p, pass, key, line, i * 8, a);
    const forks = l === 3 ? 0 : p.forks;
    for (let j = 0; j < forks; j += l === 2 ? 2 : 1) {
      if (rnd(60 + j) >= p.occupied) continue;
      const t = p.start + ((1 - p.start) * (j + 0.35)) / p.forks;
      const root = line(t),
        heading = a + turn * (j + 1),
        dir = radial(heading);
      const reach = p.forkLength * p.radius * (0.64 + 0.42 * rnd(70 + j)) * (1 - 0.37 * t);
      const twig = key + "-twig-" + String(j);
      const secondary: Curve = (u) =>
        add(
          add(root, dir, u * reach),
          up,
          u * p.height * (0.51 * p.forkLift + p.arch * 0.46 * (1 - u)) * (1 - 0.42 * t),
        );
      let child = secondary;
      pass.part(twig, "Branch", key, "wood", "bark", () => {
        child = shoot(
          pass,
          secondary,
          base * (0.36 - 0.11 * t),
          p.taper,
          bark,
          ([3, 2, 1, 1] as const)[l],
          l === 0 ? 4 : 3,
        );
      });
      dress(p, pass, twig, child, i * 8 + j + 1, heading);
    }
  }
}

export const shrub = family<typeof axes>({
  id: "shrub",
  name: "Shrub & thicket",
  description:
    "Grow branched bushes with bare canes, individual curled leaves, berry clusters and flowers.",
  sheet: new URL("./presets.jpg", import.meta.url).href,
  controls: axes,
  tags: ["Bush", "Shrub", "Hedge", "Grove", "Berry", "Bloom"],
  walk,
  extent: (p) => 4 * p.radius + 2.8 * p.height + 0.85,
  presets: [
    [
      "Dog rose",
      "Pink terminal blooms over arching wood.",
      {
        dome: 0.83,
        height: 0.84,
        start: 0.08,
        clear: 0.06,
        forkLift: 0.23,
        bladeLength: 167,
        petals: 5,
        petalLength: 47,
        petalWidth: 1.1,
        margin: 0xff92b1,
        petal: 0xffefbe,
        petalCup: 0.31,
        flowers: 0.43,
        berries: 0.05,
      },
    ],
    [
      "Autumn hedge",
      "Narrow rust-coloured crown with scattered fruit.",
      {
        seed: 87,
        start: 0.09,
        clear: 0.04,
        canes: 16,
        depth: 0.35,
        fall: 0.84,
        berries: 0.63,
        flowers: 0,
        senescent: 0xd25b19,
        age: 0.57,
        bladeLength: 165,
      },
    ],
    [
      "Winter canes",
      "Bare, wind-broken and darkened old wood.",
      {
        seed: 882,
        density: 0,
        flowers: 0,
        berries: 0,
        age: 0.85,
        broken: 0.35,
        woodRadius: 21,
        crooked: 0.83,
      },
    ],
    [
      "Bilberry hummock",
      "Low, many-stemmed and blue-fruited.",
      {
        seed: 1449,
        dome: 0.73,
        start: 0.12,
        forkLift: 0.26,
        height: 0.41,
        radius: 0.46,
        bladeLength: 83,
        woodRadius: 6,
        flowers: 0,
        berries: 0.9,
        fruit: 0x322f64,
        berrySize: 13,
        cluster: 3,
        leaf: 0x3b772e,
        fresh: 0xb6c758,
        lift: 0.22,
      },
    ],
    [
      "Leeward scrub",
      "Small tough leaves and wind-compacted canes.",
      {
        seed: 2599,
        height: 0.51,
        lean: 0.77,
        depth: 0.56,
        arch: 0.62,
        flowers: 0.08,
        berries: 0,
        broken: 0.13,
        disease: 0.28,
        fall: 0.26,
        bladeLength: 116,
        width: 0.27,
        leaf: 0x675f34,
        fresh: 0x98965d,
      },
    ],
    [
      "Flowering broom",
      "Sun-yellow sprays and narrow erect foliage.",
      {
        seed: 124,
        height: 1.44,
        radius: 0.53,
        bladeLength: 126,
        flowers: 0.7,
        petalLength: 38,
        margin: 0xffd729,
        petal: 0xf97126,
        petals: 7,
        petalCup: 0.42,
        petalWidth: 0.91,
        width: 0.14,
        lift: 0.76,
      },
    ],
    [
      "Evergreen screen",
      "Dense, dark, blunt leaves without flowers.",
      {
        seed: 843,
        height: 1.62,
        radius: 0.94,
        dome: 0.22,
        depth: 0.47,
        canes: 16,
        leaves: 12,
        bladeLength: 275,
        point: 0.28,
        flowers: 0,
        berries: 0,
        leaf: 0x133c27,
        fresh: 0x559d39,
        density: 1,
      },
    ],
    [
      "Red winter fruit",
      "Exposed crimson berry clusters on bare twigs.",
      {
        seed: 6111,
        density: 0,
        flowers: 0,
        berries: 0.92,
        berrySize: 24,
        cluster: 5,
        height: 0.94,
        canes: 11,
        fruit: 0xc92220,
        bark: 0x794020,
      },
    ],
  ],
});
