import { freezeData } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";

/** These names identify immutable demands on a terrain recipe, not new entities or
 * independent channels. A deployment must install this exact optional capability. */
export const reachSitePack: SiteProviderPack = freezeData({
  namespace: "reach",
  version: "1.0.0",
  symbols: [
    {
      id: "reach:cross",
      kind: "operation",
      label: "Require a distinct named pedestrian deck on a named river",
      signature: {
        args: [{ kind: "text" }, { kind: "text" }, { kind: "geometry" }],
        result: { kind: "boolean" },
      },
    },
    {
      id: "reach:via",
      kind: "operation",
      label: "Connect entrances using one specific named deck",
      signature: {
        args: [{ kind: "entity" }, { kind: "entity" }, { kind: "text" }],
        result: { kind: "boolean" },
      },
    },
  ],
  recipes: [],
  usage: {
    "reach:cross":
      "New surveys only. Give a distinct local deck name, an existing named river and a region. Regions on that name intersect; its river cannot change. The entire wet crossing and two dry road landings must fit and be exclusive to this deck. No extra watercourse is created.",
    "reach:via":
      "Connect two role entrances over the exact deck declared by reach:cross in this survey. Each approach must reach its own bank without crossing this river first. The third argument names the deck, never the river.",
  },
});
