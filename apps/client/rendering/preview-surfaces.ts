import { MultiMaterial } from "@babylonjs/core/Materials/multiMaterial";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { QualifiedSymbol } from "@scenurgy/contracts";
import type { SurfaceRange } from "@scenurgy/asset-sdk";
import type { PreviewSurface } from "../assets/preview/asset-preview-protocol";

/**
 * Install an independently checked partition on one existing GPU geometry.
 * Single-finish meshes keep Babylon's global submesh. The renderer resolves
 * semantic slots through the original face ranges independently of native draws. Shared PBR handles remain owned by the scene.
 * @param mesh - Mesh with the actual transferred indices already installed.
 * @param surfaces - Validated, nonempty triangle partition, in index order.
 * @param resolve - Cached scene-local material lookup, with no World authority.
 */
export function installPreviewSurfaces(
  mesh: Mesh,
  surfaces: readonly PreviewSurface[],
  resolve: (appearance: QualifiedSymbol) => PBRMaterial,
): void {
  const first = surfaces[0];
  if (first === undefined) throw new RangeError("Cannot render an unbound surface");
  if (surfaces.every((s) => s.appearance === first.appearance)) {
    mesh.material = resolve(first.appearance);
    return;
  }
  const multi = new MultiMaterial(mesh.name + ".surfaces", mesh.getScene());
  mesh.material = multi;
  mesh.releaseSubMeshes();
  const indices = new Map<QualifiedSymbol, number>();
  for (const surface of surfaces) {
    let materialIndex = indices.get(surface.appearance);
    if (materialIndex === undefined) {
      materialIndex = multi.subMaterials.length;
      multi.subMaterials.push(resolve(surface.appearance));
      indices.set(surface.appearance, materialIndex);
    }
    // The worker already certified the combined envelope. Using it for every
    // subdraw avoids a synchronous per-index min/max scan during activation.
    new SubMesh(
      materialIndex,
      0,
      mesh.getTotalVertices(),
      surface.firstIndex,
      surface.indexCount,
      mesh,
      mesh,
      false,
    ).setBoundingInfo(mesh.getBoundingInfo());
  }
}

/**
 * Babylon returns a mesh-global triangle number. Translate it into the
 * original interval without trusting mesh names or material instance IDs.
 * @param surfaces - Checked contiguous index ranges in draw order. @param faceId - Native triangle number.
 * @returns A certified slot for the hit, or no attribution for an invalid face.
 */
export function surfaceAtFace<T extends Pick<SurfaceRange, "firstIndex" | "indexCount">>(
  surfaces: readonly T[],
  faceId: number,
): T | undefined {
  if (!Number.isSafeInteger(faceId) || faceId < 0) return undefined;
  const index = faceId * 3;
  let lower = 0,
    upper = surfaces.length;
  while (lower < upper) {
    const middle = (lower + upper) >>> 1;
    const range = surfaces[middle];
    if (range === undefined) return undefined;
    if (index < range.firstIndex) upper = middle;
    else if (index >= range.firstIndex + range.indexCount) lower = middle + 1;
    else return range;
  }
  return undefined;
}
