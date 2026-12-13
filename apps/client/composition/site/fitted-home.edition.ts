import type { SiteEditionLink } from "./editions";

/** Explicit, bounded fitted home. Standard and its older exterior-only readers
 * must never silently acquire a habitable interior from this link. */
export const fittedHomeCatalog = "f5bfbc3e3a9dcb45a67714f770a311b9f99e7cff781476bded21d24e658cddaa";

/** @returns The existing verified fitted Building with separately pinned
 * floor and stock providers. None of these provider paths are request data. */
export async function loadFittedHomeSite() {
  const [{ installPinnedSiteProviders }, { fitDwelling }, { partitions }] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/buildings-pack/fit-out"),
    import("@scenurgy/levels-pack/fit-out"),
  ]);
  return installPinnedSiteProviders(
    [
      ["furnish", "1.0.0"],
      ["props", "1.0.0"],
      ["street-fixtures", "1.1.0"],
    ],
    [fitDwelling(partitions)],
  );
}

export default [
  { catalog: fittedHomeCatalog, load: loadFittedHomeSite },
] satisfies readonly SiteEditionLink[];
