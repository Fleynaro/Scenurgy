import type { SiteEditionLink } from "./editions";
import { sampledRoomsCompanions } from "./sampled-rooms.edition";

/** Explicit import and recovery authority for one measured aperture profile.
 * The author's graph selects an arrival. A file cannot set solver dimensions,
 * request a terrain cut or substitute one of these installation factories. */
export const rockLedgeCatalog = "14a159c0d421b3ac9e2987c9c2c175797d58fb55dbe61335c9b9ee071bff9473";

/** @returns A fresh reconstruction of the sealed installation in the calling
 * realm. Pin independent land, paired-landing and rock suppliers. The two
 * rises use 31 treads each; the ground plate is 9 cm above the shared grade. */
export async function loadRockLedge() {
  const [
    { installPinnedSiteProviders },
    { linkedRooms },
    { rootedSitePack, raisedGallerySitePack },
  ] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/levels-pack/site-stock"),
    import("@scenurgy/settlement-pack/specialists/input"),
  ]);
  const lower = (31 * 50) / 512,
    upper = (31 * 46) / 512;
  return installPinnedSiteProviders(
    sampledRoomsCompanions.filter(([name]) => name !== "habitat" && name !== "hollow"),
    [
      linkedRooms(lower, upper, 1, "opposed-upper/v1"),
      rootedSitePack,
      await raisedGallerySitePack(0.09 + lower + upper, 8),
    ],
  );
}

export default [
  { catalog: rockLedgeCatalog, load: loadRockLedge },
] satisfies readonly SiteEditionLink[];
