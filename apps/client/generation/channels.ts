import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Packet } from "./packet";

/** CPU-only classification. The renderer needs one bool, not a callback
 * for every R, G, B and A component of every newly uploaded colour stream. */
function translucent(colors: Float32Array): boolean {
  for (let i = 3; i < colors.length; i += 4) if ((colors[i] ?? 1) < 0.999) return true;
  return false;
}

/** @param copy - A private transfer clone, NEVER a provider's pinned template.
 * Enrich that clone in the existing Worker without retaining or copying any
 * new streams. Packet byte accounting subsequently includes the flag. */
export function prepareChannels(copy: Packet): void {
  const seen = new Set<GalleryMesh>();
  function visit(part: GalleryMesh) {
    if (!part.colors || seen.has(part)) return;
    seen.add(part);
    Object.assign(part, { vertexAlpha: translucent(part.colors) });
  }
  for (const instance of copy.result.instances) for (const part of instance.meshes) visit(part);
  for (const part of copy.sky?.stars ?? []) visit(part);
}

/** @param part - An admitted packet draw or a direct test/preview input.
 * @returns The Worker decision; support direct meshes with the same predicate. */
export function hasVertexAlpha(part: GalleryMesh & { readonly vertexAlpha?: boolean }) {
  if (typeof part.vertexAlpha === "boolean") return part.vertexAlpha;
  return !!part.colors && translucent(part.colors);
}
