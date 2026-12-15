import type { GalleryMesh } from "@scenurgy/asset-sdk";

type Stream = Uint8Array | Uint16Array | Uint32Array | Float32Array;
type Range = NonNullable<GalleryMesh["surfaces"]>[number];

/** @returns Owner-local immutable stock interning. A terrace can deform
 * every fence differently without altering the native template's triangle
 * order or material IDs. Unrelated builds can also produce identical bark
 * and leaf maps, UVs and normal runs. Retain one copy of each per page.
 * A transferred or evicted page owns its buffers: no global pool here. */
export function streetAtlases() {
  const seen = new Map<string, Stream[]>();
  const known = new Map<Stream, Stream>();
  const surfaces = new Map<string, Range>();
  function intern<T extends Stream>(bytes: T, layout = ""): T {
    const old = known.get(bytes);
    if (old) return old as T;
    if (bytes.byteLength < 64 || (bytes.byteOffset | bytes.byteLength) & 3) return bytes;
    const view = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
    // A cheap bucket, not an identity: compare every word before folding.
    const key = [
      layout,
      bytes.constructor.name,
      view.length,
      view[11],
      view[view.length >>> 3],
      view[view.length >>> 1],
      view[view.length - 1],
    ].join(":");
    const options = seen.get(key) ?? [];
    for (const candidate of options) {
      const words = new Uint32Array(candidate.buffer, candidate.byteOffset, view.length);
      let i = 0;
      while (i < view.length && view[i] === words[i]) i++;
      if (i === view.length) {
        known.set(bytes, candidate);
        return candidate as T;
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
  function share(range: Range) {
    // Preserve extra metadata and the ordering of attribute names. This is
    // an immutable page, not an editable builder mesh.
    const key = range.part + ":" + String(range.firstIndex) + ":" + range.slot;
    const match = surfaces.get(key);
    if (match) {
      const fields = Object.keys(range) as (keyof Range)[];
      const other = Object.keys(match);
      if (
        fields.length === other.length &&
        fields.every((k, i) => k === other[i] && Object.is(match[k], range[k]))
      )
        return match;
      return range;
    }
    surfaces.set(key, range);
    return range;
  }
  const originals = new Map<GalleryMesh, GalleryMesh>();
  function compact(m: GalleryMesh) {
    const found = originals.get(m);
    if (found) return found;
    const compacted = {
      ...m,
      indices: intern(m.indices),
      ...(m.colors && { colors: intern(m.colors) }),
      ...(m.normals && { normals: intern(m.normals) }),
      ...(m.surfaceMap && {
        surfaceMap: {
          ...m.surfaceMap,
          rgba: intern(
            m.surfaceMap.rgba,
            [
              m.surfaceMap.width,
              m.surfaceMap.height,
              !!m.surfaceMap.alpha,
              !!m.surfaceMap.repeatV,
            ].join("/"),
          ),
          uv: intern(m.surfaceMap.uv),
        },
      }),
      ...(m.surfaces && { surfaces: m.surfaces.map(share) }),
    };
    originals.set(m, compacted);
    return compacted;
  }
  return (meshes: readonly GalleryMesh[]) => meshes.map(compact);
}
