import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import { meridianManifest, bundledTidemarkSource, linkMeridianCourier } from "./index";

/** The executable source and exact edition are selected by this installation. */
export default {
  current: {
    manifest: meridianManifest,
    link: (pin) => [linkMeridianCourier(pin, bundledTidemarkSource)],
  },
} satisfies AssetProviderPack;
