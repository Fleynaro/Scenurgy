import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";
import type { HangarControls, Detail } from "./controls";

/** @param c - Stone wear and texture scale.
 * @param lod - Requested resolution. @returns A shared mineral dust atlas
 * and a chart factory. Sconces and cornices cannot change the grain. */
export function limestone(c: HangarControls, lod: Detail) {
  const size = ([256, 128, 64] as const)[lod],
    data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    let hash = Math.imul(i, 0x45d9f3b);
    hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
    const value = Math.round(255 * (1 - c.wear * ((hash >>> 0) / 4294967296) * 0.19));
    data.set([value, value, value, 255], 4 * i);
  }
  /** @param positions - Unshared face corners. @param bays - Total pitch
   * count, one for a freestanding bay. @returns Normalized UVs. */
  return (positions: Float32Array, bays: number): GallerySurfaceMap => {
    const uv = new Float32Array((2 * positions.length) / 3);
    for (let i = 0, k = 0; i < positions.length; i += 3, k += 2) {
      const z = (positions[i + 2] ?? 0) / c.pitch + bays / 2,
        y = (positions[i + 1] ?? 0) / c.spring;
      // Anchor the mineral pattern to the closest rib, not to a luminaire.
      uv[k] = 0.5 + 0.5 * (z - Math.round(z));
      uv[k + 1] = Math.max(0, Math.min(1, y));
    }
    return { width: size, height: size, rgba: data, uv };
  };
}
