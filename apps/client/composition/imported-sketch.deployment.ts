import type { LayoutDeployment } from "./installed";
import { importedSiteSketches } from "./site/imported-sketches";

/** Publish through the normal Site recipient only for these compiled
 * grants. No other lock gains a writer, and discovery neither links the
 * optional suppliers nor loads them for an unrelated command. */
export default {
  id: "imported-sketch-deployment",
  requires: ["settlement"],
  layouts() {
    return Promise.resolve(
      importedSiteSketches.map((catalog) => ({
        catalog,
        async open(journal, tracing) {
          const [{ siteForLock }, { siteLayoutCapability }] = await Promise.all([
            import("./site-installation"),
            import("@scenurgy/settlement-pack/specialists"),
          ]);
          return siteLayoutCapability(await siteForLock(catalog)).open(journal, tracing);
        },
      })),
    );
  },
} satisfies LayoutDeployment;
