import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import { createThumbnail } from "../../../apps/client/gallery/rendering/thumbnail";
import { encodeWorldPreviewPng } from "./world-preview-artifact";

/** @param mesh - Verified native near geometry from the selected restored World.
 * @param owner - Exact placed role to isolate, never a provider default.
 * @returns Picked material batches with referenced vertices only; the house
 * and other owners must not influence the thumbnail's automatic framing. */
function isolate(mesh: SiteGeometry, owner: string): GalleryMesh[] {
  const draws: GalleryMesh[] = [];
  for (const batch of mesh.batches) {
    const remap = new Map<number, number>();
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    for (const run of batch.parts) {
      if (run.owner !== owner) continue;
      const end = (run.firstFace + run.faceCount) * 3;
      for (let at = run.firstFace * 3; at < end; at++) {
        const index = Number(batch.indices[at]);
        let local = remap.get(index);
        if (local === undefined) {
          local = remap.size;
          remap.set(index, local);
          positions.push(...batch.positions.subarray(index * 3, index * 3 + 3));
          normals.push(...batch.normals.subarray(index * 3, index * 3 + 3));
          colors.push(...batch.colors.subarray(index * 4, index * 4 + 4));
        }
        indices.push(local);
      }
    }
    if (!indices.length) continue;
    if (
      remap.size * 3 !== positions.length ||
      normals.length !== positions.length ||
      remap.size * 4 !== colors.length
    )
      throw new Error("Incomplete native upholstery geometry");
    draws.push({
      part: owner,
      material: batch.material,
      color: [1, 1, 1],
      positions: Float32Array.from(positions),
      normals: Float32Array.from(normals),
      colors: Float32Array.from(colors),
      indices: Uint32Array.from(indices),
    });
  }
  if (!draws.length) throw new Error("Missing native lounge owner " + owner);
  return draws;
}

/** @param mesh - Restored Site render stream with both exact owner IDs.
 * @param owners - Two verified lounge roles from the actual fixture.
 * @returns A two-panel 16:9 PNG of the actual sofas, using the existing
 * Gallery CPU rasterizer. The panels are framed independently, and
 * deliberately omit other assets; this is not a view of either room. */
export function nativeLoungePreview(mesh: SiteGeometry, owners: readonly [string, string]) {
  if (mesh.detail !== "near" || owners[0] === owners[1]) throw new Error("Invalid lounge view");
  const width = 960;
  const height = 540;
  const panelWidth = width / 2;
  const inset = 18;
  const imageWidth = panelWidth - 2 * inset;
  const imageHeight = height - 2 * inset;
  // Use solid RGB at the edge for predictable display on both app themes.
  const rows = new Uint8Array(height * width * 3);
  const background = [
    [228, 224, 214],
    [219, 228, 231],
  ] as const;
  for (const [panel, owner] of owners.entries()) {
    const rgba = createThumbnail({ meshes: isolate(mesh, owner) })(0, imageWidth, imageHeight);
    const palette = background[panel] ?? background[0];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < panelWidth; x++) {
        const i = ((y - inset) * imageWidth + (x - inset)) * 4;
        const onImage = y >= inset && y < height - inset && x >= inset && x < panelWidth - inset;
        const alpha = onImage ? Number(rgba[i + 3]) / 255 : 0;
        for (const [channel, base] of palette.entries()) {
          const foreground = onImage ? Number(rgba[i + channel]) : 0;
          rows[(y * width + panel * panelWidth + x) * 3 + channel] = Math.round(
            base + (foreground - base) * alpha,
          );
        }
      }
    }
  }
  return encodeWorldPreviewPng(width, height, rows, "Native Lounge - restored CPU mesh detail");
}
