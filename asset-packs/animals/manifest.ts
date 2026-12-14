import type { AssetPackRegistration } from "@scenurgy/asset-runtime";
/** Discovery does not construct meshes. */
export default {
  id: "animals",
  assets: async () => (await import("./index")).animals,
} satisfies AssetPackRegistration;
