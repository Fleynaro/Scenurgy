import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import { atlasManifest, bundledKestrelSource, linkAtlasCourier } from "./index";

/** The executable source and exact edition are selected by this installation. */
export default {
  current: {
    manifest: atlasManifest,
    link: (pin) => [linkAtlasCourier(pin, bundledKestrelSource)],
  },
} satisfies AssetProviderPack;
