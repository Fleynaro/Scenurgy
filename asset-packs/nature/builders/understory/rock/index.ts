import type { Vec3 } from "@scenurgy/contracts";
import { add, cross, mix, noise, radial, sat, tau, unit, up } from "../../tree/growth/arbor";
import { linear } from "../../tree/growth/mesh";
import { axes, colour, detail, finish, form, pigment, structure, weather } from "../controls";
import type { Shape } from "../controls";
import { mul, shell, turn } from "../forms";
import type { Pass } from "../mesh";
import { family } from "../stock";

/** @param p - Rock stock. @returns Dimensionless height of the local
 * radial witness above the common soil plane. Even the most embedded
 * fragment needs a positive interior witness for directed closure. */
const seat = (p: Rock) => 0.88 - 0.71 * p.burial;
const strata = axes("03 · Bedding and mineral bands");
const controls = {
  seed: form("Fracture seed", 1801, 1, 999999, 1),
  width: form("Main width", 1.56, 0.04, 12, 0.01, "m"),
  depth: form("Main depth", 1.31, 0.04, 12, 0.01, "m"),
  height: form("Main height", 1.14, 0.04, 12, 0.01, "m"),
  yaw: form("Local rotation", 15, -180, 180, 1, "°"),
  burial: form("Embedment", 0.42),
  shear: form("Shear along X", 0.14, -0.74, 0.74),
  pinch: form("Taper toward top", 0.17, -0.52, 0.52),
  block: structure("Face squareness", 0.56),
  flatten: structure("Top bevel cut", 0.18),
  planes: structure("Fracture planes", 9, 0, 18, 1),
  chip: structure("Depth of planar breaks", 0.45),
  asymmetry: structure("Large-scale asymmetry", 0.48),
  relief: structure("Eroded relief", 0.49),
  pits: structure("Pitting", 0.19),
  rubble: structure("Detached spalls", 8, 0, 18, 1),
  size: structure("Largest spall / diameter", 0.36, 0.04, 0.75),
  scatter: structure("Spall spread / main radius", 1.08, 0.6, 2.7),
  flake: structure("Spall flattening", 0.48),
  layers: strata("Bedding bands", 7, 1, 24, 1),
  tilt: strata("Stratum slope", 0.18, -1, 1),
  warp: strata("Seam waviness", 0.42),
  step: strata("Weathered ledge relief", 0.39),
  band: strata("Mineral band contrast", 0.47),
  vein: strata("Pale vein coverage", 0.29),
  grit: detail("Pore microrelief", 0.87),
  oxide: weather("Oxide stains", 0.21),
  damp: weather("Damp foot", 0.82),
  stain: weather("Upper-surface bloom", 0.48),
  weathering: weather("Surface abrasion", 0.72),
  base: colour("Parent mineral", 0x746c62),
  shade: colour("Fine sediment", 0x473f37),
  seam: colour("Vein mineral", 0xc8b395),
  patina: colour("Weather bloom", 0x727c3e),
  rust: colour("Oxidation", 0xaa5935),
  gritTint: pigment("Coarse grain contrast", 0.74),
  ...finish,
};
export type Rock = Shape<typeof controls>;

/** @param v - Unit direction. @param q - Unit plane normal. */
const dot = (v: Vec3, q: Vec3) => v[0] * q[0] + v[1] * q[1] + v[2] * q[2];

/** @param p - Pins. @param ordinal - Stable boulder/spall address.
 * @returns A star-convex radius sampler plus independent linear pigments.
 * Planes and noise depend on direction only: two different mesh densities
 * sample one field and share exactly the same cuts and stain coordinates. */
function mineral(p: Rock, ordinal: number) {
  const rand = (k: number) => noise(p.seed, ordinal, k);
  const phase = tau * rand(0),
    q = 2 + 8 * p.block;
  const fractures = Array.from({ length: p.planes }, (_, i) => {
    const a = turn * i + phase,
      y = 2 * rand(i + 1) - 1;
    const n = add(mul(radial(a), Math.sqrt(1 - y * y)), up, y);
    // Intersecting the radial ray with a plane at d > 0 keeps every
    // sample outside the core. chip=0 must disable even the corner cuts.
    return { n, d: 1.55 - p.chip * (0.67 + 0.34 * rand(i + 24)) };
  });
  const base = linear(p.base),
    shade = linear(p.shade),
    seam = linear(p.seam),
    rust = linear(p.rust),
    stain = linear(p.patina);
  const spin = (x: number) => Math.sin(x + phase);
  /** @param dir - Unit geological direction in the parent frame. @returns
   * Radial displacement and continuous features for slope-aware colour. */
  function sample(dir: Vec3) {
    const [x, y, z] = dir;
    // |x|^q + |y|^q + |z|^q = 1 at the undamaged surface. Raising q
    // softens a cube's corners continuously without a species switch.
    let radius = (Math.abs(x) ** q + Math.abs(y) ** q + Math.abs(z) ** q) ** (-1 / q);
    if (y > 0) radius = Math.min(radius, (1 - 0.52 * p.flatten) / y);
    if (p.chip > 0)
      for (const plane of fractures) {
        const cosine = dot(dir, plane.n);
        if (cosine > 0) radius = Math.min(radius, plane.d / cosine);
      }
    const broad =
      0.45 * spin(2 * x - 1.7 * z) + 0.4 * spin(4 * y + 1.6 * z) + 0.15 * spin(4.3 * z + 1.9 * x);
    // Incommensurate mineral bands prevent visible repetition at a longitude
    // seam. Coarse bending, weather strata, pitting and grit have separate
    // scales and use the same coordinates for all tiers, including the poles.
    const ripple =
      spin(8.2 * x + 5.3 * z + 4.5 * y + 1.4 * broad) * spin(5.2 * x - 7.1 * y + 9.2 * z);
    const grit =
      spin(26 * x - 34 * y + 7 * z + 5 * ripple) * spin(39 * z + 18 * y - 23 * x + 2 * broad);
    const layer = (y + p.tilt * x + p.warp * (0.1 * broad + 0.026 * ripple)) * p.layers * Math.PI;
    const wave = spin(layer + 0.58 * spin(layer * 0.53));
    const hollow = sat((-ripple - 0.48) * 2);
    const factor =
      1 +
      p.asymmetry * 0.19 * broad +
      p.relief * (0.083 * ripple + 0.014 * grit) -
      p.pits * 0.19 * hollow * hollow +
      p.step * 0.056 * wave;
    // Intersect the lower lobe with the common ground plane. A tiny spall
    // beside a large boulder must not float halfway up the rock in the
    // inspector. Blend toward the seat near the pole so severe fracture
    // cuts cannot remove every contact sample, even on the coarsest shell.
    const bottom = seat(p),
      u = sat((-y - 0.57) / 0.43);
    const eroded = radius * factor * (1 - u) + 1.08 * bottom * u;
    const r = y < 0 ? Math.min(eroded, bottom / -y) : eroded;
    return { r, broad, ripple, grit, wave, layer };
  }

  /** @param dir - Unit geological direction. @param upness - Outward normal's
   * vertical component. @returns A mineral surface, not a moss collider. */
  function colourAt(dir: Vec3, upness: number) {
    const { broad, ripple, grit, wave, layer } = sample(dir);
    const seamWeight = sat((spin(layer * 0.49 + 1.6 * ripple) - 0.83) * 6) * p.vein;
    const iron = p.oxide * sat(1.6 * (broad + 0.27 * ripple));
    const bloom = p.stain * sat((upness * 0.85 + 0.63 * ripple + 0.23 * grit - 0.29) * 2.6);
    const rock = mix(mix(base, shade, (0.51 + 0.46 * wave) * p.band), seam, seamWeight);
    const stained = mix(mix(rock, rust, iron), stain, bloom);
    const foot = 1 - 0.56 * p.damp * sat(-dir[1] * 1.85 + 0.21 * ripple);
    return mul(stained, foot * (1 + p.variance * 0.61 * broad + p.gritTint * 0.28 * grit));
  }
  return { sample, colourAt };
}

/** @param p - Rock field. @param pass - LOD walk. @param i - Stable
 * occurrence; zero is the primary. Every chip is its own real surface, not
 * a change of colour on one landscape collision triangle. */
function piece(p: Rock, pass: Pass, i: number) {
  const l = pass.level,
    rnd = (k: number) => noise(p.seed, 1000 + i, k);
  // Spend the fine samples on the parent outcrop: the embedded smaller
  // fragments still read as facets and use the cheaper botanical scale.
  // Halving the spacing at Ultra resolves mineral ledges at the silhouette.
  // Doubling latitude *intervals* rather than rings retains every Standard
  // sample and the same two poles, even when the field is strongly sheared.
  const scaleField =
    pass.quality === "eco"
      ? 0.625
      : pass.quality === "high"
        ? 1.5
        : pass.quality === "ultra"
          ? 2
          : 1;
  const rays = i
    ? pass.samples(([14, 8, 5, 4] as const)[l])
    : Math.round(([64, 28, 12, 7] as const)[l] * scaleField);
  const rings = i
    ? pass.samples(([6, 3, 2, 1] as const)[l], 1)
    : Math.round(([39, 16, 8, 4] as const)[l] * scaleField) - 1;
  const footprint =
    ([0.042, 0.09, 0.17, 0.28] as const)[l] / (i ? rays / ([14, 8, 5, 4] as const)[l] : scaleField);
  const scale = i ? p.size * (0.26 + 0.74 * rnd(0)) * (1 - (0.54 * (i - 1)) / p.rubble) : 1;
  const rx = 0.5 * p.width * scale,
    ry = 0.5 * p.height * scale * (i ? 1 - p.flake * 0.82 : 1),
    rz = 0.5 * p.depth * scale;
  const bearing = (p.yaw * Math.PI) / 180,
    yaw = bearing + (i ? tau * rnd(1) : 0);
  const offset = radial(turn * i + 0.35 * rnd(2)),
    distance = p.scatter * (0.8 + 0.43 * rnd(3));
  const center: Vec3 = [
    i ? offset[0] * p.width * 0.5 * distance : 0,
    ry * seat(p),
    i ? offset[2] * p.depth * 0.5 * distance : 0,
  ];
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  // Defer plane tables until the first vertex; a count-only pass neither
  // allocates their arrays nor performs the detailed normal samples.
  let field: ReturnType<typeof mineral> | undefined;
  shell(
    pass,
    rays,
    rings,
    (row, a) => {
      const { sample, colourAt } = (field ??= mineral(p, i));
      const latitude = (row / (rings + 1) - 0.5) * Math.PI;
      const dir = add(mul(radial(a), Math.cos(latitude)), up, Math.sin(latitude));
      const point = (v: Vec3): Vec3 => {
        const { r } = sample(v);
        const x = rx * (v[0] * (1 - p.pinch * v[1]) + v[1] * p.shear) * r;
        const z = rz * v[2] * (1 - p.pinch * v[1]) * r;
        return [cos * x - sin * z, ry * v[1] * r, sin * x + cos * z];
      };
      // Evaluate chords in an orthonormal tangent frame, including at the poles.
      // The finite footprint widens for distant tiers to suppress noisy normal
      // flicker. Normals include anisotropic scaling, taper and rock shear.
      const u = unit(cross(Math.abs(dir[1]) < 0.9 ? up : [1, 0, 0], dir)),
        v = cross(dir, u);
      const eps = footprint;
      const chord = (t: Vec3) =>
        add(point(unit(add(dir, t, eps))), point(unit(add(dir, t, -eps))), -1);
      const normal = unit(cross(unit(chord(u)), unit(chord(v))));
      return { point: add(center, point(dir)), normal, tint: colourAt(dir, normal[1]) };
    },
    center,
  );
}

/** @param p - Checked rock shape. @param pass - Tier. Drop the smallest
 * distant fragments by an ordinal cap before touching their noise fields. */
function walk(p: Rock, pass: Pass) {
  const keep = Math.ceil(p.rubble * ([1, 0.61, 0.32, 0.1] as const)[pass.level]);
  for (let i = 0; i <= keep; i++)
    pass.part(
      i ? "spall-" + String(i) : "boulder",
      i ? "Flake" : "Boulder",
      i ? "boulder" : undefined,
      "stone",
      i ? "splitRock" : "weatheredRock",
      () => {
        piece(p, pass, i);
      },
    );
}

export const rock = family<typeof controls>({
  id: "rock",
  name: "Rock & outcrop",
  description: "Shape fractured boulders, worn slabs and detached spalls with directional strata.",
  sheet: new URL("./presets.jpg", import.meta.url).href,
  controls,
  tags: ["Rock", "Pebble", "Stone", "Outcrop", "Rubble", "Geology"],
  walk,
  extent: (p) => 5 * (p.width + p.depth) + 1.5 * p.height,
  finish: (p) => ({
    detail: { kind: "grain", strength: p.grit },
    weathering: p.weathering,
    weatheringScale: 2,
  }),
  presets: [
    ["Lichen granite", "Weather bloom, old fracture planes and scattered chips.", {}],
    [
      "River pebble",
      "Water-worn rounded stone with no loose chips.",
      {
        seed: 254,
        width: 0.33,
        depth: 0.24,
        height: 0.18,
        planes: 0,
        rubble: 0,
        block: 0.09,
        relief: 0.04,
        pits: 0,
        step: 0.06,
        band: 0.23,
        oxide: 0.05,
        stain: 0,
        flatten: 0,
        asymmetry: 0.17,
        base: 0x71838c,
        shade: 0x243649,
        roughness: 0.27,
        weathering: 0.08,
      },
    ],
    [
      "Red canyon",
      "Steep sedimentary block with folded horizontal beds.",
      {
        seed: 776,
        width: 2.2,
        height: 2.6,
        depth: 1.93,
        block: 0.99,
        chip: 0.48,
        planes: 12,
        step: 0.98,
        layers: 12,
        tilt: -0.07,
        warp: 0.28,
        band: 0.92,
        vein: 0.51,
        stain: 0,
        base: 0xcd7445,
        shade: 0x8d4931,
        seam: 0xffba85,
        oxide: 0.41,
      },
    ],
    [
      "Basalt scree",
      "Dark faceted stone and surrounding debris.",
      {
        seed: 174,
        width: 1.8,
        height: 1.12,
        depth: 1.54,
        rubble: 15,
        size: 0.55,
        planes: 16,
        chip: 0.8,
        block: 0.88,
        stain: 0.04,
        base: 0x434b53,
        shade: 0x101218,
        vein: 0.09,
        band: 0.17,
        oxide: 0.02,
        pits: 0.7,
      },
    ],
    [
      "Folded slate",
      "Thin tilted sheets with split fragments.",
      {
        seed: 403,
        width: 1.5,
        height: 0.43,
        depth: 1.06,
        tilt: 0.2,
        step: 1,
        layers: 6,
        band: 1,
        block: 0.97,
        flatten: 0.71,
        rubble: 9,
        flake: 0.95,
        size: 0.47,
        stain: 0.03,
        base: 0x5d7180,
        shade: 0x192a32,
        seam: 0xc5d6dd,
        vein: 0.36,
        oxide: 0.02,
      },
    ],
    [
      "Frosted summit",
      "Light upper mineral crust above dark wet stone.",
      {
        seed: 505,
        width: 1.68,
        height: 1.49,
        depth: 1.9,
        stain: 1,
        patina: 0xe2f0f5,
        base: 0x516372,
        shade: 0x26383e,
        oxide: 0.06,
        damp: 1,
        shear: 0.4,
        rubble: 4,
      },
    ],
    [
      "Ironstone",
      "Rust-encrusted red-brown mass with exposed veins.",
      {
        seed: 640,
        base: 0x4b3331,
        rust: 0xf07434,
        oxide: 1,
        stain: 0,
        band: 0.19,
        vein: 0.67,
        seam: 0xe3b898,
        rubble: 3,
        chip: 0.78,
      },
    ],
    [
      "Quartzitic ridge",
      "Upright pale shard with a substantial vein network.",
      {
        seed: 487,
        width: 0.92,
        depth: 0.61,
        height: 2.3,
        shear: -0.26,
        tilt: 0.63,
        step: 0.37,
        chip: 0.71,
        planes: 12,
        block: 0.65,
        stain: 0.08,
        oxide: 0.02,
        base: 0x948891,
        shade: 0x51464d,
        seam: 0xffeee5,
        vein: 0.98,
        rubble: 7,
        size: 0.26,
      },
    ],
  ],
});
