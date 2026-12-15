import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** @returns Owner-local atlas interning. Trees of a single nursery can
 * have distinct heights and vertex streams but byte-identical bark and
 * cutout leaf atlases. Keep all mesh, UV and sampling controls intact.
 * A transferred or evicted page owns its buffers: no global pool here. */
export function streetAtlases() {
  const seen = new Map<string, Uint8Array[]>();
  const known = new Map<Uint8Array, Uint8Array>();
  function intern(bytes: Uint8Array) {
    const old = known.get(bytes);
    if (old) return old;
    if ((bytes.byteOffset | bytes.byteLength) & 3) return bytes;
    const view = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
    // A cheap bucket, not an identity: compare every word before folding.
    const key = [view.length, view[11], view[view.length >>> 3], view[view.length >>> 1]].join(":");
    const options = seen.get(key) ?? [];
    for (const candidate of options) {
      const words = new Uint32Array(candidate.buffer, candidate.byteOffset, view.length);
      let i = 0;
      while (i < view.length && view[i] === words[i]) i++;
      if (i === view.length) {
        known.set(bytes, candidate);
        return candidate;
      }
    }
    // Bound adversarial collision work. A miss only costs an unfused map.
    if (options.length < 8) {
      options.push(bytes);
      seen.set(key, options);
    }
    known.set(bytes, bytes);
    return bytes;
  }
  return (meshes: readonly GalleryMesh[]) => {
    let next: GalleryMesh[] | undefined;
    for (let k = 0; k < meshes.length; k++) {
      const mesh = meshes[k];
      if (!mesh?.surfaceMap) continue;
      const rgba = intern(mesh.surfaceMap.rgba);
      if (rgba === mesh.surfaceMap.rgba) continue;
      next ??= meshes.slice();
      next[k] = { ...mesh, surfaceMap: { ...mesh.surfaceMap, rgba } };
    }
    return next ?? meshes;
  };
}
