import { readBundledGlb } from "@scenurgy/asset-runtime";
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
    return readBundledGlb(url, kestrelArtifacts[level].sourceBytes, "/kestrel/model", signal);
  },
};
