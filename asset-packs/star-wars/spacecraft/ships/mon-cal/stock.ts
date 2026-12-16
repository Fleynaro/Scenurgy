import { checked } from "./checked";
import type { GallerySurfaceMap, GalleryTextureQuality } from "@scenurgy/asset-sdk";

/** Seeded hull pigment: two families of staggered curving longitudinal
 * bands and irregular repair sections. Only reflectance varies. No imported
 * images, lighting, AO or shadows. @param seed - Vessel finish key.
 * @param wear - Oxidation fraction 0..1. @param quality - Map resolution. */
export function enamelTile(
  seed: number,
  wear: number,
  quality: GalleryTextureQuality,
  distance: 0 | 1 | 2 = 0,
) {
  const width =
    distance === 2
      ? 128
      : distance === 1
        ? 256
        : quality === "ultra"
          ? 2048
          : quality === "hd"
            ? 1024
            : 512;
  const rgba = new Uint8Array(width * width * 4);
  /** @param x - Cell X. @param y - Cell Y. @returns Signed deterministic noise. */
  function salt(x: number, y: number) {
    let v = Math.imul(x + 1987, 0x9e3779b1) ^ Math.imul(y + 419, 0x391c0cb3) ^ seed;
    v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
    v = Math.imul(v ^ (v >>> 16), 0x119de1f3);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296 - 0.5;
  }
  for (let j = 0; j < width; j++) {
    // Family boundaries and repairs are nested: the larger panels occupy
    // multiples of a fine row pitch, with sparse stripes running across
    // several neighbouring panels. Reduce each worn edge smoothly at long
    // range without paying for an HD texture on every tiny silhouette.
    const row = (j * 35) / width;
    const r = Math.floor(row),
      region = Math.floor(row / 3);
    const n = 12 + Math.round(13 * salt(88, r));
    const offset = salt(901, r) + 0.5;
    for (let i = 0; i < width; i++) {
      const t = i / width,
        s = t * n + offset;
      const col = Math.floor(s) % n;
      const u = s % 1,
        v = row % 1;
      const broad = salt(Math.floor(t * 5), region + 19);
      const lane = salt(Math.floor(t * 21), 113);
      const wire = salt(Math.floor(t * 67), region + 323);
      const panel = salt(col, r);
      const trim = salt(Math.floor(t * 43), Math.floor(row * 2) + 83);
      const strip = salt(Math.floor(t * 17), r + 81);
      const fine = salt(i, j);
      const joint = Math.min(u, 1 - u) < 0.008 || Math.min(v, 1 - v) < 0.021;
      const line =
        (v > 0.06 && v < 0.127 && panel > 0.02) || (u > 0.9 && u < 0.947 && panel < -0.24);
      const repair = panel > 0.31 && u > 0.27 && u < 0.73 && v > 0.44 && v < 0.78;
      const local =
        panel * 35 +
        broad * 17 +
        trim * 16 +
        strip * 13 +
        fine * (8 + 15 * wear) +
        wire * 16 +
        lane * 8;
      const hatch = v > 0.31 && v < 0.69 && u > 0.49 && u < 0.73 && trim > 0.24 && wire > 0.24;
      const lum = 209 + local - (joint ? 31 : line ? 22 : repair ? 13 : hatch ? 49 : 0);
      const oxide = (salt(col + 79, r + 44) + 0.12) * wear * 31;
      const rust =
        wear *
        (lane > 0.23 && trim > -0.26
          ? 29
          : panel > 0.38
            ? 16
            : wire < -0.4 && strip > 0.24
              ? 49
              : 0);
      const p = 4 * (j * width + i);
      rgba[p] = Math.min(255, Math.round(lum + oxide + 0.22 * rust));
      rgba[p + 1] = Math.min(255, Math.round(lum + 0.03 * oxide - 0.83 * rust));
      rgba[p + 2] = Math.min(255, Math.round(lum - oxide * 0.75 + 3 - 0.96 * rust));
      rgba[p + 3] = 255;
    }
  }
  return { width, height: width, rgba };
}

/** In drawing units the tile covers roughly 180 m. The component along
 * the rising surface is kept on the sidewalls as well as the crown.
 * @param tile - One backing store shared across opaque batches.
 * @param positions - Finished XYZ metres. @param length - Scale in metres. */
export function ceramicMapping(
  tile: ReturnType<typeof enamelTile>,
  positions: Float32Array,
  length: number,
): GallerySurfaceMap {
  const uv = new Float32Array((positions.length / 3) * 2);
  const scale = 5.9 / length;
  for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
    const x = checked(positions, i),
      y = checked(positions, i + 1),
      z = checked(positions, i + 2);
    uv[j] = (z + 0.031 * y) * scale;
    uv[j + 1] = (x + 0.61 * y + 0.012 * z) * scale;
  }
  return { ...tile, uv, repeatV: true, grain: 0.31 };
}
