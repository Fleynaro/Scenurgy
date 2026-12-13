import type { LayoutDeployment } from "./installed";
import { joinedFloorCatalog } from "./site/floor-recipient.edition";

/** Opt-in executable floor receiver under its own exact retained lock. */
export default {
  id: "joined-floor-deployment",
  requires: ["interior", "settlement"],
  layouts() {
    return Promise.resolve([
      {
        catalog: joinedFloorCatalog,
        async open(journal, tracing) {
          const [{ loadJoinedFloor }, { joinedFloorGeneration }] = await Promise.all([
            import("./site/floor-recipient.edition"),
            import("./site/floor-recipient"),
          ]);
          const { kit, link } = await loadJoinedFloor();
          return joinedFloorGeneration(journal, kit, link, tracing);
        },
      },
    ]);
  },
} satisfies LayoutDeployment;
