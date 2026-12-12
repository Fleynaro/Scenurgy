import type { SiteCrossing, SiteRequest } from "./model";

/** @param cells - Complete mask in survey order. @param area - Finite survey area.
 * @returns Whether every station has a unique in-frame address in canonical order.
 * A sparse mask permits holes; replacing it by a box would silently fill exclusions. */
export function validMask(cells: readonly number[], area: number) {
  if (!Array.isArray(cells) || !cells.length || cells.length > area) return false;
  let previous = -1;
  for (const i of cells as readonly number[]) {
    if (!Number.isInteger(i) || i <= previous || i >= area) return false;
    previous = i;
  }
  return true;
}

/** @param request - Decoded crossing obligations, not trusted proof data.
 * @returns Whether all additional names have exactly one course and a bounded mask.
 * A distinct deck may never shadow the historical shared route name of a river.
 * Bound the extra choices like the existing sixteen local terrain selections. */
export function validReaches(request: SiteRequest) {
  const rows = request.crossings;
  if (rows === undefined) return true;
  if (!Array.isArray(rows) || !rows.length || rows.length > 16) return false;
  const taken = new Set(request.features?.map((f) => f.id));
  for (const row of rows as readonly (SiteCrossing | null)[]) {
    if (
      !row ||
      typeof row.id !== "string" ||
      !row.id ||
      row.id.length > 128 ||
      taken.has(row.id) ||
      !request.features?.some((f) => f.kind === "river" && f.id === row.river) ||
      !validMask(row.allowedCells, request.size * request.size)
    )
      return false;
    taken.add(row.id);
  }
  return true;
}

/** @param request - Validated features, in the exact order used to address plan.rivers.
 * @returns Obligations in stable course order. Extra deck names index transport only;
 * moving or adding a deck cannot consume another hydrology slot. A historical
 * feature keeps its one shared deck, even when other named decks use the same river. */
export function crossingScopes(request: SiteRequest) {
  const scopes: (SiteCrossing & { readonly ordinal: number })[] = [];
  let ordinal = 0;
  for (const feature of request.features ?? []) {
    if (feature.kind !== "river") continue;
    const river = feature.id;
    if (feature.crossing)
      scopes.push({ id: river, river, allowedCells: feature.allowedCells ?? [], ordinal });
    const reaches = request.crossings?.filter((c) => c.river === river);
    if (reaches)
      for (const reach of reaches.sort((a, b) => (a.id < b.id ? -1 : 1)))
        scopes.push({ ...reach, ordinal });
    ordinal++;
  }
  return scopes;
}
