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

/** @returns Job-local LRU, capped in both bytes and entries. A resident
 * template remains owned by the caller's scene even after cache eviction.
 * Durable release of these arrays is for the scene/worker boundary, not us. */
export function templateCache() {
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
          const head = entries.entries().next();
          if (head.done) break;
          entries.delete(head.value[0]);
          total -= head.value[1].bytes;
        }
        entries.set(key, { result, bytes });
        total += bytes;
      }
      return result;
    } finally {
      pending.delete(key);
    }
  };
}
