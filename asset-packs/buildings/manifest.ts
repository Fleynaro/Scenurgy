import type { AssetPackRegistration } from "@scenurgy/asset-runtime";

/** Lazy trusted registration. Importing the manifest never constructs a model or opens a World. */
export default {
  id: "buildings",
  assets: async () => (await import("./worker-assets")).default,
} satisfies AssetPackRegistration;
