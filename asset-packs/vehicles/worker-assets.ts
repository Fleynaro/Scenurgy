import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import { trucksManifest } from "./trucks/catalog";
import { automobilesManifest } from "./automobiles/catalog";

/** Keep the sealed car edition independent of the installation name.
 * Load its construction code only when a worker links a matching pin. */
export default {
  current: {
    manifest: automobilesManifest,
    link: async (pin) => [(await import("./automobiles/index")).linkAutomobile(pin)],
  },
  // A second current family has its own namespace. In particular, adding it
  // must never change the catalog bytes of an existing automobile save.
  families: [
    { manifest: trucksManifest, link: async (pin) => [(await import("./trucks")).linkTruck(pin)] },
  ],
} satisfies AssetProviderPack;
