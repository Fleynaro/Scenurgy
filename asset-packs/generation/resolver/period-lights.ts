import { type LightKind } from "@scenurgy/indoor-props-pack/period-lights/profile";
import { assetResult, rejection } from "./assets";
import { dice } from "../core/geometry";
import type { Provider } from "../contracts";
export {
  periodLightPoint,
  periodLightPower,
} from "@scenurgy/indoor-props-pack/period-lights/profile";

/** One explicit exterior offer, not a fallback for any electric street lamp.
 * Clients decide if and how to install the returned site's practical. */
export const periodLightProviders: readonly Provider[] = [
  {
    id: "indoor-props.period-light",
    classes: ["wall-oil-lantern", "sheltered-brazier"],
    eras: ["medieval"],
    async build(r) {
      if (r.signal?.aborted) return rejection(r, "cancelled", "Period fixture cancelled.");
      if (
        r.context?.era !== "medieval" ||
        (r.classId !== "wall-oil-lantern" && r.classId !== "sheltered-brazier")
      )
        return rejection(r, "unsupported", "This fixture needs an explicit medieval use.");
      const kind: LightKind = r.classId;
      const { periodStock, PeriodFault } = await import(
        "@scenurgy/indoor-props-pack/period-lights"
      );
      try {
        const p = periodStock(kind, r.lod, r.params, (k) => dice(r.seed, "period light:" + k));
        // The shelf-like wall plate is measured against its actual local
        // plane; no invented furniture collider or scene-light component.
        return assetResult(r, "indoor-props.period-light", p.params, p.meshes, 0, {
          x: 0,
          y: 0,
          z: 0,
        });
      } catch (error) {
        if (error instanceof PeriodFault) return rejection(r, "conflict", error.message);
        throw error;
      }
    },
  },
];
