import type { DurableId, PlanarBounds } from "@scenurgy/contracts";
import { occupiedAssetBounds } from "../history/asset-binding";
import { WorldFault } from "./model";
import type { WorldView } from "./reducer";

/** A conservative XZ column. An independent claim outlives its owner's live construction. */
export interface OccupiedColumn {
  readonly owner: DurableId;
  readonly bounds: PlanarBounds;
  readonly claim?: DurableId;
}

/** @param view - Captured immutable projection. @param frame - Granted metre frame.
 * @param limit - Maximum number of physical records, shared by assets and claims.
 * @returns Every column, or a classified budget refusal without a misleading partial inventory. */
export function surveyColumns(view: WorldView, frame: DurableId, limit: number) {
  try {
    const { assets, reservations } = view.occupancy(frame, limit);
    const columns: OccupiedColumn[] = reservations.map(({ id, owner, bounds }) => ({
      claim: id,
      owner,
      bounds,
    }));
    for (const binding of assets) {
      const { min, max } = occupiedAssetBounds(binding);
      columns.push({
        owner: binding.owner,
        bounds: { min: [min[0], min[2]], max: [max[0], max[2]] },
      });
    }
    return { kind: "Surveyed" as const, columns };
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded")
      return { kind: "BudgetExceeded" as const };
    throw error;
  }
}

/** @param a - Proposed exclusive column. @param b - Independently measured obstruction.
 * @returns Whether an occupied coordinate enters both open spans. Values are in frame metres,
 * so even a thin panel strictly inside a positive-width footprint obstructs publication. */
export function columnConflict(a: PlanarBounds, b: PlanarBounds) {
  return ([0, 1] as const).every((i) => a.min[i] < b.max[i] && b.min[i] < a.max[i]);
}
