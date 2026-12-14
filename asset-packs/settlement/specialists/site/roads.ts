import { freezeData } from "@scenurgy/contracts";
import { roadStockSymbols } from "../../transport/road-stock";
import type { SiteProviderPack } from "./installation";

/** This vocabulary requires the distinct measured transport execution port.
 * Its constructed assets are not ordinary terrain-cell placement recipes. */
export const layeredRoadSitePack: SiteProviderPack = freezeData({
  namespace: "roads",
  version: "1.0.0",
  recipes: [],
  symbols: [
    ...roadStockSymbols,
    {
      id: "roads:crossing",
      kind: "operation",
      label: "Request a measured crossing of a retained road",
      signature: {
        args: [{ kind: "text" }, { kind: "number" }],
        result: { kind: "boolean" },
      },
    },
  ],
  usage: {
    "roads:crossing":
      "One exact dry outlet and maximum ramp grade, in parts per thousand. Requires a separately installed measured road host.",
  },
});
