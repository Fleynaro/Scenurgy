import type { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { LocalId } from "@scenurgy/contracts";
import { surfaceAtFace } from "../../rendering/preview-surfaces";
import { metricPosition } from "../../rendering/inspection";
import type { PlayerInspection } from "../../rendering/inspection";
import type { DisplayInstance, PreviewHit } from "./asset-preview-renderer";
import type { PickBinding } from "./display-lease";
import type { PreviewSurface } from "./asset-preview-protocol";

/** @param hit - Native nearest triangle after excluding scenery and helpers. @param bindings - Current LOD leases.
 * @returns The published construction part and its actual drawn material, or no object over the backdrop. */
export function readPreviewHit(
  hit: PickingInfo,
  bindings: ReadonlyMap<AbstractMesh, PickBinding>,
): { value: PreviewHit; range: PreviewSurface } | undefined {
  if (!hit.pickedMesh || !hit.pickedPoint) return undefined;
  const entry = bindings.get(hit.pickedMesh);
  if (!entry) return undefined;
  const { partIndex, owner } = entry;
  const range = surfaceAtFace(entry.surfaces, hit.faceId);
  const part = range && partIndex.get(range.part);
  if (!range || !part) throw Error("Preview triangle lacks validated construction attribution");
  // A MultiMaterial may bind a different finish on each submesh of this single draw.
  const attached = hit.pickedMesh.subMeshes[hit.subMeshId]?.getMaterial(false);
  if (
    !(attached instanceof PBRMaterial) ||
    attached.metallic === null ||
    attached.roughness === null
  )
    throw Error("Picked mesh has no resolved metallic/roughness surface");
  const ancestors: LocalId[] = [];
  for (let parent = part.parent; parent !== undefined; parent = partIndex.get(parent)?.parent)
    ancestors.push(parent);
  return {
    range,
    value: {
      ...(owner && { owner }),
      part: part.id,
      slot: range.slot,
      appearance: range.appearance,
      type: part.type,
      ancestors,
      ports: part.ports,
      surface: {
        linearAlbedo: [attached.albedoColor.r, attached.albedoColor.g, attached.albedoColor.b],
        metallic: attached.metallic,
        roughness: attached.roughness,
      },
      point: [hit.pickedPoint.x, hit.pickedPoint.y, hit.pickedPoint.z],
    },
  };
}

/** @param hit - Checked part of the displayed LOD. @param instance - Its placed owner, if one was supplied.
 * @returns A detached, presentation-only selection with independent object and part attribution. */
export function inspectPreview(hit: PreviewHit, instance?: DisplayInstance): PlayerInspection {
  const fields = [
    ...(hit.owner ? [{ label: "Owner", value: hit.owner }] : []),
    ...(instance?.type ? [{ label: "Type", value: instance.type }] : []),
    { label: "Part", value: hit.part },
    { label: "Part type", value: hit.type },
    { label: "Material", value: hit.appearance },
    { label: "Slot", value: hit.slot },
    ...(instance?.placement
      ? [{ label: "Placement", value: metricPosition(instance.placement.position) }]
      : []),
    ...(hit.ports.length ? [{ label: "Ports", value: hit.ports.join(", ") }] : []),
  ];
  return { title: hit.owner ? hit.owner + " · " + hit.part : hit.part, fields, point: hit.point };
}
