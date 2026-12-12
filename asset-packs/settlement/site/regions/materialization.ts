import { canonicalJson, freezeData } from "@scenurgy/contracts";
import { installedConnector } from "./connection-identity";
import type { SiteStockRegistry } from "../../builders/site/stock";
import type { Cell, SitePlan, SiteRequest } from "../model";
import {
  planSiteFrontier as baseBoundary,
  type SiteFrontier,
  type FrontierRefusal,
} from "../frontier";
import { checkedNetwork } from "./binding";
import { needsTributary } from "./tributary-grant";
import { openSpring } from "./tributary-binding";
import type { RegionKit, StreetPlot } from "./contracts";
import { visitPad, districtBlock } from "./plots";

// Mark the projection only *after* independent proof. This capability
// cannot cross a transfer: a receiving realm must measure its own field.
const connections = new WeakMap<SiteFrontier, RegionKit>();
/** @param field - Original object returned to the resident.
 * @returns Whether this exact local field, not a spread, owns a paired route. */
export function issuedConnection(field: SiteFrontier) {
  const kit = connections.get(field);
  return !!kit && installedConnector(kit, kit.metadata.lock);
}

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
  if (needsTributary(stock) || plan.tributary !== undefined) {
    const result = kit && kit.stock === stock && openSpring(request, plan, kit);
    return (
      result || {
        kind: "Unresolved",
        reason: "InvalidSource",
        detail: "No verified signed spring authority",
      }
    );
  }
  const paired = plan.avenue !== undefined && plan.feeders !== undefined;
  if (paired) {
    const refusal: FrontierRefusal = {
      kind: "Unresolved",
      reason: "InvalidSource",
      detail: "Unlinked or invalid paired road projection.",
    };
    try {
      if (!kit || kit.stock !== stock || !installedConnector(kit, kit.metadata.lock))
        return refusal;
      // The public entry can also be called in process. Apply the same
      // canonical input ceiling *before* copying. Never freeze a caller.
      const source = { request, plan };
      canonicalJson(source);
      ({ request, plan } = freezeData(structuredClone(source)));
    } catch {
      return refusal;
    }
  }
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
  const growth = { stock, at: (cell: Cell) => plots.get(cell.join(":")) };
  const result: SiteFrontier = {
    ...field,
    growth,
    sample(x, z) {
      const sample = field.sample(x, z),
        grade = pads.get([x, z].join(":"));
      // Local samples in the recovery reader can be freshly repaved
      // working tiles. Expose only the immutable, canonically identical
      // owned tiles; never give a caller a reference into that scratch.
      if (paired && x >= 0 && x < plan.size && z >= 0 && z < plan.size) {
        const tile = plan.tiles[z * plan.size + x];
        if (!tile) throw Error("Missing issued ground");
        return tile;
      }
      // Preserve the address, slope and contact of every legal street,
      // including its approach landing. No river or original halo is zonable.
      return grade === undefined || sample.road
        ? sample
        : { ...sample, y: grade, vegetation: 0, rock: 0 };
    },
  };
  if (!paired) return result;
  // Port vectors may otherwise alias the shared cardinal directions.
  const owned = Object.freeze({
    ...result,
    ports: freezeData(structuredClone(field.ports)),
    growth: Object.freeze(growth),
  });
  connections.set(owned, kit);
  return owned;
}
