import { metricChart } from "../../shared/metric-uv";
import type { Finish } from "./controls";
import type { Lod } from "./stock";

/** @param c - Seed and surface wear. @param lod - Far geometry has no UV or
 * bitmap allocation. The same RGBA store serves all alloy draws.
 *
 * This is only unlit substrate colour: cold-rolled speckle, short directional
 * scratches, and low-frequency pigment variations. No normal-to-light term,
 * cavity shading, highlights or dependence on the locations of the lamps.
 * Grain is indexed by texel, not traversal order, so a new card, changed
 * topology or parallel generation cannot change the pattern. */
export function rolledAlloy(c: Finish, lod: Lod) {
  if (lod === 2 || !c.wear) return;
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
    //  A 220 m shaft and a compact deck share one periodic brushed sheet.
    //  A wider scratch pitch changes the length of the stock, not its cost.
    const uv = metricChart(p, normals, 1.5 * c.grainPitch);
    return { width: n, height: n, uv, rgba, repeatV: true as const, grain: 0.51 * c.wear };
  };
}
