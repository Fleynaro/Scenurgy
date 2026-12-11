import { sitePose } from "../contact";
import type { SiteForm, SitePlacement, SitePlan } from "../model";
import { sitePalette, type Palette } from "./palette";
import { land, surfaceFeatures } from "./landscape";
import { buildShell } from "./shell";
import { furniture, lamp } from "./joinery";
import { boat, pad, shelter, well } from "./outdoor";
import { cave, rock, tree } from "./vegetation";
import {
  SiteMesh,
  type MeshPage,
  Stock,
  stockSeed,
  noise,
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

type Shape = (
  s: Stock,
  item: SitePlacement,
  width: number,
  depth: number,
  p: Palette,
  seed: number,
) => void;
/** The catalog owns role selection. Dispatch here only invokes the already selected physical technique. */
const stock: Readonly<Record<SiteForm, Shape>> = {
  house: buildShell,
  hall: buildShell,
  tower: buildShell,
  room: buildShell,
  table: furniture,
  seat: furniture,
  bench: furniture,
  shelf: furniture,
  bed: furniture,
  tent: shelter,
  stall: shelter,
  lamp: (s, item, w, d, p) => {
    lamp(s, p, Math.min(1, Math.min(w, d) * 0.82), item.style.period);
  },
  well: (s, item, w, d, p) => {
    well(s, Math.min(1.48, Math.min(w, d) * 0.4), p, item.style.richness);
  },
  tree: (s, _item, w, d, _p, seed) => {
    tree(
      s,
      Math.min(11, Math.min(w, d) * 2.13),
      Math.min(w, d) * 0.455,
      seed,
      noise(seed, 5, 1) < 0.51,
    );
  },
  rock: (s, _item, w, d, p, seed) => {
    rock(s, w * 0.88, Math.min(w, d) * (0.39 + 0.22 * noise(seed, 13, 3)), d * 0.85, seed, p.stone);
  },
  cave: (s, _item, w, d, _p, seed) => {
    cave(s, w, d, seed);
  },
  pad: (s, _item, w, d, p) => {
    pad(s, w, d, p);
  },
  boat: (s, item, w, d, p) => {
    boat(s, w, d, p, item.style.period);
  },
};
/** Emit one selected physical form into a stock frame shared by surveys and isolated previews.
 * @param frame - Oriented construction frame in metres. @param item - Resolved stock inputs.
 * @param width - Reserved local X extent in metres. @param depth - Reserved local Z extent in metres.
 * @param seed - Instance-specific construction seed. */
export function buildSiteStock(
  frame: Stock,
  item: SitePlacement,
  width: number,
  depth: number,
  seed: number,
): void {
  stock[item.form](frame, item, width, depth, sitePalette(item.style, seed), seed);
}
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
  land(ground, plan, begin, end);
  surfaceFeatures(ground, plan, begin, end);
  for (const item of plan.placed) {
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
    buildSiteStock(frame, item, item.width * plan.cellSize, item.depth * plan.cellSize, seed);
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
