import type { SiteEditionLink } from "./editions";

/** Exact optional dry civic targets and compatible local stock. It is
 * available via the compiled import roster, never the Standard supplier. */
export const plazaTargetCatalog =
  "5dae2eb874fbcbbb8efa8bcd407aad5ce5d9c7db3c597603b9a5099e3a620bf8";

export default [
  {
    catalog: plazaTargetCatalog,
    async load() {
      const { installPinnedSiteProviders } = await import("../site-installation");
      return installPinnedSiteProviders([
        ["built", "1.0.0"],
        ["civic-fixtures", "1.2.0"],
        ["palette", "1.1.0"],
        ["street-fixtures", "1.1.0"],
      ]);
    },
  },
] satisfies readonly SiteEditionLink[];
