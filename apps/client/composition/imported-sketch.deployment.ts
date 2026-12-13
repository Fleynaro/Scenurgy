import type { LayoutDeployment } from "./installed";
import { bindImportedSitePorts, importedSiteSketches } from "./site/imported-sketches";

/** Publish through the normal Site recipient only for these compiled
 * grants. No other lock gains a writer, and discovery neither links the
 * optional suppliers nor loads them for an unrelated command. */
export default {
  id: "imported-sketch-deployment",
  requires: ["settlement"],
  layouts() {
    return Promise.resolve(
      importedSiteSketches.map((entry) => ({
        catalog: entry.catalog,
        async open(journal, tracing) {
          const [site, host, ports] = await Promise.all([
            import("./site-installation"),
            import("@scenurgy/settlement-pack/specialists"),
            bindImportedSitePorts(entry, journal),
          ]);
          const kit = await site.siteForLock(entry.catalog);
          return host.siteLayoutCapability(kit, undefined, ports).open(journal, tracing);
        },
      })),
    );
  },
} satisfies LayoutDeployment;
