import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";

/** @param level - Already admitted distance LOD. Only LOD0 is an inspection mesh.
 * @param requested - Transient Models budget; never append it to growth or erosion pins.
 * @returns The effective sampling budget. All other LODs keep their exact native
 * sampling, even at Eco: thinning an already coarse silhouette opens visible gaps. */
export function inspectionQuality(level: number, requested: GalleryGeometryQuality) {
  switch (requested) {
    case "eco":
    case "standard":
    case "high":
    case "ultra":
      return level === 0 ? requested : "standard";
    default:
      throw Error("Unknown nature geometry quality");
  }
}
