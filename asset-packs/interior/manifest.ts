import type { AssetPackRegistration } from "@scenurgy/asset-runtime";

/** The verified joinery operations load only when an asset consumer asks for them. */
export default {
  id: "interior",
  assets: async () => (await import("./worker-assets")).default,
} satisfies AssetPackRegistration;
