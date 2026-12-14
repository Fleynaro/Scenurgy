import { installAssetPacks } from "@scenurgy/asset-runtime";
import type { AssetPackRegistration } from "@scenurgy/asset-runtime";

/** Discover only checked-in motion and asset registrations. Neither the editor
 * nor an asset recipe can add modules or choose an import destination. */
export const installation = installAssetPacks(
  Object.values(
    import.meta.glob<AssetPackRegistration>("../../../asset-packs/*/manifest.ts", {
      import: "default",
      eager: true,
    }),
  ),
);
