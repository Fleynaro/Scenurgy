import type { SiteStockRegistry } from "../../builders/site/stock";
import type { Cell, SitePlan, SiteRequest } from "../model";
import {
  planSiteFrontier as baseBoundary,
  type SiteFrontier,
  type FrontierRefusal,
} from "../frontier";
import { checkedNetwork } from "./binding";
import type { RegionKit, StreetPlot } from "./contracts";
import { visitPad, districtBlock } from "./plots";

/** @param request - Retained joint demand. @param plan - Exact surface recipe.
 * @param stock - Active constructors. @param kit - Separate installation
 * authority, mandatory only for a declared signed zone. @returns A signed
 * field and sparse pad map or an explicit failure. Crucially the unmodified
 * boundary is used for verification, so a proposed pad cannot certify itself. */
export function planSiteFrontier(
  request: SiteRequest,
  plan: SitePlan,
  stock?: SiteStockRegistry,
  kit?: RegionKit & { readonly regional?: true; readonly feeders?: true; readonly avenues?: true },
): SiteFrontier | FrontierRefusal {
  const source = baseBoundary(request, plan, stock);
  if (
    source.kind !== "Planned" ||
    (request.frontages === undefined &&
      plan.districts === undefined &&
      plan.feeders === undefined &&
      plan.avenue === undefined)
  )
    return source;
  const field = kit && kit.stock === stock ? checkedNetwork(request, source, kit) : undefined;
  if (!field || !kit || kit.stock !== stock || !plan.districts)
    return {
      kind: "Unresolved",
      reason: "InvalidSource",
      detail: "Unverified signed district or missing placement authority.",
    };
  const plots = new Map<string, StreetPlot>(),
    pads = new Map<string, number>();
  for (const plot of plan.districts) {
    plots.set(districtBlock(plot.item.at), plot);
    // A block on the other side of the apron reads the exact same heights.
    // No consult of neighbours' residence, cache hits or generation sequence.
    visitPad(plot.item, (x, z) => {
      pads.set([x, z].join(":"), plot.item.y);
      return true;
    });
  }
  return {
    ...field,
    growth: { stock, at: (cell: Cell) => plots.get(cell.join(":")) },
    sample(x, z) {
      const sample = field.sample(x, z),
        grade = pads.get([x, z].join(":"));
      // Preserve the address, slope and contact of every legal street,
      // including its approach landing. No river or original halo is zonable.
      return grade === undefined || sample.road
        ? sample
        : { ...sample, y: grade, vegetation: 0, rock: 0 };
    },
  };
}
