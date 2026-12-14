import { metricChart } from "../../../shared/metric-uv";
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
  /** @param positions - Unshared face corners. @param normals - Plane normals.
   * @returns A 3.2 m grain repeat, independent of the rib spacing and bay
   * count. Folding Z about each rib used to collapse entire strips. */
  return (positions: Float32Array, normals: Float32Array): GallerySurfaceMap => ({
    width: size,
    height: size,
    rgba: data,
    uv: metricChart(positions, normals, 3.2),
    grain: 0.45,
    repeatV: true,
  });
}
