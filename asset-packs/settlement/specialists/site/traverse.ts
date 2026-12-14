import { freezeData } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";

/** A route via an identified deck is stronger than an independent crossing
 * and an independent connection. An additive vocabulary retains both older
 * meanings. No goal is inferred from the river or endpoint name. */
export const traverseSitePack: SiteProviderPack = freezeData({
  namespace: "traverse",
  version: "1.0.0",
  symbols: [
    {
      id: "traverse:via",
      kind: "operation",
      label: "Route between entrances over a named river crossing",
      signature: {
        args: [{ kind: "entity" }, { kind: "entity" }, { kind: "text" }],
        result: { kind: "boolean" },
      },
    },
  ],
  recipes: [],
  usage: {
    "traverse:via":
      "Connect two declared roles through the same measured deck demanded by district:cross for the third argument (river name). Approach on opposite banks without crossing that river elsewhere. All pairs sharing the name must be able to use one common span. No role or river is created by this relation.",
  },
});
