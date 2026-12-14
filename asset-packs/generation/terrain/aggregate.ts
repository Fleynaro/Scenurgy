import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";

/** Colour-only stocks. The rock's branching veins are changes in mineral
 * content, not drawn highlights, ambient occlusion or light from the mouth.
 * Height-like relief is added by the renderer's derivative-filtered HD
 * material plugin at observation time, independently of page tessellation. */
type Stock = "rock" | "soil";

const size = { rock: 256, soil: 128 };
const cache = new Map<Stock, Uint8Array>();

function hash(x: number, z: number) {
  let h = Math.imul(x, 0xcf1bbcd3) ^ Math.imul(z, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}

/** Periodic value noise; wrap the integer *corners*, not just UVs.
 * Warping with other periodic channels therefore retains both tile seams. */
function layer(x: number, z: number, nx: number, nz = nx) {
  const a = x * nx,
    b = z * nz;
  const i = Math.floor(a),
    j = Math.floor(b);
  const u = a - i,
    v = b - j;
  const s = u * u * (3 - 2 * u),
    t = v * v * (3 - 2 * v);
  const left = i & (nx - 1),
    right = (i + 1) & (nx - 1);
  const top = j & (nz - 1),
    bottom = (j + 1) & (nz - 1);
  const m = hash(left, top) * (1 - s) + hash(right, top) * s;
  const n = hash(left, bottom) * (1 - s) + hash(right, bottom) * s;
  return m * (1 - t) + n * t;
}

function materialPigment(stock: Stock) {
  const n = size[stock];
  const data = new Uint8Array(n * n * 4);
  const byte = (x: number) => Math.min(255, Math.max(0, Math.round(x)));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n;
      const chip = hash(i + 901, j + 631);
      const powder = layer(u, v, n / 2);
      const lump = layer(u + 0.14, v + 0.32, 16);
      const minerals = layer(u, v, 8);
      let warmth = 4 * lump + 4 * minerals,
        value = 221 + chip * 15 + powder * 19 + lump * 12 + minerals * 8;
      if (stock === "rock") {
        const s = u + 0.03 * lump + 0.005 * powder;
        const t = v + 0.047 * minerals + 0.015 * lump + 0.003 * chip;
        const laminae = layer(s, t, 8, 64);
        const bed = layer(s, t, 4, 16);
        const seam = Math.max(0, 1 - 11 * Math.abs(layer(s, t, 4) + 0.18 * bed));
        const crystal = Math.max(0, 1 - 9 * Math.abs(layer(s + 0.6, t, 8, 32)));
        // Large mineral variations follow each portal in 3D. Keep the
        // repeating stock subtle so a dark vein cannot act like a stamp.
        value += 16 * bed + 20 * laminae - 28 * seam + 11 * crystal - 15;
        warmth += 6 * bed - 3 * laminae;
      }
      const k = 4 * (j * n + i);
      data[k] = byte(value + warmth);
      data[k + 1] = byte(value);
      data[k + 2] = byte(value - warmth);
      data[k + 3] = 255;
    }
  cache.set(stock, data);
  return data;
}

/** @returns One page-local copy. Never transfer the worker's master bytes:
 * regenerated or re-demanded pages must get complete stock after eviction. */
export function aggregate(stock: Stock, uv: number[]): GallerySurfaceMap {
  return {
    width: size[stock],
    height: size[stock],
    uv: new Float32Array(uv),
    rgba: (cache.get(stock) ?? materialPigment(stock)).slice(),
    repeatV: true,
    grain: stock === "rock" ? 0.94 : 0.62,
  };
}
