import { metricChart } from "../../shared/metric-uv";
import type { GallerySurfaceMap, GeometryBatch } from "@scenurgy/asset-sdk";
import type { TransferControls, Detail } from "./controls";

/** @param c - Finish recipe. @param lod - Requested detail.
 * @returns Shared metal grain. Each sheet has one intrinsic mill tint,
 * independent of its orientation and of nearby diffuser settings. */
export function metal(c: TransferControls, lod: Detail) {
  const size = ([256, 128, 64] as const)[lod];
  const rgba = new Uint8Array(4 * size * size);
  // Integer hash instead of mutable PRNG state. Dirt flecks, longer scoring
  // and periodic low-frequency milling vary independently.
  const noise = (i: number) => {
    let n = Math.imul(i ^ 0x354f9af1, 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return (n >>> 0) / 4294967296 - 0.5;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = x + y * size;
      const u = (x + 0.5) / size,
        v = (y + 0.5) / size;
      const fleck = noise(i) + noise(Math.floor(x / 3) + 1221 * Math.floor(y / 3)) * 0.28;
      const streak =
        noise(y + 374 * Math.floor(x / 19)) * 0.33 +
        Math.cos((8 * u + 2 * v) * 2 * Math.PI) * 0.073;
      const value = Math.round(255 * (0.909 + c.wear * (fleck * 0.42 + streak * 0.35 - 0.095)));
      const k = i * 4;
      rgba[k] = rgba[k + 1] = rgba[k + 2] = Math.min(255, Math.max(0, value));
      rgba[k + 3] = 255;
    }
  /** @param b - Unshared plane corners. @returns Joined sheet stock at
   * 100 px/m at the highest LOD, with no texture allocation per feature. */
  return (b: GeometryBatch) => {
    const { positions: p, indices: ix } = b;
    const uv = metricChart(p, b.normals, 2.56);
    const colors = new Float32Array((p.length / 3) * 4);
    for (const s of b.surfaces) {
      let x = Infinity,
        z = Infinity;
      const end = s.firstIndex + s.indexCount;
      for (let i = s.firstIndex; i < end; i++) {
        const k = 3 * (ix[i] ?? NaN);
        x = Math.min(x, p[k] ?? NaN);
        z = Math.min(z, p[k + 2] ?? NaN);
      }
      const shade = 0.88 + 0.08 * noise(s.slot.length + Math.round(13 * x) + Math.round(17 * z));
      for (let i = s.firstIndex; i < end; i++) {
        const j = ix[i] ?? NaN;
        for (let a = 0; a < 3; a++) colors[4 * j + a] = shade;
        colors[4 * j + 3] = 1;
      }
    }
    const surfaceMap: GallerySurfaceMap = {
      grain: 0.45,
      repeatV: true,
      rgba,
      width: size,
      height: size,
      uv,
    };
    return { surfaceMap, colors };
  };
}
