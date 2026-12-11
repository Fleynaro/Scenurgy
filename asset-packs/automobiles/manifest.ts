import type { GenerationPack } from "@scenurgy/generation/planning";

/** Trusted installation metadata. Gallery examples are never generation rules. */
export default {
  id: "automobiles",
  assets: async () => (await import("./worker-assets")).default,
} satisfies GenerationPack;
