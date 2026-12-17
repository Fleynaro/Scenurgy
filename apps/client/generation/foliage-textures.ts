import type { GalleryMesh, GallerySurfaceMap } from "@scenurgy/asset-sdk";

/** Own a separate scene key so a raw ArrayBufferView, even if an author reuses
 * it on unrelated material, cannot alias a foliage sampler configuration. */
export type FoliageImage = Readonly<{ rgba: Uint8Array }>;
export type SurfaceImage = Uint8Array | FoliageImage;

const side = 256;
const bytes = side * side * 4;
const maxBuckets = 64;
const maxCollisions = 4;

/** @param map - Native renderer map.
 * @returns Whether its dimensions, sampler and buffer are compatible with
 * exact RGBA8 woodland reuse. Do not copy cropped or differently sampled maps. */
function woodland(map: GallerySurfaceMap): boolean {
  const cutoff = map.alphaCutoff;
  return (
    map.width === side &&
    map.height === side &&
    map.alpha === true &&
    cutoff !== undefined &&
    cutoff > 0 &&
    cutoff < 1 &&
    !map.repeatV &&
    !map.grain &&
    !map.emissionMask &&
    map.rgba instanceof Uint8Array &&
    map.rgba.buffer instanceof ArrayBuffer &&
    map.rgba.byteOffset === 0 &&
    map.rgba.byteLength === bytes &&
    map.rgba.buffer.byteLength === bytes
  );
}

/** @returns A weak, bounded atlas lookup for one scene. Babylon's actual
 * texture leases retain the canonical image and keep its backing bytes for
 * restoration. A dropped lookup entry can reduce reuse, never change a texel. */
export function foliageTextures() {
  let matches = new WeakMap<GallerySurfaceMap, FoliageImage>();
  const buckets = new Map<string, WeakRef<FoliageImage>[]>();

  /** @param part - Native projected draw, whose backing views remain immutable.
   * @returns The exact owner key and immutable texels for the existing sampler.
   * Other projections retain the same view identity they had before reuse. */
  function image(part: GalleryMesh): SurfaceImage | undefined {
    const map = part.surfaceMap;
    if (!map || part.part !== "tree" || part.material !== "bark-and-sprays" || !woodland(map))
      return map?.rgba;

    const known = matches.get(map);
    if (known) return known;
    const words = new Uint32Array(map.rgba.buffer);
    // Probe a small fraction of each atlas on the presentation thread.
    // The full content comparison, not this fingerprint, admits a match.
    let fingerprint = 0x811c9dc5;
    for (let i = 0; i < words.length; i += 1023)
      fingerprint = Math.imul(fingerprint ^ Number(words[i]), 0x01000193);
    const key = [map.alphaCutoff, fingerprint].join(":");
    const alive: WeakRef<FoliageImage>[] = [];
    for (const ref of buckets.get(key) ?? []) {
      const other = ref.deref();
      if (!other) continue;
      alive.push(ref);
      const candidate = new Uint32Array(other.rgba.buffer);
      let i = 0;
      while (i < words.length && candidate[i] === words[i]) i++;
      if (i === words.length) {
        matches.set(map, other);
        return other;
      }
    }
    const next: FoliageImage = { rgba: map.rgba };
    // Pathological collisions and arbitrary reseeding cannot grow the lookup
    // past either limit. If these keys stay live elsewhere, ownership stays there.
    if (alive.length < maxCollisions) alive.push(new WeakRef(next));
    if (!buckets.has(key) && buckets.size >= maxBuckets) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
    buckets.set(key, alive);
    matches.set(map, next);
    return next;
  }

  return {
    image,
    /** Called only when the scene ends, not when Babylon restores its GPU context. */
    clear() {
      buckets.clear();
      matches = new WeakMap();
    },
  };
}
