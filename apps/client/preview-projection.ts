import type { BuiltAsset, PreparedAsset } from "@scenurgy/asset-sdk";
import type { LocalId } from "@scenurgy/contracts";
import type { AssetPreviewReply, PreviewMesh } from "./asset-preview-protocol";

/**
 * Project a checked CPU representation into the isolated renderer's
 * transferable geometry. Part identities come from construction and
 * appearance comes from the actual batch coverage.
 * @param prepared - Matched and verified recipe for this materialization.
 * @param built - CPU-owned checked geometry emitted by the provider.
 * @param traceId - Explicit transmission parent shared by both realms.
 * @returns Ownership transfer list and bounded renderer data.
 */
export function projectPreview(
  prepared: PreparedAsset,
  built: BuiltAsset,
  traceId: string,
): { readonly output: AssetPreviewReply; readonly transfer: ArrayBuffer[] } {
  const construction = prepared.construction;
  const slots = new Map(construction.slots.map((slot) => [slot.id, slot]));
  const ports = new Map<LocalId, LocalId[]>(construction.parts.map((part) => [part.id, []]));
  for (const port of [...construction.attachments, ...construction.supports]) {
    const list = ports.get(port.part);
    if (list === undefined) throw new Error("Checked preview port has no owner");
    list.push(port.id);
  }
  const parts = construction.parts.map((part) => ({
    id: part.id,
    type: part.type,
    ...(part.parent === undefined ? {} : { parent: part.parent }),
    ports: ports.get(part.id) ?? [],
  }));
  const backing = new Set<ArrayBuffer>();
  let triangles = 0;
  const meshes = built.geometry.map((batch): PreviewMesh => {
    // Current isolated preview materials support one slot per mesh. A
    // batch with multiple ranges requires Babylon submesh bindings.
    const surface = batch.surfaces[0];
    const slot = surface === undefined ? undefined : slots.get(surface.slot);
    if (batch.surfaces.length !== 1 || slot === undefined)
      throw new Error("Single-slot preview cannot represent the emitted draw");
    for (const chunk of [batch.positions, batch.normals, batch.indices]) {
      if (!(chunk.buffer instanceof ArrayBuffer)) throw new Error("Preview geometry is not owned");
      backing.add(chunk.buffer);
    }
    triangles += batch.indices.length / 3;
    return {
      id: batch.id,
      part: slot.part,
      slot: slot.id,
      appearance: slot.appearance,
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
    };
  });
  return {
    output: {
      kind: "preview.chair.result",
      digest: prepared.digest,
      traceId,
      bounds: construction.bounds,
      meshes,
      parts,
      triangles,
    },
    transfer: [...backing],
  };
}
