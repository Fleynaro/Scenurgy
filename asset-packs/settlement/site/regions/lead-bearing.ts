import { permitsFootway } from "./street-profile";
import { frontierLane, type FrontierPort } from "../frontier";
import { permitted } from "./avenue-reading";
import type { FrontageZone, RegionContext } from "./contracts";
import { fitsRim } from "./urban-rim";
import { publicDepths } from "./public-lead";

/** @param context - Pinned pre-parcel ground, never a proposed display.
 * @param zone - Combined exact survey. @param p - Actual public branch.
 * @returns Every affected lateral station and its support collar is
 * commissioned, dry and carries a consistent top. No inference from
 * the existence of clear endpoints, nor free long-distance walking. */
export function leadBearing(context: RegionContext, zone: FrontageZone, p: FrontierPort) {
  const lead = zone.publicLead;
  if (!lead) return true;
  const span = publicDepths(p, lead);
  if (!span || !p.lead || p.lead[0] !== span[0] || p.lead[1] !== span[1]) return false;
  const { field } = context,
    axis = p.out[0] === 0 ? 1 : 0,
    cross = axis === 0 ? 1 : 0;
  const middle = p.at[cross];
  const cut = Math.min(3, field.plan.cellSize * 0.8);
  // One read-only row on either side proves recovery of the prior join.
  // All possible changed centres lie in the old swing envelope. The road
  // geometry retains the ordinary independent near/far/solid checks.
  for (let d = span[0] - 1; d <= span[1] + 1; d++) {
    const [a, b] = frontierLane(p, d, field.plan.seed);
    if (d >= span[0] + 4 && d <= span[1] - 4 && (a !== middle || b !== middle)) return false;
    const along = p.at[axis] + d * p.out[axis];
    for (let c = middle - p.swing - 1; c <= middle + p.swing + 1; c++) {
      const x = axis === 0 ? along : c,
        z = axis === 0 ? c : along;
      if (!permitted(context, zone, x, z) || !fitsRim(zone.outline, x, z)) return false;
      const t = field.sample(x, z);
      if (t.water || t.bridge || t.excluded || !Number.isFinite(t.y) || Math.abs(t.y - p.y) > cut)
        return false;
      if (c >= a && c <= b) {
        if (!t.road || t.port !== p.id || t.y !== p.y || !permitsFootway(field, x, z)) return false;
      } else if (t.road || t.port !== undefined) return false;
    }
  }
  return true;
}
