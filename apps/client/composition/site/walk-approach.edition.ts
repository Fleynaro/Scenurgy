import type { SiteEditionLink } from "./editions";

/** Exact Worker reader for an explicitly imported sketch. An independent
 * application deployment links its writer; neither a menu nor Standard. */
export const walkApproachCatalog =
  "d3bccbd8b00bf668774da57d17fc420cfbf6e49b5b9f7e3c01dd5951875c750e";

export async function loadWalkApproachSite() {
  const [{ installPinnedSiteProviders }, { walkedPublicSpace }] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/public-space-pack/site-stock"),
  ]);
  return installPinnedSiteProviders(
    [
      ["built", "1.0.0"],
      ["street-fixtures", "1.1.0"],
    ],
    [walkedPublicSpace],
  );
}

export default [
  { catalog: walkApproachCatalog, load: loadWalkApproachSite },
] satisfies readonly SiteEditionLink[];
