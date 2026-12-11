import type { AssetProviderPack } from "@scenurgy/asset-sdk";

/** Trusted build inputs shared by player installation and worker realms. The director only supplies data. */
export const bundledAssetPacks: readonly AssetProviderPack[] = Object.values(
  import.meta.glob<AssetProviderPack>("../../../../asset-packs/*/worker-assets.ts", {
    import: "default",
    eager: true,
  }),
);
