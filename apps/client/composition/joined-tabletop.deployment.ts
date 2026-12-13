import type { LayoutDeployment } from "./installed";
import { joinedTabletopCatalog } from "./site/tabletop-recipient.edition";

/** Only this exact lock links the native countertop receiver with the
 * existing scoped Site/World.Generate F11 coordinator. */
export default {
  id: "joined-tabletop-deployment",
  requires: ["settlement", "buildings", "levels"],
  layouts() {
    return Promise.resolve([
      {
        catalog: joinedTabletopCatalog,
        async open(journal, tracing) {
          const [{ loadJoinedTabletop }, { joinedFloorGeneration }] = await Promise.all([
            import("./site/tabletop-recipient.edition"),
            import("./site/floor-recipient"),
          ]);
          const { kit, link } = await loadJoinedTabletop();
          return joinedFloorGeneration(journal, kit, link, tracing);
        },
      },
    ]);
  },
} satisfies LayoutDeployment;
