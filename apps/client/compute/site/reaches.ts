import { parseLocalId } from "@scenurgy/contracts";
import { observeRiverSpans, siteFeatureKinds, validSiteMask } from "@scenurgy/settlement-pack";
import type { SitePlan, SiteRequest } from "@scenurgy/settlement-pack";
import { record } from "./wire";

/** @param v - Candidate packet without authority. @param size - Admitted survey side.
 * @param links - Structurally bounded route calls. @returns Whether the compact
 * transport names exactly one declared river and one finite mask per extra deck.
 * Historical requests use no new field. A local name may not shadow a feature. */
export function reachPacket(v: Record<string, unknown>, size: number, links: readonly unknown[]) {
  const decks = v.crossings;
  if (decks === undefined) return true;
  if (
    !Array.isArray(decks) ||
    !decks.length ||
    decks.length > 16 ||
    !Array.isArray(v.features) ||
    !v.features.length ||
    v.features.length > 16
  )
    return false;
  const taken = new Set<string>(),
    rivers = new Set<string>(),
    routes = new Set<string>();
  const mask = (cells: unknown) => Array.isArray(cells) && validSiteMask(cells, size * size);
  try {
    for (const feature of v.features as readonly unknown[]) {
      if (
        !record(feature) ||
        !siteFeatureKinds.some((k) => k === feature.kind) ||
        (feature.allowedCells !== undefined && !mask(feature.allowedCells))
      )
        return false;
      const id = parseLocalId(feature.id, "");
      if (taken.has(id)) return false;
      taken.add(id);
      if (feature.kind === "river") rivers.add(id);
      if (feature.crossing !== undefined) {
        if (!rivers.has(id) || feature.crossing !== true || !feature.allowedCells) return false;
        routes.add(id);
      }
    }
    for (const deck of decks as readonly unknown[]) {
      if (
        !record(deck) ||
        Object.keys(deck).length !== 3 ||
        !mask(deck.allowedCells) ||
        typeof deck.river !== "string" ||
        !rivers.has(deck.river)
      )
        return false;
      const id = parseLocalId(deck.id, "");
      if (taken.has(id)) return false;
      taken.add(id);
      routes.add(id);
    }
    return links.every(
      (l) =>
        record(l) &&
        (l.via === undefined ||
          (l.kind === "connect" &&
            l.distance === 1 &&
            l.from !== l.to &&
            typeof l.via === "string" &&
            routes.has(l.via))),
    );
  } catch {
    return false;
  }
}

/** @param request - Exact caller-owned source, never the worker's idea of the request.
 * @param plan - Structurally bounded candidate. @returns Whether every compact key
 * corresponds to its own supported span and users. A named reply without its source
 * is unusable. Full stock geometry and owner verification is still required. */
export function pairedReaches(request: SiteRequest | undefined, plan: SitePlan) {
  const rows = plan.crossings;
  if (!request?.crossings) return rows === undefined;
  const n = request.size;
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 19 ||
    n !== plan.size ||
    !rows.every((row) => record(row) && Object.keys(row).length === 4) ||
    !plan.rivers.every((path) =>
      path.every((cell) => cell.every((x) => Number.isInteger(x) && x >= 0 && x < n)),
    )
  )
    return false;
  return observeRiverSpans(request, plan) !== undefined;
}
