import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import { automobilesManifest } from "./automobiles/catalog";

/** Keep the sealed car edition independent of the installation name.
 * Load its construction code only when a worker links a matching pin. */
export default {
  current: {
    manifest: automobilesManifest,
    link: async (pin) => [(await import("./automobiles/index")).linkAutomobile(pin)],
  },
} satisfies AssetProviderPack;
