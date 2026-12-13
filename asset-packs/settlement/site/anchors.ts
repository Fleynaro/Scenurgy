import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { requiredAccessTurn } from "./contact";
import { address, directions, itemKey, noise } from "./lattice";
import type { SiteRequest, SitePlacement } from "./model";
import type { SiteBounds } from "../builders/site/stream";
import { stockSpill } from "./footprint";
export type PreparedExtents = ReadonlyMap<string, SiteBounds>;

/** Feed fixed object constraints back into free terrain choices. The early trials
 * nominate the depth axis of an oriented foundation. Later trials fall back to
 * the inscribed square. Each search can try a different outward normal.
 * The actual rotated footprint, membership and distance still require verification.
 * @param r - Resolved stock dimensions, field references and pins.
 * @param feature - Current selection, absent for anonymous terrain.
 * @param trial - Seed-independent rotation through at least four sides.
 * @param eligible - Hard constraints in the relevant physical medium.
 * @param budget - Shared terrain work including failed probes.
 * @returns One candidate contact per pinned positive relation. Never overrides paint. */
export function contactAnchors(
  r: SiteRequest,
  feature: string | undefined,
  trial: number,
  eligible: (i: number) => boolean,
  budget: SpatialBudget,
) {
  const result = new Set<number>();
  if (!feature) return [];
  const items = new Map(r.items.map((i) => [i.id, i]));
  for (const l of r.featureLinks ?? []) {
    if (l.feature !== feature || l.kind === "apart") continue;
    budget.spend();
    const item = items.get(l.role);
    if (!item?.pin) continue;
    const [x, z] = item.pin;
    const radius = ((trial < 4 ? item.depth : Math.min(item.width, item.depth)) - 1) / 2;
    const offset = (Math.floor(4 * noise(itemKey(l.role, r.seed))) + trial) % 4;
    // An ineligible pin can be surrounded by the whole prepared reservation.
    // Scan outward to the first legal contact; final footprint distances filter
    // any nomination beyond the director's bound.
    const steps =
      l.kind === "inside" ? 0 : Math.min(r.size, l.distance + Math.max(item.width, item.depth));
    for (let step = 0; step <= steps; step++) {
      let found = false;
      for (let side = 0; side < 4; side++) {
        budget.spend();
        const [dx, dz] = directions[(offset + side) % 4] ?? [0, 1];
        const reach = step === 0 ? 0 : radius + step;
        const i = address(x + dx * reach, z + dz * reach, r.size);
        if (i < 0 || !eligible(i)) continue;
        result.add(i);
        found = true;
        break;
      }
      if (found) break;
    }
  }
  return [...result];
}

/** @param r - Stock and hard references. @param trial - One of four rotations.
 * @param protect - Consume one required cell in this trial.
 * @param extents - Metric bounds already measured for the selected offers.
 * @param feature - When supplied, emit only the physical projections required inside this patch.
 * Keep a whole orientation and a possible dry approach free while growing around
 * a fixed pin. Otherwise a patch can wrap all the way around a rectangular
 * building's inscribed square before placement tries its first real orientation. */
export function protectContacts(
  r: SiteRequest,
  trial: number,
  protect: (i: number) => void,
  extents?: PreparedExtents,
  feature?: string,
): void {
  if (!r.featureLinks?.length || trial >= 4) return;
  const roles = new Set(
    r.featureLinks
      .filter(
        (l) =>
          (l.kind === "near" || l.kind === "inside") &&
          (!feature || (l.feature === feature && l.kind === "inside")),
      )
      .map((l) => l.role),
  );
  for (const item of r.items) {
    if (!item.pin || item.support !== "land" || !roles.has(item.id)) continue;
    const exact = requiredAccessTurn(item);
    // The legacy probe chooses a rear bearing, so reverse an authored access side here.
    const offset =
      exact === undefined
        ? (Math.floor(4 * noise(itemKey(item.id, r.seed))) + trial) % 4
        : (exact + 2) % 4;
    const [dx, dz] = directions[offset] ?? [0, 1];
    const [x, z] = item.pin;
    const half = (item.depth - 1) / 2;
    for (let u = -(item.width - 1) / 2; u <= (item.width - 1) / 2; u++)
      for (let v = -half; v <= half; v++) {
        const i = address(x + dx * v + dz * u, z + dz * v - dx * u, r.size);
        if (i >= 0) protect(i);
      }
    const measured = extents?.get(item.id);
    if (measured) {
      const turn = ((offset + 2) % 4) as SitePlacement["turn"];
      const extras = stockSpill(
        { ...item, at: item.pin, turn, y: 0 },
        measured,
        r.cellSize,
        r.size,
        undefined,
        -1,
      );
      for (const i of extras ?? []) protect(i);
    }
    const approach = address(x - dx * (half + 1), z - dz * (half + 1), r.size);
    if (
      !feature &&
      approach >= 0 &&
      (item.entrance ||
        r.links.some((l) => l.kind === "connect" && (l.from === item.id || l.to === item.id)))
    )
      protect(approach);
  }
}
