import { hasFrontage } from "./frontage";
import { sitePose } from "../../site/contact";
import type { SitePlacement, SitePlan } from "../../site/model";
import { buildSiteStock, defaultSiteStock, type SiteStockRegistry } from "./stock";
export { buildSiteStock } from "./stock";
import { land, surfaceFeatures } from "./landscape";
import {
  SiteMesh,
  type MeshPage,
  Stock,
  stockSeed,
  type SiteMaterial,
  type SiteDetail,
  type SiteGeometry,
} from "./stream";

export type {
  SiteBatch,
  SiteBounds,
  SiteDetail,
  SiteGeometry,
  SiteMaterial,
  SitePartRange,
  SitePoint,
} from "./stream";
export { sitePartAtFace } from "./stream";

/** @param plan - Checked survey frame. @param item - One checked owner.
 * @param mesh - Detail-specific output or independent receiver.
 * @returns Its exact emitted scene transform, including joined inset and
 * the survey's centred render datum. Do not infer this from parcel bounds. */
export function placedStockFrame(plan: SitePlan, item: SitePlacement, mesh: Stock["mesh"]) {
  const pose = sitePose(item, plan.cellSize);
  const centre = (plan.size * plan.cellSize) / 2;
  return new Stock(
    mesh,
    item.id,
    [pose.x - centre, item.y, pose.z - centre],
    (pose.turn * Math.PI) / 2,
  );
}

/** @param plan - Verified terrain and placements. @param detail - Requested construction detail.
 * @param begin - First selected station row. @param end - Exclusive station row.
 * @param page - Optional bounded window. @param registry - Exact installed stock.
 * @returns The same measured, charged emitter for direct geometry and worker bands. */
function emitRows(
  plan: SitePlan,
  detail: SiteDetail,
  begin: number,
  end: number,
  page: MeshPage | undefined,
  registry: SiteStockRegistry,
) {
  if (
    !Number.isSafeInteger(plan.size) ||
    plan.size < 5 ||
    plan.size > 48 ||
    plan.tiles.length !== plan.size ** 2 ||
    !Number.isFinite(plan.cellSize) ||
    plan.cellSize <= 0 ||
    !Number.isInteger(begin) ||
    !Number.isInteger(end) ||
    begin < 0 ||
    begin >= end ||
    end > plan.size
  )
    throw new RangeError("Invalid geometry survey or strip");
  const mesh = new SiteMesh(detail, page),
    ground = new Stock(mesh, null, [0, 0, 0]);
  land(ground, plan, begin, end, registry);
  surfaceFeatures(ground, plan, begin, end, registry);
  for (const item of plan.placed) {
    if (mesh.full) break;
    if (item.at[1] < begin || item.at[1] >= end) continue;
    const seed = stockSeed(item.id, plan.seed),
      frame = placedStockFrame(plan, item, mesh);
    buildSiteStock(
      frame,
      item,
      item.width * plan.cellSize,
      item.depth * plan.cellSize,
      seed,
      registry,
      hasFrontage(item, plan),
    );
  }
  return {
    mesh,
    coverage: { size: plan.size, cellSize: plan.cellSize, firstRow: begin, endRow: end },
  };
}

/** Build a complete survey or transfer a deterministic prefix, with original face ordinals.
 * @param plan - Independently verified placement and terrain in signed world metres.
 * @param detail - Construction LOD. Near includes finer rafters, shingles and fittings.
 * @param begin - Inclusive station row. @param end - Exclusive station row.
 * @param page - Optional byte-bounded projection window. @param registry - Installed stock.
 * @returns Owned material streams with exact attribution, measured extents and optional cursor. */
export function buildSiteGeometry(
  plan: SitePlan,
  detail: SiteDetail = "near",
  begin = 0,
  end = plan.size,
  page?: MeshPage,
  registry: SiteStockRegistry = defaultSiteStock,
): SiteGeometry {
  const { mesh, coverage } = emitRows(plan, detail, begin, end, page, registry);
  return mesh.finish(coverage);
}

/** @param plan - Verified terrain and placements. @param detail - Requested construction detail.
 * @param begin - First selected station row. @param end - Exclusive station row.
 * @param page - Bounded transfer window. @param registry - Exact installed stock.
 * @returns An intact band, one row's cursor page, or a split without an allocated transfer. */
export function buildSiteRowPage(
  plan: SitePlan,
  detail: SiteDetail,
  begin: number,
  end: number,
  page: MeshPage,
  registry: SiteStockRegistry = defaultSiteStock,
): SiteGeometry | "split" {
  const { mesh, coverage } = emitRows(plan, detail, begin, end, page, registry);
  return mesh.finishRowPage(coverage);
}

/** Thin paint, water and crowns provide optical surfaces without rigid-body support. The
 * transparent glazing remains a mechanical divider. Classification uses emitted surfaces.
 * @param material - Constructed physical surface family. @param part - Local construction feature.
 * @returns Native collision and opaque optical participation, independently. */
export function siteSurfaceBehavior(material: SiteMaterial, part: string) {
  const paint =
    part === "wheel-track" ||
    part === "perimeter" ||
    part === "ripple" ||
    part === "grass" ||
    (material === "leaf" && part.startsWith("plant:") && part.endsWith(":blade")) ||
    part === "joint";
  return {
    solid:
      !paint &&
      material !== "water" &&
      material !== "leaf" &&
      part !== "guy-line" &&
      part !== "rope",
    opaque: !paint && material !== "glass",
  };
}
