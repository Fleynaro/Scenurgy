import { hasFrontage } from "./frontage";
import { sitePose } from "../../site/contact";
import type { SitePlan } from "../../site/model";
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

/** Build a closed, checked survey or a half-open strip of it. Separate strips share edge
 * coordinates and emit each stock instance exactly once, according to its centre station.
 * @param plan - Independently verified placement and terrain, in signed world metres.
 * @param detail - Construction LOD. Near also emits individual rafters, shingles and contact fittings.
 * @param begin - Inclusive station row. @param end - Exclusive station row. @param page - Optional byte-bounded projection window.
 * @returns Flat material streams with exact construction attribution and measured extents. */
export function buildSiteGeometry(
  plan: SitePlan,
  detail: SiteDetail = "near",
  begin = 0,
  end = plan.size,
  page?: MeshPage,
  registry: SiteStockRegistry = defaultSiteStock,
): SiteGeometry {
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
      pose = sitePose(item, plan.cellSize),
      centre = (plan.size * plan.cellSize) / 2,
      frame = new Stock(
        mesh,
        item.id,
        [pose.x - centre, item.y, pose.z - centre],
        (pose.turn * Math.PI) / 2,
      );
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
  return mesh.finish({ size: plan.size, cellSize: plan.cellSize, firstRow: begin, endRow: end });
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
