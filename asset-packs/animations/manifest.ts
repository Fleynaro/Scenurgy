import type { AssetPackRegistration } from "@scenurgy/asset-runtime";
/** Lazy presentation registration. The loader imports the motion programs only when requested. */
export default {
  id: "animations",
  motions: async () => [
    (await import("./index")).humanMotion,
    ...(await import("./animals")).animalMotions,
  ],
} satisfies AssetPackRegistration;
