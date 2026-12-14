import { ContractFault } from "@scenurgy/contracts";
/**
 * Load immutable same-origin shipped GLB bytes with an exact byte quota.
 * The importer separately checks the original hash and approved hierarchy.
 * @param url - Asset URL supplied by trusted pack code, not a director request.
 * @param expected - Exact resource size for this pinned edition and level.
 * @param path - Pack-specific diagnostic path.
 * @param signal - Lifetime of the worker demand.
 * @returns Bounded original bytes or absent dependency.
 */
export async function readBundledGlb(
  url: URL,
  expected: number,
  path: string,
  signal: AbortSignal,
): Promise<Uint8Array | undefined> {
  signal.throwIfAborted();
  const response = await fetch(url, { signal, redirect: "error" });
  if (!response.ok || response.body === null) return undefined;

  const data = new Uint8Array(expected);
  const reader = response.body.getReader();
  let cursor = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const part = await reader.read();
      if (part.done) break;
      if (part.value.length > expected - cursor)
        throw new ContractFault(
          "InvalidAsset",
          path,
          "Original artifact exceeds its approved byte length",
        );
      data.set(part.value, cursor);
      cursor += part.value.length;
    }
    if (cursor !== expected)
      throw new ContractFault(
        "InvalidAsset",
        path,
        "Original artifact is shorter than its approved byte length",
      );
    return data;
  } finally {
    await reader.cancel().catch(() => {
      /* The body may already have failed or been cancelled. */
    });
    reader.releaseLock();
  }
}
