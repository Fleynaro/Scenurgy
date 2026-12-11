import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import {
  functionalInteriorManifest,
  interiorManifest,
  interiorManifest1_0,
  linkInteriorChair,
  linkInteriorTable,
} from "./index";

const joinery = (pin: PackPin) => [linkInteriorChair(pin), linkInteriorTable(pin)];

/** Each retained edition exposes only the operations its own manifest declares. */
export default {
  current: { manifest: functionalInteriorManifest, link: joinery },
  retained: [
    { manifest: interiorManifest, link: joinery },
    { manifest: interiorManifest1_0, link: (pin) => [linkInteriorChair(pin)] },
  ],
} satisfies AssetProviderPack;
