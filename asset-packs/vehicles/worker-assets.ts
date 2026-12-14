import { shipsManifest } from "./ships/catalog";
import { motorcyclesManifest } from "./motorcycles/catalog";
import { trainsManifest } from "./trains/catalog";
import { busesManifest } from "./buses/catalog";
import { aircraftManifest } from "./aircraft/catalog";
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
  // Each additional family has an independent namespace. In particular, adding it
  // must never change the catalog bytes of an existing automobile save.
  families: [
    { manifest: shipsManifest, link: async (pin) => [(await import("./ships")).linkShip(pin)] },
    {
      manifest: motorcyclesManifest,
      link: async (pin) => [(await import("./motorcycles")).linkMotorcycle(pin)],
    },
    { manifest: trainsManifest, link: async (pin) => [(await import("./trains")).linkTrain(pin)] },
    { manifest: busesManifest, link: async (pin) => [(await import("./buses")).linkBus(pin)] },
    {
      manifest: aircraftManifest,
      link: async (pin) => [(await import("./aircraft")).linkAircraft(pin)],
    },
    { manifest: trucksManifest, link: async (pin) => [(await import("./trucks")).linkTruck(pin)] },
  ],
} satisfies AssetProviderPack;
