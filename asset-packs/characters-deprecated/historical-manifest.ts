import type { AssetPackRegistration } from "@scenurgy/asset-runtime";

/** Trusted opt-in registration. No character is spawned by installation. */
export default {
  id: "characters",
  assets: async () => (await import("./worker-assets")).default,
} satisfies AssetPackRegistration;
