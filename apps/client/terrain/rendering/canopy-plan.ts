import { isSurfaceCell, surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec2 } from "@scenurgy/contracts";
import { stockRadius } from "@scenurgy/nature-pack/landscape";
import type { TreeSpecies, TreeDetail } from "@scenurgy/nature-pack/landscape";
import type { TreeGrowth } from "../generation/canopy-climate";
import type { CanopyStock } from "../generation/canopy-work";

export type Stand = { readonly cell: SurfaceCell; readonly growth?: readonly TreeGrowth[] };
type Level = CanopyStock["batches"][number];
export type TreeGroup = {
  readonly stock: CanopyStock;
  readonly level: Level;
  readonly sites: TreeGrowth[];
};
const W = surfaceCellMetres;
const limit = [52544, 10752, 7680] as const;
export const fullCanopyTriangles = limit[0] + 8 * limit[1] + 16 * limit[2];
export const compactCanopyTriangles = 25 * limit[2];

/** @param centre - Installed origin candidate. @param eye - Actual logical
 * camera position (the stream centre can be one cell ahead). @param stands -
 * One complete square. Retained owners have no new growth, by contract.
 * @param stocks - Requested and checked response levels. @param finest -
 * Existing device allowance. @returns At most nine independent draw groups.
 * A busy cell steps down a real tier instead of omitting any tree. No camera
 * quantity participates in a species, root, tint or maturity calculation. */
export function groupCanopy(
  centre: SurfaceCell,
  eye: Vec2,
  stands: readonly Stand[],
  stocks: ReadonlyMap<TreeSpecies, CanopyStock>,
  finest: TreeDetail,
): TreeGroup[] {
  if (stands.length !== 25 || !isSurfaceCell(centre) || !eye.every(Number.isFinite))
    throw Error("Partial grove");
  const owners = new Set<string>(),
    groups = new Map<Level, TreeGroup>();
  const nearest = (x: number, c: number) => Math.max(c - 1, Math.min(c + 1, Math.floor(x / W)));
  const hx = nearest(eye[0], centre.x),
    hz = nearest(eye[1], centre.z);
  for (const { cell, growth } of stands) {
    const ring = Math.max(Math.abs(cell.x - centre.x), Math.abs(cell.z - centre.z));
    const owner = [cell.x, cell.z].join("/");
    if (!isSurfaceCell(cell) || ring > 2 || owners.has(owner)) throw Error("Stale grove owner");
    owners.add(owner);
    if (!growth?.length) continue;
    if (growth.length > 48) throw Error("Excess tree population");
    let previous = -1;
    const demand = growth.map((entry) => {
      const { site, species, vigour } = entry;
      if (
        !Number.isInteger(site.ordinal) ||
        site.ordinal <= previous ||
        site.ordinal >= 48 ||
        Math.floor(site.xM / W) !== cell.x ||
        Math.floor(site.zM / W) !== cell.z ||
        !Number.isInteger(vigour) ||
        vigour < 0 ||
        vigour > 255
      )
        throw Error("Stale tree address");
      previous = site.ordinal;
      const stock = stocks.get(species);
      if (!stock || stock.species !== species || stock.finest !== finest)
        throw Error("Missing stock");
      return { entry, stock };
    });
    const want: TreeDetail = ring === 2 ? 2 : cell.x === hx && cell.z === hz ? 0 : 1;
    let detail = Math.max(finest, want);
    for (; detail <= 2; detail++) {
      let tris = 0;
      for (const { stock } of demand) {
        const batch = stock.batches[detail - finest];
        if (!batch || batch.level !== detail) throw Error("Missing range tier");
        tris += batch.triangles;
      }
      if (tris <= limit[want]) break;
    }
    if (detail > 2) throw Error("Grove exceeds minimum tier");
    for (const { stock, entry } of demand) {
      const level = stock.batches[detail - finest];
      if (!level) throw Error("Missing range tier");
      const group = groups.get(level) ?? { stock, level, sites: [] };
      group.sites.push(entry);
      groups.set(level, group);
    }
  }
  return [...groups.values()];
}

/** @param entry - Surviving root. @returns A cosmetic development index.
 * Thick stems are usually older, but competition can leave an older
 * understory tree small. Do not report a biological age in years. */
export function maturity({ site }: TreeGrowth) {
  const grain = ((Math.imul(site.priority ^ 0xa8fc5a67, 0xb319a875) >>> 0) + 0.5) / 4294967296;
  return (0.74 * (site.radiusMm - 290)) / 365 + 0.26 * grain;
}

/** @param centre - Exact signed origin subtracted in double precision.
 * @param sites - One stock and one geometry level. @returns Tight Babylon
 * thin arrays. The horizontal scale never exceeds the admitted root disc;
 * trunk and leaf transforms share a single matrix. */
export function treeMatrices(centre: SurfaceCell, sites: readonly TreeGrowth[]) {
  const matrices = new Float32Array(16 * sites.length),
    tints = new Float32Array(4 * sites.length);
  sites.forEach((entry, i) => {
    const { site, species, vigour } = entry;
    const age = maturity(entry),
      wet = vigour / 255;
    const s = site.radiusMm / (1000 * stockRadius);
    const r = s * (0.86 + 0.14 * age);
    const h =
      (species === "oak" ? 0.82 : species === "spruce" ? 1.21 : 1.04) *
      s *
      (0.66 + 0.41 * age + 0.15 * wet);
    const t = ((site.priority & 0xffff) * Math.PI) / 32768,
      x = Math.cos(t) * r,
      z = Math.sin(t) * r;
    matrices.set(
      [
        x,
        0,
        -z,
        0,
        0,
        h,
        0,
        0,
        z,
        0,
        x,
        0,
        site.xM - centre.x * W,
        site.heightMm / 1000,
        site.zM - centre.z * W,
        1,
      ],
      16 * i,
    );
    // Multiplicative linear PBR tint, not a second colour texture. Preserve
    // the stock's red/green bark/foliage separation at both moisture extremes.
    const tone = 1.045 - 0.165 * age;
    tints.set(
      [(1.07 - 0.31 * wet) * tone, (0.79 + 0.21 * wet) * tone, (0.73 + 0.31 * wet) * tone, 1],
      4 * i,
    );
  });
  return { matrices, tints };
}
