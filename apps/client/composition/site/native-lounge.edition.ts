import type { SiteEditionLink } from "./editions";

/** Existing explicit fitted-floor and lounge lock. It cannot become the
 * default catalog, and a different provider release cannot reopen its saves. */
export const nativeLoungeCatalog =
  "f0cd440db08abdc0d22d69b859e7d9d90eafd8b75a275513550fbb5a328d6bb7";

export default [
  {
    catalog: nativeLoungeCatalog,
    async load() {
      const [{ installPinnedSiteProviders }, { fitDwelling }, { partitions }, { loungeSite }] =
        await Promise.all([
          import("../site-installation"),
          import("@scenurgy/buildings-pack/fit-out"),
          import("@scenurgy/levels-pack/fit-out"),
          import("@scenurgy/furniture-pack/site-lounge"),
        ]);
      return installPinnedSiteProviders(
        [["furnish", "1.1.0"]],
        [fitDwelling(partitions), loungeSite],
      );
    },
  },
] satisfies readonly SiteEditionLink[];
