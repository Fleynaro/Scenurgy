import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { galleryDraw, type IndexRange } from "../../geometry/gallery-mesh";
import type { SiteGeometry } from "./stream";

/** @param geometry - Original stock or survey streams with face-level attribution.
 * @returns One compact draw per owner, part and material, retaining every original vertex tint. */
export function siteGalleryModel(geometry: SiteGeometry): GalleryModel {
  const meshes: GalleryMesh[] = [];
  for (const batch of geometry.batches) {
    const groups = new Map<string, IndexRange[]>();
    for (const run of batch.parts) {
      const key = run.owner ? run.owner + " / " + run.part : run.part;
      const ranges = groups.get(key) ?? [];
      ranges.push({ firstIndex: run.firstFace * 3, indexCount: run.faceCount * 3 });
      groups.set(key, ranges);
    }
    for (const [part, ranges] of groups) {
      meshes.push({
        part,
        material: batch.material,
        color: [1, 1, 1],
        ...galleryDraw(batch, ranges),
        ...(batch.material === "glass" && { opacity: 0.63, roughness: 0.19 }),
        ...(batch.material === "metal" && { metallic: 0.58, roughness: 0.42 }),
        ...(batch.material === "water" && { roughness: 0.25 }),
      });
    }
  }
  return {
    meshes,
    facts: {
      Detail: geometry.detail,
      "Stock instances": geometry.owners.length,
      "Material batches": geometry.batches.length,
    },
  };
}
