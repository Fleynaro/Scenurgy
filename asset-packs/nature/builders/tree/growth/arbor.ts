import type { Vec3 } from "@scenurgy/contracts";
import type { Growth } from "./controls";

/** Angles run from +X to +Z in the horizontal plane; lengths are metres. */
export const tau = 2 * Math.PI,
  up: Vec3 = [0, 1, 0];
/** @param a - Point. @param b - Vector. @param t - Scale. @returns a + bt. */
export const add = (a: Vec3, b: Vec3, t = 1): Vec3 => [
  a[0] + b[0] * t,
  a[1] + b[1] * t,
  a[2] + b[2] * t,
];
/** @param a - From. @param b - To. @param t - Weight. @returns Affine interpolant. */
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, add(b, a, -1), t);
/** @param a - First axis. @param b - Second. @returns Right-hand normal. */
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** @param a - Nonzero direction. @returns Unit tangent or explicit refusal. */
export function unit(a: Vec3): Vec3 {
  const n = Math.hypot(a[0], a[1], a[2]);
  if (!(n > 1e-10)) throw Error("Collapsed shoot axis");
  return [a[0] / n, a[1] / n, a[2] / n];
}
/** @param a - Horizontal radians. @returns Outward growth direction. */
export const radial = (a: number): Vec3 => [Math.cos(a), 0, Math.sin(a)];
/** @param x - Fraction. @returns Saturated unit weight. */
export const sat = (x: number) => Math.max(0, Math.min(1, x));

/** @param seed - Specimen ID. @param address - Bud address. @param channel -
 * Independent draw. @returns Uniform [0,1). An integer avalanche avoids
 * random streams: culling twigs cannot re-seed a neighbouring limb. */
export function noise(seed: number, address: number, channel: number) {
  let v = seed ^ Math.imul(address + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}

/** Normalized fraction to a point on the growing centreline. */
export type Curve = (t: number) => Vec3;
export interface Bough {
  /** Persistent shoot address. Holes are intentional. */ readonly index: number;
  /** Height fraction of attachment. */ readonly start: number;
  /** Radial plane in radians. */ readonly angle: number;
  /** Proximity to apex in the crown, normalized. */ readonly tier: number;
  /** Unbent horizontal reach and basal radius, metres. */ readonly length: number;
  readonly radius: number;
  /** Broken wood and occupied foliage are independent visual facts. */ readonly broken: boolean;
  readonly leafy: boolean;
  /** Surviving wood forks and parametric path. */ readonly forks: number;
  readonly axis: Curve;
}

/** @param p - Growth vector. @returns Centreline. Lean is a slope. Bend
 * vanishes at the origin; changing it never moves a committed plant site. */
export function stemAxis(p: Growth): Curve {
  const phi = tau * noise(p.seed, 0, 83);
  return (t) => {
    const k = p.height * p.bend * (0.044 + 0.026 * p.age) * Math.sin(t * Math.PI);
    return [
      p.height * p.lean * t + k * Math.sin(phi + 5 * t),
      p.height * t,
      k * Math.cos(phi + 6 * t),
    ];
  };
}
/** @param p - Growth vector. @returns Remaining leader height including clear bole. */
export const leaderTop = (p: Growth) => p.crownBase + (1 - p.crownBase) * p.leader;
/** @param p - Growth vector. @param t - Fraction of target height.
 * @returns Tapered radius with a separate buttress and positive terminal tip. */
export const girth = (p: Growth, t: number) =>
  p.trunkRadius *
  (0.065 +
    0.935 * (1 - sat(t / leaderTop(p))) ** p.taper +
    p.flare * 0.69 * Math.exp(-Math.max(0, t) * 28));

/** @param p - Shape. @returns At most 70 boughs. A pair of power curves
 * controls independent lower/upper decline from the widest tier, spanning
 * pointed leaders, clubs, domes and columns without selecting a species. */
export function scaffold(p: Growth): Bough[] {
  const out: Bough[] = [],
    stem = stemAxis(p),
    top = leaderTop(p);
  for (let i = 0; i < p.tiers * p.whorl; i++) {
    const rnd = (k: number) => noise(p.seed, i, k);
    if (p.branchDensity === 0 || (i > 0 && rnd(0) >= p.branchDensity)) continue;
    const rank = Math.floor(i / p.whorl);
    const f = (rank + 0.34 + 0.26 * (rnd(1) - 0.5) * p.irregularity) / p.tiers;
    const start = p.crownBase + ((top - p.crownBase) * rank) / p.tiers;
    const angle =
      (tau * (i % p.whorl)) / p.whorl +
      (rank * p.turn * Math.PI) / 180 +
      0.69 * p.irregularity * (rnd(2) - 0.5) +
      rnd(81) * 0.024;
    const profile = f < p.peak ? (f / p.peak) ** p.lower : ((1 - f) / (1 - p.peak)) ** p.upper;
    const broken = rnd(3) < p.breakage,
      extension = broken ? 0.24 + 0.43 * rnd(4) : 1;
    const length =
      p.radius *
      (0.065 + 0.935 * profile) *
      (1 + p.irregularity * (rnd(5) - 0.5) * 0.85) *
      extension;
    const radius = Math.max(
      0.003,
      Math.min(length * 0.25, girth(p, start) * p.limbRadius * (0.8 + 0.33 * rnd(6))),
    );
    const base = stem(start);
    // Remaining height is split between a central leader and lateral lift.
    // A forked tree can still reach its target despite a short clear trunk.
    const target = f + (1 - f) * p.lift * (0.49 + 0.22 * rnd(7));
    // Loosen a needle-bearing skirt without moving the attachment or the
    // clear-bole pin. Tying it to internode length avoids amplitude growing
    // unbounded when callers switch from a broad to a tall crown.
    const wind =
      (rnd(26) - 0.57) *
      Math.min(1, p.irregularity * 3.6) *
      p.needle *
      Math.min(0.14, (top - p.crownBase) / p.tiers) *
      (1 - p.pinnate);
    const rise = (p.crownBase + target * (1 - p.crownBase) - start + wind) * p.height * extension;
    const sag = length * p.droop * (0.36 + 0.49 * (1 - f));
    const phase = tau * rnd(8),
      kink = p.crooked * (0.048 + 0.044 * p.age);
    const axis: Curve = (t) => {
      const wave = Math.sin(Math.PI * t),
        az = angle + kink * Math.sin(t * 10 + phase);
      const y =
        base[1] +
        t * rise +
        length * (p.arch * 0.35 * wave + kink * 0.46 * wave * Math.sin(t * 13 + phase)) -
        sag * t * t;
      return [
        base[0] + length * t * (Math.cos(az) + p.windsweep * 0.52 * t),
        Math.max(base[1] * 0.25, y),
        base[2] + length * t * p.depth * Math.sin(az),
      ];
    };
    const leafy = !broken && p.leafDensity > 0 && rnd(9) >= p.infection * 0.38;
    out.push({
      index: i,
      start,
      angle,
      tier: f,
      length,
      radius,
      broken,
      leafy,
      forks: broken ? 0 : p.forks,
      axis,
    });
  }
  return out;
}

/** @param p - Shape. @param b - Parent. @param j - Side bud.
 * @param origin - Actual station on the emitted wood after decimation.
 * @returns A side shoot; alternating left and right avoids radial fans. */
export function forkAxis(p: Growth, b: Bough, j: number, origin: Vec3): Curve {
  const rnd = (k: number) => noise(p.seed, 101 + b.index * 8 + j, k);
  const angle = b.angle + (j % 2 === 0 ? 1 : -1) * (0.27 + p.forkSpread * (0.52 + 0.97 * rnd(0)));
  const extent =
    (0.17 * b.length + 0.13 * p.radius) * (0.51 + 0.6 * rnd(1)) * (0.28 + p.forkSpread);
  const lift =
    (0.08 + 0.21 * p.lift) *
    (1 - 1.44 * p.needle) *
    p.height *
    (1 - p.crownBase) *
    (0.4 + 0.6 * rnd(2)) *
    (1 - 0.67 * b.tier);
  return (t) => {
    const az = angle + 0.24 * p.crooked * Math.sin(9 * t + rnd(3) * tau);
    const y =
      origin[1] +
      t * lift +
      extent * (0.23 * p.arch * Math.sin(Math.PI * t) - 0.43 * p.droop * t * t);
    return [
      origin[0] + extent * t * Math.cos(az),
      Math.max(origin[1] * 0.18, y),
      origin[2] + extent * t * p.depth * Math.sin(az),
    ];
  };
}
