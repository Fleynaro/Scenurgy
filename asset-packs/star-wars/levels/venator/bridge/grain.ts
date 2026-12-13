import type { Finish } from "./controls";
import type { Lod } from "./stock";

/** @param c - Seed and surface wear. @param lod - Far geometry has no UV or
 * bitmap allocation. @param upright - A lift is tall and narrow, so its chart
 * has independent metre scales. The same RGBA store serves all alloy draws.
 *
 * This is only unlit substrate colour: cold-rolled speckle, short directional
 * scratches, and low-frequency pigment variations. No normal-to-light term,
 * cavity shading, highlights or dependence on the locations of the lamps.
 * Grain is indexed by texel, not traversal order, so a new card, changed
 * topology or parallel generation cannot change the pattern. */
export function rolledAlloy(c: Finish, lod: Lod, upright: boolean) {
  if (lod === 2 || !c.wear) return;
  // Do not stretch a short inspection car across a 220 m swatch. Even
  // the tallest shaft keeps both caps inside the normalized chart.
  const shaftSpan = "rise" in c && typeof c.rise === "number" ? c.rise + 6 : 12;
  const n = lod === 0 ? 256 : 128,
    rgba = new Uint8Array(n * n * 4);
  const hash = (x: number, y: number) => {
    let bits =
      Math.imul(x + 1, 0x1f123bb5) ^ Math.imul(y + 5, 0x5f356495) ^ Math.imul(c.seed, 0x27d4eb2d);
    bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b);
    return (bits >>> 24) / 255;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4;
      const u = (x * 256) / n,
        v = (y * 256) / n;
      const chips = hash(u >> 3, v) > 0.968 ? 0.76 : 0;
      const abrasion = hash(u, v) * 0.55 + hash(u >> 2, v >> 2) * 0.21 + chips;
      const tone = 255 - Math.round(102 * c.wear * abrasion);
      rgba[k] = rgba[k + 1] = rgba[k + 2] = tone;
      rgba[k + 3] = 255;
    }
  return (p: Float32Array, normals: Float32Array) => {
    const uv = new Float32Array((p.length / 3) * 2);
    for (let i = 0; i < p.length; i += 3) {
      // The bridge envelope is at most 30 × 34 m. The lift has a 9 m
      // footprint but may rise to 220 m. All chart coordinates have positive
      // border room; a texel never wraps to the opposite wall by accident.
      const x = (p[i] ?? NaN) / (upright ? 10 : 32);
      const z = (p[i + 2] ?? NaN) / (upright ? 10 : 36);
      const y = (p[i + 1] ?? NaN) / shaftSpan;
      const j = (i / 3) * 2;
      uv[j] = 0.5 + (Math.abs(normals[i] ?? 0) > 0.707 ? z : x);
      uv[j + 1] =
        Math.abs(normals[i + 1] ?? 0) > 0.707 ? 0.5 + z : (upright ? 0.78 / shaftSpan : 0.35) + y;
    }
    return { width: n, height: n, uv, rgba };
  };
}
