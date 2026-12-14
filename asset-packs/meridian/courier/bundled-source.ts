import { readBundledGlb } from "@scenurgy/asset-runtime";
import { tidemarkArtifacts } from "./design";
import type { TidemarkSource } from "./provider";

/**
 * Bounded same-origin byte loader for shipped immutable authored resources.
 * Checks content length from the stream itself. The importer validates
 * SHA-256 separately before the worker uses the returned bytes.
 */
export const bundledTidemarkSource: TidemarkSource = {
  async read(level, signal) {
    signal.throwIfAborted();
    const url =
      level === 0
        ? new URL("./tidemark-near.glb", import.meta.url)
        : new URL("./tidemark-far.glb", import.meta.url);
    return readBundledGlb(url, tidemarkArtifacts[level].sourceBytes, "/tidemark/model", signal);
  },
};
