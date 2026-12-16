/** Lossless, geometry-only packs. No donor images, UVs or network loader. */
export type Level = "near" | "mid" | "far";
interface Packed {
  readonly bytes: number;
  readonly packed: string;
  readonly sha256: string;
}
interface Section {
  part: string;
  material: string;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array;
}

const tiers = {
  near: () => import("./near"),
  mid: () => import("./mid"),
  far: () => import("./far"),
};
const limits = { near: 3_000_000, mid: 1_850_000, far: 510_000 };
const cache = new Map<Level, Promise<Uint8Array>>();

/**
 * Validate size before allocating, then reject any incomplete or expanded
 * beyond-budget stream before admitting its geometry to the worker cache.
 * @param packed - Static, locally compiled TS leaf for the requested tier.
 * @param level - Identifies the maximum permitted expansion of that leaf.
 * @returns An immutable byte-plane stream. No slice of it is ever transferred.
 */
async function expand({ packed, bytes, sha256 }: Packed, level: Level) {
  if (
    !Number.isSafeInteger(bytes) ||
    bytes < 8 ||
    bytes > limits[level] ||
    packed.length > limits[level] * 2
  )
    throw Error("EF76: geometry exceeds budget");
  const data = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const raw = new Uint8Array(bytes);
  let cursor = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      if (next.value.length > bytes - cursor) throw Error("EF76: excess data");
      raw.set(next.value, cursor);
      cursor += next.value.length;
    }
  } catch (reason) {
    await reader.cancel().catch(() => undefined);
    throw reason;
  } finally {
    reader.releaseLock();
  }
  if (cursor !== bytes) throw Error("EF76: truncated data");
  const hash = await crypto.subtle.digest("SHA-256", raw);
  if (Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("") !== sha256)
    throw Error("EF76: geometry digest mismatch");
  return raw;
}

function unpack(raw: Uint8Array, level: Level) {
  const n = new DataView(raw.buffer, raw.byteOffset, raw.length).getUint32(0, true);
  if (n < 1 || n > 4096 || n + 4 > raw.length) throw Error("EF76: directory size");
  const head = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(raw.subarray(4, n + 4)),
  ) as {
    edition: number;
    name: string;
    members: [string, string, number, number][];
  };
  if (
    head.edition !== 1 ||
    head.name !== level ||
    !Array.isArray(head.members) ||
    head.members.length > 40
  )
    throw Error("EF76: wrong tier");
  let pos = n + 4;
  const little = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
  // The pack carries little-endian bytes transposed across each lane. Write
  // into the native order of the target worker without numeric conversion.
  function read(count: number, width: 2 | 4) {
    if (count * width > raw.length - pos) throw Error("EF76: truncated section");
    const result = new Uint8Array(count * width);
    for (let plane = 0; plane < width; plane++) {
      let write = little ? plane : width - 1 - plane;
      for (let j = 0; j < count; j++, write += width) result[write] = raw[pos++] ?? NaN;
    }
    return result.buffer;
  }
  const seen = new Set<string>();
  const sections: Section[] = [];
  for (const [part, material, v, i] of head.members) {
    if (
      !/^[a-z0-9.]{2,32}$/u.test(part) ||
      seen.has(part) ||
      !Number.isSafeInteger(v) ||
      v < 3 ||
      v > 65535 ||
      !Number.isSafeInteger(i) ||
      i % 3 ||
      i < 3 ||
      i > 3 * 63769
    )
      throw Error("EF76: malformed section");
    seen.add(part);
    const positions = new Float32Array(read(3 * v, 4));
    const normals = new Float32Array(read(3 * v, 4));
    const indices = new Uint16Array(read(i, 2));
    if (
      indices.some((j) => j >= v) ||
      !positions.every(Number.isFinite) ||
      !normals.every(Number.isFinite)
    )
      throw Error("EF76: invalid geometry");
    sections.push({ part, material, positions, normals, indices });
  }
  if (pos !== raw.length) throw Error("EF76: trailing data");
  return sections;
}

/**
 * @param level - Stable Models LOD, independent from texture resolution.
 * @returns New buffers per call so transferred or recoloured draws cannot
 * invalidate the cache, including concurrent requests of the same tier.
 */
export async function loadSections(level: Level): Promise<Section[]> {
  let entry = cache.get(level);
  if (!entry) {
    entry = tiers[level]()
      .then((mod) => expand(mod, level))
      .catch((error: unknown) => {
        cache.delete(level);
        throw error;
      });
    cache.set(level, entry);
  }
  return unpack(await entry, level);
}
