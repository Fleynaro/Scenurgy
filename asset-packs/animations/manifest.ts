import type { GenerationPack } from "@scenurgy/generation/installation";
/** Lazy presentation registration. World installation imports no solver or preset data. */
export default {
  id: "animations",
  motions: async () => [
    (await import("./index")).humanMotion,
    ...(await import("./animals")).animalMotions,
  ],
} satisfies GenerationPack;
