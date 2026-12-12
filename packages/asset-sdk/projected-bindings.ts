import type { LocalId, QualifiedSymbol } from "@scenurgy/contracts";
import { budget, integer, invalid } from "./check-values";
import type { AssetBounds } from "./construction";
import type { PreparedAsset } from "./provider";

/** Bounded, transport-checked display attribution. Buffer and partition
 * validation has already run; renderer-specific records may retain more. */
export interface AssetProjectionBindings {
  readonly bounds: AssetBounds;
  readonly triangles: number;
  readonly parts: readonly {
    readonly id: LocalId;
    readonly type: QualifiedSymbol;
    readonly parent?: LocalId;
    readonly ports: readonly LocalId[];
  }[];
  readonly meshes: readonly {
    readonly surfaces: readonly {
      readonly slot: LocalId;
      readonly part: LocalId;
      readonly appearance: QualifiedSymbol;
    }[];
  }[];
}

/**
 * Authenticate the projections of a retained construction in the receiving
 * realm. A well-formed range or matching recipe ID does not authorize an
 * appearance, ancestry or port. Check each range on the actual emitted draws
 * after batching, while preserving the provider's valid LOD-specific splits.
 * @param recipe - Independently validated authoritative prepared construction.
 * @param lod - Level selected by the receiver, not an output annotation.
 * @param projection - Bounded, structurally checked transport result.
 */
export function validateProjectedAssetBindings(
  recipe: PreparedAsset,
  lod: number,
  projection: AssetProjectionBindings,
): void {
  const construction = recipe.construction;
  const level = construction.lods[lod];
  if (!level) invalid("/projection/level", "Unknown prepared level");
  integer(projection.triangles, "/projection/triangles");
  if (projection.triangles > level.maxTriangles)
    budget("/projection/triangles", "Projection exceeds prepared LOD triangle allowance");
  for (const axis of [0, 1, 2] as const) {
    if (
      projection.bounds.min[axis] !== construction.bounds.min[axis] ||
      projection.bounds.max[axis] !== construction.bounds.max[axis]
    )
      invalid("/projection/bounds", "Projection changed the retained construction envelope");
  }

  // The part/port table describes stable construction identity, including
  // ancestors or optional ports without a drawable at this level. Only
  // geometry coverage explicitly promised by this LOD is demanded below.
  const parts = new Map(construction.parts.map((part) => [part.id, part]));
  const ports = new Map<LocalId, Set<LocalId>>();
  for (const port of [...construction.attachments, ...construction.supports]) {
    const owned = ports.get(port.part);
    if (owned) owned.add(port.id);
    else ports.set(port.part, new Set([port.id]));
  }
  for (const part of projection.parts) {
    const expected = parts.get(part.id);
    if (!expected || part.type !== expected.type || part.parent !== expected.parent)
      invalid("/projection/parts", "Projection part is not the retained construction part");
    const owned = ports.get(part.id);
    if (part.ports.length !== (owned?.size ?? 0) || part.ports.some((id) => !owned?.delete(id)))
      invalid("/projection/ports", "Projection port ownership differs from the retained recipe");
    parts.delete(part.id);
  }
  if (parts.size !== 0) invalid("/projection/parts", "Projection omitted construction parts");

  const slots = new Map(construction.slots.map((slot) => [slot.id, slot]));
  const missing = new Set(level.exactParts);
  for (const { surfaces } of projection.meshes) {
    for (const range of surfaces) {
      const expected = slots.get(range.slot);
      if (!expected || range.part !== expected.part || range.appearance !== expected.appearance)
        invalid("/projection/surfaces", "Rendered surface binding differs from the retained slot");
      missing.delete(expected.part);
    }
  }
  if (missing.size !== 0)
    invalid(
      "/projection/surfaces",
      "Projection omitted exact surface coverage for the requested LOD",
    );
}
