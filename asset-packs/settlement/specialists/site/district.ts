import { freezeData } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";

/** Additive catalog edition for regional terrain predicates, not a replacement
 * definition of an old site symbol. Empty recipe stock is intentional: the results
 * are witnessed by the ordinary surface, not a compulsory extra stock object.
 * Version the contract together with the regional planner and readback algorithm. */
const operations: readonly [string, string][] = [
  ["contains", "Keep a named patch or lake inside a polygon"],
  ["through", "Pass a named river through a polygon"],
  ["cross", "Build a supported crossing over a named river within a polygon"],
];
export const districtSitePack: SiteProviderPack = freezeData({
  namespace: "district",
  version: "1.0.0",
  symbols: operations.map(
    ([name, label]): SymbolDefinition => ({
      id: "district:" + name,
      kind: "operation",
      label,
      signature: { args: [{ kind: "text" }, { kind: "geometry" }], result: { kind: "boolean" } },
    }),
  ),
  recipes: [],
  usage: {
    "district:contains":
      "Name a declared forest, rock patch, clearing or lake and a region shape. Every occupied cell centre must be inside. Multiple regions intersect.",
    "district:through":
      "Name a declared river and a region shape. The actual edge-to-edge course visits the intersection of all assigned regions; anonymous water never counts.",
    "district:cross":
      "Name a declared river and a region shape. Require a continuous transverse pedestrian deck, including both dry supports, inside the intersection of its assigned regions. Does not assert an approach to a particular building.",
  },
});
