import { freezeData } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";

/** A scoped field remains a typed relation to the declared geometry.
 * It is not a new terrain constructor, a privileged brush or a rule priority. */
export const strataSitePack: SiteProviderPack = freezeData({
  namespace: "strata",
  version: "1.0.0",
  symbols: [
    {
      id: "strata:field",
      kind: "operation",
      label: "Supply a local field default inside a region",
      signature: {
        args: [{ kind: "geometry" }, { kind: "text" }, { kind: "number" }],
        result: { kind: "boolean" },
      },
    },
  ],
  recipes: [],
  usage: {
    "strata:field":
      "New surveys only. Region, channel and exact default: forest/rock/height 0..1 or water/road/clear/exclude 0 or 1. A strict subset of sampled centres wins on that channel. Equal or overlapping most-specific regions must agree unless explicit paint resolves them. Course requirements remain hard.",
  },
});
