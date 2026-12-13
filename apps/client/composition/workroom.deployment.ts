import type { LayoutDeployment } from "./installed";
import { workroomCatalog } from "./site/workroom.edition";

/** The aggregate World recipient can receive this exact opted-in lock.
 * Default requests do not load the workroom providers or acquire its policy. */
export default {
  id: "workroom-deployment",
  requires: ["settlement"],
  layouts() {
    return Promise.resolve([
      {
        catalog: workroomCatalog,
        async open(journal, tracing) {
          const [{ siteForLock }, { siteLayoutCapability }] = await Promise.all([
            import("./site-installation"),
            import("@scenurgy/settlement-pack/specialists"),
          ]);
          return siteLayoutCapability(await siteForLock(workroomCatalog)).open(journal, tracing);
        },
      },
    ]);
  },
} satisfies LayoutDeployment;
