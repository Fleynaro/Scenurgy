import { cosmosHash, type CosmosVec3 as V } from "../geometry";

/** @param t - Fractional position within a lattice cell.
 * @returns The kernel's cubic interpolation weight with zero slope at cell boundaries. */
function fade(t: number): number {
  return t * t * (3 - 2 * t);
}
/** @param n - One octave of signed value noise.
 * @returns The smooth terrain / squared ridge mixture defined by cosmosRelief. */
function ridge(n: number): number {
  const r = 1 - Math.abs(n);
  return n * 0.68 + (r * r - 0.35) * 0.32;
}

/** @param seed - Octave-specific address. @param f - Lattice cells per reference radius.
 * @returns A local streaming sampler. Neighbouring texels usually land in the same
 * lattice cell. Reuse its eight corner hashes until *one* integer coordinate changes.
 * Interpolation is evaluated for every texel; there is no spatial or seed quantization.
 * The cache belongs to one field of one build, so worker order and render history
 * cannot select a different result. No table proportional to frequency is allocated. */
function slab(seed: number, f: number) {
  let a = Infinity,
    b = Infinity,
    c = Infinity;
  let p = 0,
    q = 0,
    r = 0,
    s = 0,
    u = 0,
    v = 0,
    w = 0,
    t = 0;
  return (d: V): number => {
    const x = d[0] * f,
      y = d[1] * f,
      z = d[2] * f,
      ix = Math.floor(x),
      iy = Math.floor(y),
      iz = Math.floor(z);
    if (ix !== a || iy !== b || iz !== c) {
      a = ix;
      b = iy;
      c = iz;
      p = cosmosHash(seed, a, b, c) * 2 - 1;
      q = cosmosHash(seed, a + 1, b, c) * 2 - 1;
      r = cosmosHash(seed, a, b + 1, c) * 2 - 1;
      s = cosmosHash(seed, a + 1, b + 1, c) * 2 - 1;
      u = cosmosHash(seed, a, b, c + 1) * 2 - 1;
      v = cosmosHash(seed, a + 1, b, c + 1) * 2 - 1;
      w = cosmosHash(seed, a, b + 1, c + 1) * 2 - 1;
      t = cosmosHash(seed, a + 1, b + 1, c + 1) * 2 - 1;
    }
    // Keep the original x → y → z blend order, including around negative lattice coordinates.
    const dx = fade(x - ix),
      dy = fade(y - iy),
      dz = fade(z - iz);
    const x00 = p + (q - p) * dx,
      x10 = r + (s - r) * dx,
      x01 = u + (v - u) * dx,
      x11 = w + (t - w) * dx;
    const z0 = x00 + (x10 - x00) * dy,
      z1 = x01 + (x11 - x01) * dy;
    return z0 + (z1 - z0) * dz;
  };
}

/** @param seed - Seed of the full field. @param frequency - Base density per radius.
 * @returns Scanline specialization of cosmosRelief(d,seed,1,frequency). The same five
 * octaves use seed stride 1013, frequency ratio 2.03 and halving amplitudes,
 * normalized by 1 + 1/2 + 1/4 + 1/8 + 1/16 = 31/16. Fixed closures avoid per-texel allocation. */
export function field(seed: number, frequency: number) {
  const a = slab(seed, frequency);
  const b = slab(seed + 1013, (frequency *= 2.03));
  const c = slab(seed + 2026, (frequency *= 2.03));
  const d = slab(seed + 3039, (frequency *= 2.03));
  const e = slab(seed + 4052, frequency * 2.03);
  return (v: V) =>
    (ridge(a(v)) +
      ridge(b(v)) * 0.5 +
      ridge(c(v)) * 0.25 +
      ridge(d(v)) * 0.125 +
      ridge(e(v)) * 0.0625) /
    1.9375;
}
