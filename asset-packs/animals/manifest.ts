import type { GenerationPack } from "@scenurgy/generation/installation";
/** No solver or mesh code at composition-root discovery time. */
export default {
  id: "animals",
  assets: async () => (await import("./index")).animals,
} satisfies GenerationPack;
