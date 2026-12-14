import type { GalleryModel } from "@scenurgy/asset-sdk";
import {
  validateMechanismManifest,
  type MechanismControl,
  type MechanismOutput,
  type MechanismVector,
} from "@scenurgy/asset-sdk/mechanisms";

/** @param model - Already validated visible representation.
 * @returns Exact part addresses. A material batch name is never evidence
 * of ownership: its ranges often span several independent axles. */
export function installedStock(model: GalleryModel) {
  const stock = new Set<string>();
  for (const mesh of model.meshes) {
    if (mesh.surfaces?.length) for (const range of mesh.surfaces) stock.add(range.part);
    else stock.add(mesh.part);
  }
  return [...stock].sort();
}

/** @param part - A fully qualified occurrence, not a type.
 * @param parent - Its actual construction prefix, with dot boundaries.
 * @returns Whether this owner is the part itself or one of its children. */
export function within(part: string, parent: string) {
  return part === parent || part.startsWith(parent + ".");
}

/** @param point - Provider-local construction datum in metres.
 * @param scale - One admitted whole-asset scale. Axes do not scale.
 * @returns The same point in the indexed assembly frame. */
export function scaled([x, y, z]: MechanismVector, scale: number): MechanismVector {
  return [x * scale, y * scale, z * scale];
}

/** @param owners - Visible leaves carried by the same physical member.
 * @param pivot - Fixed bearing in model metres. @param axis - Unit vector.
 * @param radians - Signed full stroke. The runtime subtracts the bind pose.
 * @returns A single rigid motion for the whole stock. Identical chains
 * partition once per draw, not once per spoke or trailer fitting. */
export function hinge(
  owners: readonly string[],
  pivot: MechanismVector,
  axis: MechanismVector,
  radians: number,
): MechanismOutput[] {
  return owners.map((part) => ({ kind: "hinge", part, pivot, axis, radians }));
}

/** @param model - Unmodified provider mesh and facts.
 * @param stock - Real visible owners, including the fixed members.
 * @param controls - Only controls with actual outputs at this LOD.
 * @returns Presentation data; never write it to a World or collider recipe. */
export function articulate(
  model: GalleryModel,
  stock: readonly string[],
  controls: MechanismControl[],
): GalleryModel {
  if (!controls.length) return model;
  const mechanisms = { schemaVersion: 1, controls } as const;
  validateMechanismManifest(mechanisms, new Set(stock));
  return { ...model, mechanisms };
}
