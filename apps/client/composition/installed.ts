import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type {
  InstalledLayoutCapability,
  InstalledLayoutRegistryOptions,
} from "@scenurgy/generation";
import { bundledSite, retainedSites } from "./site-installation";
import { installation } from "./installed-packs";

/**
 * Link independently verified editions before any director input is read. Unknown
 * catalog locks stay unsupported. Legacy scene readers are explicit test links only.
 * @param options - Optional shared OpenTelemetry observation factory for dispatch.
 * @param additions - Trusted host links, including worker-backed operations such as furnishing.
 * @returns One World.Generate handler for the exact recipient lock.
 */
export async function installedWorldGeneration(
  options: InstalledLayoutRegistryOptions = {},
  additions: readonly InstalledLayoutCapability[] = [],
) {
  const links = additions.map(({ catalog, open }) => ({ catalog, open }));
  const [layouts, active, prior] = await Promise.all([
    installation.layouts(),
    bundledSite(),
    retainedSites(),
  ]);
  // The standard installation is already registered by the settlement manifest.
  // Never dispatch an older complete World to today's newly linked vocabulary.
  for (const site of [active, ...prior]) {
    if (layouts.some((layout) => layout.catalog === site.metadata.lock)) continue;
    const { siteGeneration } = await import("@scenurgy/settlement-pack/specialists");
    layouts.push({
      catalog: site.metadata.lock,
      open: (journal, tracing) =>
        siteGeneration(journal, undefined, {
          ...tracing,
          installation: site,
          recordConstraints: true,
        }),
    });
  }
  return new InstalledLayoutRegistry([...layouts, ...links], options);
}
