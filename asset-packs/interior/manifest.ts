import type { GenerationPack } from "@scenurgy/generation/planning";
export const furnishingModule = Object.freeze({
  id: "interior:furnishing",
  load: () => import("./specialists/furnishing/generation"),
});

/** Lazy trusted registration. Importing the manifest never constructs a model or opens a World. */
export default {
  id: "interior",
  specialists: [furnishingModule],
  inspect: async (metadata, setting) => (await import("./inspection")).inspect(metadata, setting),
  assets: async () => (await import("./worker-assets")).default,
} satisfies GenerationPack;
