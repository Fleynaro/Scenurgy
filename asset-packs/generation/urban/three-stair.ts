import type { ResolveRequest } from "../contracts";
import { design } from "../resolver/regional-stock";
import type { Parcel } from "./frontage";
import { panelCourt } from "./panel";
import type { Kind } from "./pockets";

/** @param lot - Retained ordinary address after other leases have first refusal.
 * @param r - Automatic primary housing request, not a second draw.
 * @param seed - Drawing seed for the unchanged court planner.
 * @param step - Common raised slab level in metres.
 * @returns A denser stair rhythm only if the whole private building and its
 * three legal approaches fit in the original lease. Do not silently shorten
 * a long bar, claim a street entrance, or reinterpret the user's own pins. */
export function threeStairOffer(lot: Parcel, r: ResolveRequest, seed: number, step: number): Kind | undefined {
  const c = r.context;
  if (r.providerId !== "russia.khrushchyovka" || r.classId !== "apartment" ||
      r.id !== lot.id || r.frontage !== "private" || c?.region !== "russia" ||
      (c.era !== undefined && c.era !== "modern") || (c.urbanDetail ?? 1) <= 0 ||
      (c.density ?? 0.9) <= 0.53 || (c.industry ?? 0) >= 0.45 ||
      lot.bench || lot.bank || lot.green || lot.estateGarden || lot.ribbon || lot.village ||
      Object.keys(r.params ?? {}).some(k => k !== "floors") ||
      r.maxWidth !== lot.width || r.maxDepth !== lot.depth ||
      lot.width < 28 || lot.pavingWidth < 28 || lot.depth < 19) return;

  const apron = lot.verge + lot.kerbReach;
  if (apron < 2.5 || apron > 7 || lot.depth + apron > 45 || lot.pavingWidth > 60) return;
  const p = design(r, "walk-up");
  if (p.sections !== 2 || p.bays !== 2) return;
  // One apartment bay each side of the stair. Drainage and eaves retain
  // 80 cm at both ends. Keep the old, broader rhythm if the new footprint
  // would forfeit more than a 2 m planted shoulder per side.
  const coreWidth = 2.8;
  const bayWidth = Math.min(3.7, Math.floor(((lot.width - 1.6) / 3 - coreWidth) * 10 + 1e-8) / 20);
  const oldSpan = 2 * (coreWidth + 4 * Number(p.bayWidth));
  if (bayWidth < 2.9 || oldSpan - 3 * (coreWidth + 2 * bayWidth) > 4) return;

  // Compact brick porches and open cantilevers, the broad concrete visor
  // of a panel row, or a later reclad landing with enclosed upper bays.
  // A pitched eave drains outside. Flat-roof stock uses an internal drain.
  const renewed = p.finish === "plaster", brick = p.finish === "brick";
  const params = {
    ...r.params, sections: 3, bays: 1, coreWidth, bayWidth, offset: 0,
    canopyWidth: brick ? 2.06 : renewed ? 2.24 : 2.38,
    canopyDepth: brick ? 1.32 : renewed ? 1.74 : 1.52,
    canopySlope: p.roof === "gable" ? 6 : 3,
    pipes: p.roof === "gable" ? 1 : 0, ventilation: renewed ? 0.5 : 0.84,
    frontRate: renewed ? 0.78 : brick ? 0.36 : 0.52,
    rearRate: brick ? 0.77 : 0.94,
    projection: brick ? 0.78 : renewed ? 1.1 : 0.94,
    solidGuard: brick ? 0.34 : 0.8,
    enclosure: Math.round(100 * (renewed ? Math.max(0.7, Number(p.enclosure)) :
      brick ? 0.52 * Number(p.enclosure) : Number(p.enclosure))) / 100,
  };
  if (!panelCourt(lot, { ...r, params }, seed, step)) return;
  return { classId: r.classId, providerId: r.providerId, params };
}
