import { freezeData } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";

/** @param measured - Require the original quantity source and union projected cells.
 * @returns A service contact, not a new building recipe. Use the existing directed
 * servedBy operation. Only an installed shelter with a measured floor in
 * both representations can grant this bay; a type name proves no headroom.
 * Other services and unconnected work surfaces retain their normal rules. */
function workrooms(measured: boolean): SiteProviderPack {
  return freezeData({
    namespace: "workrooms",
    version: measured ? "1.1.0" : "1.0.0",
    shellAccess: "paved-sill/v1",
    symbols: [],
    recipes: [],
    contacts: [
      {
        parent: "site:Shelter",
        dependency: "site:Work",
        // All lengths are metres. Leave room for structural reveals at the rim
        // and retain a central walk wider than the current pedestrian shoulder.
        interior: {
          surface: "floor",
          margin: 0.23,
          headroom: 2.2,
          aisle: 1.1,
          ...(measured && { coverage: "floor-union/v1" as const }),
        },
      },
    ],
  });
}

/** Original nominal accounting and support for occupied-world additions. */
export const venueSitePack = workrooms(false);
/** Genesis only. Unquantified bodies keep their previous packing freedom. */
export const packedVenueSitePack = workrooms(true);
