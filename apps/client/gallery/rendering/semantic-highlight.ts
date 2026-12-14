import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { GalleryPart, PartRange } from "../semantic-parts";
import type { ModelBounds } from "./bounds";

interface ResidentDraw {
  readonly source: GalleryMesh;
  readonly mesh: Mesh;
}

/** @param mesh - Native mesh with its original position and index streams.
 * @param ranges - Exact, coalesced intervals, or undefined to restore its single global draw.
 * Change draw intervals only, never the shared indexed geometry or pick face numbering. */
export function drawIntervals(mesh: Mesh, ranges?: readonly PartRange[]): void {
  mesh.releaseSubMeshes();
  for (const { firstIndex, indexCount } of ranges ?? [
    { firstIndex: 0, indexCount: mesh.getTotalIndices() },
  ]) {
    new SubMesh(
      0,
      0,
      mesh.getTotalVertices(),
      firstIndex,
      indexCount,
      mesh,
      mesh,
      false,
    ).setBoundingInfo(mesh.getBoundingInfo());
  }
}

/** @param source - Rigid or skinned source in its live actuation pose.
 * @param authored - Worker-owned raster boundaries.
 * @param ranges - Certified runs for one exact part.
 * @param wireframe - Current geometry display option.
 * @returns Non-pickable tint sharing the source's Geometry lease and current pose.
 * Only the overlay owns its material; the source retains all vertex, UV and index data. */
export function markPart(
  source: Mesh,
  authored: GalleryMesh,
  ranges: readonly PartRange[],
  wireframe: boolean,
): Mesh | undefined {
  const geometry = source.geometry;
  if (!geometry) return undefined;
  const scene = source.getScene();
  const mark = new Mesh("semantic part highlight", scene);
  geometry.applyToMesh(mark);
  drawIntervals(mark, ranges);
  // Share the live transforms and skin, not a bind-pose copy. The source
  // alone owns the shadow and still writes the unmodified depth buffer.
  // Gallery morphs upload to the same position/normal streams before skinning.
  mark.parent = source;
  mark.skeleton = source.skeleton;
  mark.numBoneInfluencers = source.numBoneInfluencers;
  mark.alwaysSelectAsActiveMesh = source.alwaysSelectAsActiveMesh;
  mark.renderingGroupId = source.renderingGroupId;
  mark.sideOrientation = source.sideOrientation;
  mark.layerMask = source.layerMask;
  mark.isPickable = false;
  mark.isVisible = source.isVisible;
  mark.useVertexColors = false;

  const tint = new StandardMaterial("semantic part tint", scene);
  tint.disableLighting = true;
  tint.emissiveColor = Color3.FromHexString("#ffc05d").toLinearSpace();
  tint.alpha = 0.62;
  tint.backFaceCulling = !!authored.frontFacesOnly;
  tint.disableDepthWrite = true;
  tint.wireframe = wireframe;
  // A small depth bias is enough for the coincident face. Farther stock
  // remains occluded; other parts are never recolored or drawn as overlays.
  tint.zOffset = -1;
  tint.zOffsetUnits = -1;
  const chart = authored.surfaceMap;
  const albedo = source.material instanceof PBRMaterial ? source.material.albedoTexture : undefined;
  if (chart?.alpha && albedo) {
    // The alpha channel has the same texel/filtering as the lit source.
    // Opacity sampling must not reapply pigment to the selection color.
    tint.opacityTexture = albedo;
    if (chart.alphaCutoff !== undefined) {
      tint.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
      tint.alphaCutOff = chart.alphaCutoff * tint.alpha;
    }
  }
  mark.material = tint;
  mark.onDisposeObservable.addOnce(() => {
    // In particular, never dispose the borrowed opacity map.
    tint.dispose();
  });
  return mark;
}

/** @param selected - The exact part's index ranges across all finishes.
 * @param items - Current model's native projections. @returns Framing in live world metres.
 * Called only when the user explicitly fits/isolates, never on a motion frame. */
export function partBounds(
  selected: GalleryPart,
  items: readonly ResidentDraw[],
): ModelBounds | undefined {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const point = Vector3.Zero();
  for (const { draw, ranges } of selected.draws) {
    const entry = items[draw];
    if (!entry) continue;
    const { mesh, source } = entry;
    const matrix = mesh.computeWorldMatrix(true);
    // GPU skinning keeps the shared buffer in the (possibly morphed) bind
    // pose. Ask Babylon for a CPU pose only for explicit camera framing.
    const positions = mesh.skeleton ? mesh.getPositionData(true) : source.positions;
    if (!positions) continue;
    for (const { firstIndex, indexCount } of ranges) {
      for (let i = firstIndex; i < firstIndex + indexCount; ++i) {
        const offset = Number(source.indices[i]) * 3;
        point.set(
          Number(positions[offset]),
          Number(positions[offset + 1]),
          Number(positions[offset + 2]),
        );
        Vector3.TransformCoordinatesToRef(point, matrix, point);
        low[0] = Math.min(low[0], point.x);
        low[1] = Math.min(low[1], point.y);
        low[2] = Math.min(low[2], point.z);
        high[0] = Math.max(high[0], point.x);
        high[1] = Math.max(high[1], point.y);
        high[2] = Math.max(high[2], point.z);
      }
    }
  }
  if (![...low, ...high].every(Number.isFinite)) return undefined;
  const size: [number, number, number] = [0, 0, 0];
  const center: [number, number, number] = [0, 0, 0];
  for (const axis of [0, 1, 2] as const) {
    size[axis] = high[axis] - low[axis];
    center[axis] = low[axis] + size[axis] / 2;
  }
  return { center, size, span: Math.max(...size, 0.001) };
}
