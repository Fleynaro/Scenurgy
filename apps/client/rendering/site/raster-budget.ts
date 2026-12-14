import type { Cell, SiteBatch, SitePlan } from "@scenurgy/settlement-pack";
import { geometryBytes } from "../../compute/site/packet";
import { rasterEdges } from "./raster-edges";

/** @param plan - Original owner pitch and extent.
 * @param cell - Signed block, omitted for the original retained survey.
 * @param available - Remaining lease bytes after the authoritative geometry,
 * contact data and digest. This option may not displace native resources.
 * @returns One staging allowance per owner, never per mesh or per frame. */
export function rasterBudget(plan: SitePlan, cell?: Cell, available = Infinity) {
  let bytes = 0,
    added = 0;
  const limit = Math.min(512 * 1024, available);
  const copies: SiteBatch[] = [];
  return {
    get added() {
      return added;
    },
    get bytes() {
      return bytes;
    },
    get batches(): readonly SiteBatch[] {
      return copies;
    },
    /** @param source - Mandatory draw. @returns The display copy only when
     * its full arrays, face aliases and independent warm witness fit. */
    project(source: SiteBatch) {
      if (source.material !== "earth") return source;
      // Reserve before allocating copies. The bounded projection stores
      // 16-bit indices even for a 32-bit source. Each new point contributes
      // ten floats (position/normal/tint) and one additional triangle.
      const allowance = 64 * source.parts.length + 256;
      const base =
        geometryBytes([source]) -
        source.indices.byteLength +
        Uint16Array.BYTES_PER_ELEMENT * source.indices.length +
        allowance;
      const stride = 10 * Float32Array.BYTES_PER_ELEMENT + 3 * Uint16Array.BYTES_PER_ELEMENT;
      const capacity = Math.floor((limit - bytes - base) / stride);
      if (!(capacity >= 1)) return source;
      const draw = rasterEdges(source, plan, cell, capacity);
      if (draw === source) return source;
      // Charge *both* the original and a complete view, not the byte delta.
      // Reserve metadata for the page/digest and for each range alias.
      const cost = geometryBytes([draw]) + allowance;
      if (bytes + cost > limit) return source;
      bytes += cost;
      added += (draw.indices.length - source.indices.length) / 3;
      copies.push(draw);
      return draw;
    },
  };
}
