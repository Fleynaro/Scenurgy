import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { local, variation, type Stock } from "../workshop/settings";
import type { Detail, V } from "../workshop/stock";

/** Crop surfaces are not solid carpentry. Two slanted leaves and a
 * changing ridge convey the cultivar even from the end of a bed. A
 * single colour batch covers all matching beds in the grant, not one
 * renderer, alpha card or collider per plant. */
export class Crop {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly indices: number[] = [];
  private readonly surfaces: SurfaceRange[] = [];

  /** @param id - Permanent row address. @param seed - Plot seed.
   * @param c - Centre of the planting seam. @param size - Width, mature
   * height and cultivated length. @param lod - Distance tier.
   * @param detail - Optional break-up; never changes which beds are sown. */
  sow(id: string, seed: number, c: V, size: V, lod: Detail, detail: number) {
    const from = this.indices.length;
    const [x, y, z] = c,
      [w, h, d] = size;
    const steps = Math.max(
      2,
      Math.min([27, 9, 3][lod] ?? 3, Math.ceil(d / (lod === 0 ? 0.48 : 1.53))),
    );
    const vertex = (u: number, v: number, a: number, b: number) => {
      // A stalk normal follows the bed, not the direction of the sun.
      const scale = 1 / Math.hypot(1, b);
      this.normals.push(b * scale, scale, 0);
      this.positions.push(x + u * w, y + v * h, z + a * d);
    };
    for (let j = 0; j <= steps; j++) {
      const stem = this.positions.length / 3;
      const r = (name: string) => variation(seed, id + name + String(j));
      const along = j / steps - 0.5;
      const height = (j === 0 || j === steps ? 0.51 : 0.77) + 0.38 * r("stand");
      const lean = (r("lean") - 0.5) * 0.28;
      const spread = 0.24 + r("gap") * 0.135;
      vertex(-spread, -0.025, along, -1.27);
      vertex(lean, height, along, 0);
      vertex(spread, -0.025, along, 1.27);
      if (j === 0) {
        this.indices.push(stem, stem + 1, stem + 2);
        continue;
      }
      const p = stem - 3;
      for (let k = 0; k < 2; k++) {
        this.indices.push(p + k, stem + k, stem + k + 1, p + k, stem + k + 1, p + k + 1);
      }
      if (j === steps) this.indices.push(stem + 2, stem + 1, stem);
    }
    if (lod === 0 && detail > 0.24) {
      // Tiny asymmetric sprigs beyond the crown avoid a continuous
      // extruded bar. Each has only a pair of opaque blade triangles.
      for (let j = 0; j < steps; j++) {
        const pick = (key: string) => variation(seed, id + key + String(j));
        const sign = pick("leaf") < 0.5 ? -1 : 1;
        const a = (j + 0.5) / steps - 0.5,
          b = 0.36 / steps;
        const i = this.positions.length / 3;
        vertex(0, 0.39, a - b, 0);
        vertex(sign * (0.23 + 0.23 * pick("width")), 1 + 0.54 * pick("tip"), a, sign * 0.42);
        vertex(0, 0.39, a + b, 0);
        this.indices.push(i, i + 1, i + 2, i + 2, i + 1, i);
      }
    }
    this.surfaces.push({
      slot: local(id),
      firstIndex: from,
      indexCount: this.indices.length - from,
    });
  }

  /** @param stock - Material family. @returns One native indexed projection.
   * Seven beds per side × 28 stations × six vertices fits a short index. */
  finish(stock: Stock): GeometryBatch {
    return {
      id: local("batch." + stock),
      positions: Float32Array.from(this.positions),
      normals: Float32Array.from(this.normals),
      indices: Uint16Array.from(this.indices),
      surfaces: this.surfaces,
      mapping: { kind: "triplanar", metresPerUnit: 0.3 },
    };
  }
}
