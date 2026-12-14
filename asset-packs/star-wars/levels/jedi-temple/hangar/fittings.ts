import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Detail } from "./controls";

/** Projection budget for loose fittings only. One fewer level of toolwork
 * at medium range; no relief at distance. Never infer it from the HD maps. */
export function tooling(lod: Detail, quality: GalleryGeometryQuality) {
  if (lod === 2) return 0;
  return Math.max(0, { eco: 0, standard: 1, high: 2, ultra: 3 }[quality] - lod);
}
