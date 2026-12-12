import type { SiteEditionLink } from "./editions";

/** Exact optional regional reader. No writer selects this retained lock. */
export const densePageCatalog = "9b9f24aaef6b08a64f5498767e645ed2cc93c67b6167f7ea2fdaefa8b610b3b1";
/** Independent authoring capability. Explicit Composer selection never replaces Standard. */
export const densePageAuthorCatalog =
  "c950f6885132660ec2b9b4114ee625c0aaeeb9d9ad44431c7992c4f20999f050";

/** @param author - Exact checked-in capability, not a request parameter.
 * @returns Separately pinned ordinary signed stock and its trusted descriptor. */
async function load(author: boolean) {
  const [specialists, { siteBuildings }] = await Promise.all([
    import("@scenurgy/settlement-pack/specialists/input"),
    import("@scenurgy/buildings-pack/site"),
  ]);
  return specialists.installSiteProviders([
    siteBuildings,
    specialists.regionalSitePack,
    author ? specialists.densePageAuthorSitePack : specialists.densePageSitePack,
  ]);
}

export default [
  { catalog: densePageCatalog, load: () => load(false) },
  { catalog: densePageAuthorCatalog, load: () => load(true) },
] satisfies readonly SiteEditionLink[];
