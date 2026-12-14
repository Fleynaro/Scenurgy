import { siteAssetPack } from "@scenurgy/settlement-pack";
import { household } from "./site-stock";
import {
  poweredCooling,
  refrigerationRole,
  refrigeratorOffer,
} from "./technical/refrigeration-stock";

const electrical = siteAssetPack(
  "props",
  "1.1.0",
  { [refrigerationRole]: "Floor-mounted refrigerated cabinet" },
  [...household, refrigeratorOffer],
);

/** Available only to exact pinned readers. Standard keeps props 1.0 and
 * does not link the technical assembly through its normal discovery path. */
export default {
  ...electrical,
  symbols: [
    ...electrical.symbols,
    { id: poweredCooling, kind: "value" as const, label: "Powered cooling in this location" },
  ],
};
