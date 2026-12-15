import type { GalleryTextureQuality } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Controls } from "./parameters";

export type Metal = "enamel" | "trim" | "steel" | "recess" | "lens";
const wrap = (x: number) => x - Math.floor(x);
const limit = (x: number) => Math.max(0, Math.min(1, x));

/** @param x - Lattice column. @param y - Lattice row. @param seed - Lacquer seed.
 * @returns Stable unit noise. Portable integer avalanche; never reads a
 * texture or advances a PRNG while traversing a render-dependent index set. */
export function tone(x: number, y: number, seed: number) {
  let n = Math.imul(x, 0x365a1519) ^ Math.imul(y, 0x27d4eb2d) ^ Math.imul(seed + 1, 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** @param u - Wrapped horizontal position. @param v - Vertical coordinate.
 * @param nx - Horizontal cells. @param ny - Vertical cells. @param seed - Channel.
 * @returns Seamless bilinear field. Tall thin cells pull dirt down the panel. */
function noise(u: number, v: number, nx: number, ny: number, seed: number) {
  const x = u * nx,
    y = v * ny,
    i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j;
  const k = (i + 1) % nx,
    l = (j + 1) % ny;
  const first = (1 - a) * tone(i, j, seed) + a * tone(k, j, seed);
  return (1 - b) * first + b * ((1 - a) * tone(i, l, seed) + a * tone(k, l, seed));
}

/** @param p - User palette and weathering strengths.
 * @param quality - Material sampling, independent of geometry complexity.
 * @returns One shared, periodic colour-only chart per build. The map is
 * deliberately authored in the new bind frame: no downloaded UVs, images,
 * incident light, shadows or reference pixels are part of this recipe. */
export function pigment(p: Controls, quality: GalleryTextureQuality) {
  const size = { eco: 128, standard: 256, hd: 512, ultra: 1024 }[quality];
  const rgba = new Uint8Array(4 * size * size);
  const seed = p.seed;
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    const row = Math.floor(v * 3),
      dy = wrap(v * 3);
    const yy = Math.min(dy, 1 - dy) / 3;
    const shift = tone(row, 11, seed);
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size,
        a = wrap(u + shift);
      const col = Math.floor(a * 4),
        dx = wrap(a * 4);
      const xx = Math.min(dx, 1 - dx) / 4;
      const age = tone(col, row, seed);
      const cloud = noise(u, v, 17, 11, seed + 2);
      const grain = noise(u, v, 137, 141, seed + 3);
      const drip = noise(u, v, 315, 9, seed + 4);
      const grit = tone(x, y, seed + 5);
      // Burnishing is concentrated around protectors, not equally strong
      // in the middle of every panel. Black lines are narrow rubber joints.
      const distance = Math.min(xx, yy);
      const edge = limit(1 - distance * 65);
      const seam = limit(0.5 + (0.00135 - distance) * size);
      const broken = limit((grain + grit * 0.3 + cloud * 0.45 + edge * 0.57 - 1.29) * 3.2);
      const stain = (0.18 + 0.82 * dy ** 2) * Math.max(0, drip - 0.43) * (0.42 + cloud);
      const wear = p.wear * (0.39 * broken + 0.073 * edge + 0.083 * (grit - 0.5));
      const dye =
        0.976 +
        p.contrast * (0.095 * (age - 0.62) + 0.078 * (cloud - 0.52)) -
        wear -
        0.36 * stain * p.runs;
      const c = limit(dye - 0.36 * seam);
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(255 * c);
      rgba[idx + 1] = Math.round(255 * limit(c - 0.012 * wear));
      rgba[idx + 2] = Math.round(255 * limit(c - 0.035 * stain * p.runs - 0.028 * wear));
      rgba[idx + 3] = 255;
    }
  }
  return { rgba, width: size, height: size, repeatV: true as const };
}

/** @param p - User tint and coating controls. @param paint - Surface recipe.
 * @returns PBR swatch; only the tiny viewport is self-luminous. */
export type Paint = Metal | "lining" | "cushion" | "display" | "strip" | "console";
export function swatch(p: Controls, paint: Paint): GalleryFinish {
  if (paint === "lining") return { rgb: 0x9c9f9e, metallic: 0.18, roughness: 0.63 };
  if (paint === "console") return { rgb: 0x555d61, metallic: 0.33, roughness: 0.42 };
  if (paint === "cushion") return { rgb: 0x3d4548, roughness: 0.68 };
  if (paint === "display") return { rgb: 0x70b6ce, roughness: 0.24, emission: 1.1 };
  if (paint === "strip") return { rgb: 0xfff5dc, roughness: 0.19, emission: 1.35 };
  const rgb = p[paint];
  const glass = paint === "lens",
    alloy = paint === "steel";
  return {
    rgb,
    metallic: glass ? 0 : alloy ? 0.68 : 0.17,
    roughness: glass ? 0.23 : 0.76 + 0.09 * p.wear - 0.44 * p.gloss,
    clearFinish: glass ? 0.52 : 0.23 * p.gloss,
    emission: glass ? p.glow : 0,
  };
}
