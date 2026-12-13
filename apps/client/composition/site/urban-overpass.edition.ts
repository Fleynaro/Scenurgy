import { freezeData } from "@scenurgy/contracts";
import type { SiteEditionLink } from "./editions";

/** Separate surveyed urban road host. The earlier literal overpass writer
 * cannot consume this source policy; never widen an existing receipt. */
export const urbanOverpassCatalog =
  "266a59d2fe48970a48c8215cb02060c26ee6cf354f49d811ebf4e20d6f85ef4a";
export default [
  {
    catalog: urbanOverpassCatalog,
    async load() {
      const { nativeOverpassSitePack, routeOverpass } = await import(
        "../transport/native-overpass-contract"
      );
      const [{ installPinnedSiteProviders }, { urbanSupportSitePack, urbanLateralSitePack }] =
        await Promise.all([
          import("../site-installation"),
          import("@scenurgy/settlement-pack/specialists/input"),
        ]);
      // Name only the retained street, outdoor stock and civic dependencies,
      // not the unrelated interior and cavern packages. Never raise the
      // common installation cap or delete providers from somebody's save.
      return installPinnedSiteProviders(
        [
          ["blockstreet", "1.0.0"],
          ["built", "1.0.0"],
          ["civic-fixtures", "1.0.0"],
          ["district", "1.0.0"],
          ["feeder", "1.0.0"],
          ["feederbranches", "1.0.0"],
          ["habitat", "1.9.0"],
          ["move", "1.0.0"],
          ["orientation", "1.0.0"],
          ["palette", "1.1.0"],
          ["parcelinfill", "1.0.0"],
          ["regional", "1.0.0"],
          ["station-fixtures", "1.0.0"],
          ["street-fixtures", "1.1.0"],
          ["streetfronts", "1.0.0"],
          ["streetjunctions", "1.0.0"],
          ["streetlanes", "1.0.0"],
          ["streetribbons", "1.0.0"],
          ["streetsections", "1.0.0"],
          ["urbanblocks", "1.0.0"],
          ["utility-fixtures", "1.0.0"],
        ],
        [
          urbanSupportSitePack,
          urbanLateralSitePack,
          freezeData({
            ...nativeOverpassSitePack,
            version: "1.1.0",
            usage: {
              [routeOverpass.operation]:
                "Reviewed district overpass. Site X,Z station on the original dry level road serving a retained urban block outlet. Lower axis (0=X, 1=Z), lower width, headroom and half-reach in mm, upper width and headroom in mm, span, rise above bed and slab depth in mm. Local only; no implicit ramps or traffic.",
            },
          }),
        ],
      );
    },
  },
] satisfies readonly SiteEditionLink[];
