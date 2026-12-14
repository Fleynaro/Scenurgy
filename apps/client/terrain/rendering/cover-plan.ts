import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec2 } from "@scenurgy/contracts";
import type { CoverForm, CoverLevel, CoverSite } from "@scenurgy/nature-pack/landscape";
import type { CoverStock } from "../generation/stock-work";
import { groupStock } from "./stock-groups";

/** Compact cell-local sites are never promoted to Float32 global metres. */
export type CoverEntry = { readonly cell: SurfaceCell; readonly site: CoverSite };
export type Patch = { readonly cell: SurfaceCell; readonly cover?: readonly CoverEntry[] };
const W = surfaceCellMetres;
const limit = [32768, 5632, 3328] as const;
export const fullCoverTriangles = limit[0] + 8 * limit[1] + 16 * limit[2];
export const compactCoverTriangles = 25 * limit[2];

/** @param centre - Full-window signed origin. @param eye - Logical metres.
 * @param patches - Authenticated, post-cut planting records. @param stocks -
 * Independently prepared ground families. @param finest - Quality floor.
 * @returns No more than twelve draws. Even 128 heaths at 26 triangles each
 * fit the outer tier. A saturated owner steps down instead of losing roots. */
export function groupCover(
  centre: SurfaceCell,
  eye: Vec2,
  patches: readonly Patch[],
  stocks: ReadonlyMap<CoverForm, CoverStock>,
  finest: CoverLevel,
) {
  return groupStock(centre, eye, patches, finest, limit, ({ cell, cover }) => {
    if (!cover?.length) return [];
    if (cover.length > 128) throw Error("Excess cover");
    const seen = new Set<number>();
    return cover.map((entry) => {
      const { site } = entry;
      const { ordinal, x, z, form } = site;
      const stock = stocks.get(form);
      if (!stock || stock.form !== form || stock.finest !== finest)
        throw Error("Missing ground stock");
      if (
        entry.cell.x !== cell.x ||
        entry.cell.z !== cell.z ||
        seen.has(ordinal) ||
        !Number.isInteger(ordinal) ||
        !(x >= 0 && x < W && z >= 0 && z < W) ||
        Math.floor(x / 4) + 16 * Math.floor(z / 4) !== ordinal
      )
        throw Error("Stale cover slot");
      seen.add(ordinal);
      return { entry, stock };
    });
  });
}

/** @param centre - Window origin in whole cells. @param sites - A single
 * validated level of one ground form. @returns Tight instanced poses and
 * linear multipliers. Uniform scaling preserves the pre-checked radial
 * envelope. Dry stone stays grey rather than borrowing green vegetation. */
export function coverMatrices(centre: SurfaceCell, sites: readonly CoverEntry[]) {
  const matrices = new Float32Array(16 * sites.length),
    tints = new Float32Array(4 * sites.length);
  sites.forEach(({ cell, site: s }, i) => {
    const size = s.scale / 224,
      theta = s.turn * (Math.PI / 32768);
    const c = Math.cos(theta) * size,
      d = Math.sin(theta) * size;
    const x = (cell.x - centre.x) * W + s.x,
      z = (cell.z - centre.z) * W + s.z;
    matrices.set([c, 0, -d, 0, 0, size, 0, 0, d, 0, c, 0, x, s.heightMm / 1000, z, 1], 16 * i);
    const wet = s.pigment / 255;
    const slab = 1.12 - 0.27 * wet;
    tints.set(
      s.form === "outcrop"
        ? [slab, slab, slab, 1]
        : [1.27 - 0.48 * wet, 0.76 + 0.26 * wet, 0.71 + 0.23 * wet, 1],
      4 * i,
    );
  });
  return { matrices, tints };
}
