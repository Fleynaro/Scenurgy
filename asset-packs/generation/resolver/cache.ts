import type { Asset, Resolve, ResolveRequest, Resolved } from "../contracts";
import { LIMITS } from "../core/geometry";

/** @param asset - A measured physical template.
 * @returns A conservative admission charge. A tiny typed view must not
 * smuggle a large retained backing store past the page budget. */
export function charge(asset: Asset): number {
  let bytes = 0;
  for (const mesh of asset.meshes) {
    // Character rigs are not part of the eligible exterior inventory.
    // A future provider adding one needs dedicated accounting first.
    if (mesh.skin) return Infinity;
    for (const view of [
      mesh.positions,
      mesh.indices,
      mesh.colors,
      mesh.normals,
      mesh.flow,
      mesh.surfaceMap?.uv,
      mesh.surfaceMap?.rgba,
    ])
      if (view) bytes += view.buffer.byteLength;
    bytes += 256 + 128 * (mesh.surfaces?.length ?? 0);
  }
  return bytes;
}

/** @param entries - Last touch order, oldest first. At most 256 items.
 * @returns A stale, costly entry rather than sweeping many small templates
 * out for the next one-off asset. Age is a rank, never elapsed time. Squared
 * rank favours recency over size; equal charges give ordinary LRU order.
 * The newest entry ranks last for eviction unless it alone fills the pool.
 * A full scan only runs on byte pressure and allocates no ranking array. */
function templateVictim(entries: ReadonlyMap<string, { bytes: number }>): string | undefined {
  let victim: string | undefined;
  let best = -1,
    age = entries.size;
  for (const [key, entry] of entries) {
    age--;
    const weight = age * age * entry.bytes;
    if (weight > best) {
      victim = key;
      best = weight;
    }
  }
  return victim;
}

/** @param observe - Optional test-only accounting after a change in residency.
 * Reports charged bytes and entry count, never geometry or a key. No per-hit callback.
 * @returns Job-local weighted LRU, capped in both bytes and entries. A resident
 * template remains owned by the caller's scene even after cache eviction.
 * Durable release of these arrays is for the scene/worker boundary, not us. */
export function templateCache(
  observe?: (event: "admit" | "evict" | "detached", totalBytes: number, count: number) => void,
) {
  const entries = new Map<string, { result: Resolved; bytes: number }>();
  const pending = new Map<string, { job: Promise<Resolved>; signal: AbortSignal | undefined }>();
  let total = 0;
  return async (key: string, request: ResolveRequest, resolve: Resolve): Promise<Resolved> => {
    const old = entries.get(key);
    if (old) {
      entries.delete(key);
      if (old.result.asset?.meshes.every((m) => m.positions.byteLength > 0)) {
        entries.set(key, old);
        return old.result;
      }
      total -= old.bytes;
      observe?.("detached", total, entries.size);
    }
    const existing = pending.get(key);
    if (existing && existing.signal === request.signal) {
      const result = await existing.job;
      return result.issue ? { issue: { ...result.issue, source: request.id } } : result;
    }
    if (existing || pending.size >= 16) return resolve(request);
    const job = resolve(request);
    pending.set(key, { job, signal: request.signal });
    try {
      const result = await job;
      if (!result.asset) return result;
      // Include UTF-16 cache key and projected scalar controls in the charge.
      const bytes =
        charge(result.asset) + key.length * 2 + JSON.stringify(result.asset.params).length * 2;
      if (bytes <= LIMITS.pageBytes) {
        while (total + bytes > LIMITS.pageBytes || entries.size >= 256) {
          const keyToDrop =
            total + bytes > LIMITS.pageBytes
              ? templateVictim(entries)
              : entries.keys().next().value;
          if (keyToDrop === undefined) throw Error("Missing template eviction candidate");
          const dropped = entries.get(keyToDrop);
          if (!dropped) throw Error("Missing resident template");
          entries.delete(keyToDrop);
          total -= dropped.bytes;
          observe?.("evict", total, entries.size);
        }
        entries.set(key, { result, bytes });
        total += bytes;
        observe?.("admit", total, entries.size);
      }
      return result;
    } finally {
      pending.delete(key);
    }
  };
}
