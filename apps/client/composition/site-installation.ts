import type {
  SiteInstallation,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";

/** Build-time registration points. Only checked-in package exports are linked; a request or
 * save contains a catalog digest and can never contribute an executable path. The worker
 * and the player independently resolve the same bundle in their own realm. */
const modules = Object.values(
  import.meta.glob<SiteProviderPack>("../../../asset-packs/*/site-stock.ts", { import: "default" }),
);
let cached: Promise<SiteInstallation> | undefined;
/** @returns The completely linked, verified edition for this deployment. */
export function bundledSite(): Promise<SiteInstallation> {
  return (cached ??= (async () => {
    const { installedSite, installSiteProviders } = await import(
      "@scenurgy/settlement-pack/specialists/input"
    );
    return modules.length
      ? installSiteProviders(await Promise.all(modules.map((load) => load())))
      : installedSite();
  })());
}
