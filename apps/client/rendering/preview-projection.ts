import { packPreviewFinishes } from "./finish-batches";
import type { BuiltAsset, PreparedAsset } from "@scenurgy/asset-sdk";
import type { LocalId } from "@scenurgy/contracts";
import type { AssetPreviewReply, PreviewMesh } from "../assets/preview/asset-preview-protocol";

/**
 * Project a checked CPU representation into the isolated renderer's
 * transferable geometry. Part identities come from construction and
 * appearance comes from the actual batch coverage.
 * @param prepared - Matched and verified recipe for this materialization.
 * @param built - CPU-owned checked geometry emitted by the provider.
 * @param traceId - Explicit transmission parent shared by both realms.
 * @param packingLimit - Optional worker-side byte allowance for batching a committed projection.
 * @returns Ownership transfer list and bounded renderer data.
 */
export function projectPreview(
  prepared: PreparedAsset,
  built: BuiltAsset,
  traceId: string,
  packingLimit?: number,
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
  const raw = built.geometry.map((batch): PreviewMesh => {
    const surfaces = batch.surfaces.map((range) => {
      const slot = slots.get(range.slot);
      if (slot === undefined) throw new Error("Checked geometry cites an unavailable surface slot");
      return { ...range, part: slot.part, appearance: slot.appearance };
    });
    triangles += batch.indices.length / 3;
    return {
      id: batch.id,
      surfaces,
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
    };
  });
  const meshes = packingLimit === undefined ? raw : packPreviewFinishes(raw, packingLimit);
  // Never transfer discarded worker allocations. Shared views use one transfer entry.
  for (const batch of meshes) {
    for (const chunk of [batch.positions, batch.normals, batch.indices]) {
      if (!(chunk.buffer instanceof ArrayBuffer)) throw new Error("Preview geometry is not owned");
      backing.add(chunk.buffer);
    }
  }
  return {
    output: {
      kind: "asset.preview.result",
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
