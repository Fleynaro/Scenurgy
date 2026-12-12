import type { SiteProviderPack } from "./installation";

/** A service contact, not a new building recipe. Use the existing directed
 * servedBy operation. Only an installed shelter with a measured floor in
 * both representations can grant this bay; a type name proves no headroom.
 * Other services and unconnected work surfaces retain their normal rules. */
export const venueSitePack: SiteProviderPack = {
  namespace: "workrooms",
  version: "1.0.0",
  shellAccess: "paved-sill/v1",
  symbols: [],
  recipes: [],
  contacts: [
    {
      parent: "site:Shelter",
      dependency: "site:Work",
      // All lengths are metres. Leave room for structural reveals at the rim
      // and retain a central walk wider than the current pedestrian shoulder.
      interior: { surface: "floor", margin: 0.23, headroom: 2.2, aisle: 1.1 },
    },
  ],
};
