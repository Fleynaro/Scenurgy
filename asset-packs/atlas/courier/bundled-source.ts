import { ContractFault } from "@scenurgy/contracts";
import { kestrelArtifacts } from "./design";
import type { KestrelArtifactSource } from "./provider";

/**
 * Bounded same-origin byte loader for shipped immutable authored resources.
 * Checks content length from the stream itself. The importer validates
 * SHA-256 separately before the worker uses the returned bytes.
 */
export const bundledKestrelSource: KestrelArtifactSource = {
  async read(level, signal) {
    signal.throwIfAborted();
    const url =
      level === 0
        ? new URL("./kestrel-near.glb", import.meta.url)
        : new URL("./kestrel-far.glb", import.meta.url);
    const response = await fetch(url, { signal, redirect: "error" });
    if (!response.ok || response.body === null) return undefined;
    const expected = kestrelArtifacts[level].sourceBytes;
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
            "/kestrel/model",
            "Original artifact exceeds its approved byte length",
          );
        data.set(part.value, cursor);
        cursor += part.value.length;
      }
      if (cursor !== expected)
        throw new ContractFault(
          "InvalidAsset",
          "/kestrel/model",
          "Original artifact is shorter than its approved byte length",
        );
      return data;
    } finally {
      await reader.cancel().catch(() => {
        /* The body may already have failed or been cancelled. */
      });
      reader.releaseLock();
    }
  },
};
