import type { AssetPackRegistration } from "@scenurgy/asset-runtime";

/** Trusted installation metadata. Gallery examples do not install providers. */
export default {
  id: "vehicles",
  assets: async () => (await import("./worker-assets")).default,
} satisfies AssetPackRegistration;
