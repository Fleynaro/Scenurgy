import type { SitePlacement } from "../model";
import { frontierSide } from "../frontier";
import { parcelCells } from "../parcel";
import { installedParcelInfill } from "./connection-identity";
import type { FrontageZone, RegionContext } from "./contracts";
import { serves } from "./plots";

/** @param context - Receiver-selected stock, never area claims from a packet.
 * @param zones - Already admitted services in non-overlapping or identical bounds.
 * @returns Obligations with high minimum land pressure. This is a candidate
 * ordering hint, never a count certificate. The smallest eligible orientation
 * includes both shoulders on each axis: the one-station grading apron is
 * exclusive even when two owners would merely share a street edge. */
export function infillDemand(context: RegionContext, zones: readonly FrontageZone[]) {
  const tight = new Set<string>();
  const { kit, field, grant } = context;
  if (!installedParcelInfill(kit, grant.catalog)) return tight;
  const demand = new Map<string, { ids: string[]; area: number; occupied: number }>();
  for (const zone of zones) {
    let smallest = Infinity;
    for (const row of kit.stock.rows) {
      if (!serves(context, zone, row)) continue;
      const lo = Math.max(row.parcel?.minFloors ?? 1, zone.floors?.[0] ?? row.floors);
      const hi = Math.min(row.maxFloors, zone.floors?.[1] ?? row.floors);
      if (lo > hi) continue;
      const { width, depth } = parcelCells(row, field.plan.cellSize);
      if (width + 2 > frontierSide || depth + 2 > frontierSide) continue;
      smallest = Math.min(smallest, (width + 2) * (depth + 2));
    }
    if (!Number.isFinite(smallest)) continue;
    const key = [...zone.min, ...zone.end].join(":");
    const group = demand.get(key) ?? {
      ids: [],
      area: (zone.end[0] - zone.min[0]) * (zone.end[1] - zone.min[1]),
      occupied: 0,
    };
    group.ids.push(zone.id);
    group.occupied += smallest * zone.count[0];
    demand.set(key, group);
  }
  // Once even the optimistic hard minimum spends a third of the available
  // stations, an out-of-phase road can bisect too many usable owner pages.
  // At lower demand leave the normal metre-based, irregular blocks intact.
  for (const group of demand.values())
    if (3 * group.occupied >= group.area) for (const id of group.ids) tight.add(id);
  return tight;
}

/** @param lo - Inclusive lower signed station. @param hi - Exclusive upper bound.
 * @param phase - First or last edge of a page. @returns Exact street stations
 * with an internal one-station shoulder on both sides. Ceiling division, not
 * truncation, preserves the same page phase west and east of the origin. */
export function infillBands(lo: number, hi: number, phase: 0 | -1): number[] {
  const lines: number[] = [];
  const first = Math.ceil((lo + 1 - phase) / frontierSide) * frontierSide + phase;
  for (let p = first; p <= hi - 2; p += frontierSide) lines.push(p);
  return lines;
}

/** @param item - Oriented, odd-width measured lot in signed stations.
 * @returns Whether any point of its grading apron lies on another page.
 * A quarter turn swaps the half spans. Half of the positive odd size,
 * rounded up, is the first shoulder station on either side of the pivot. */
export function spillsApron(item: SitePlacement): boolean {
  const [x, z] = item.at,
    hx = ((item.turn % 2 ? item.depth : item.width) + 1) / 2,
    hz = ((item.turn % 2 ? item.width : item.depth) + 1) / 2;
  return (
    Math.floor((x - hx) / frontierSide) !== Math.floor((x + hx) / frontierSide) ||
    Math.floor((z - hz) / frontierSide) !== Math.floor((z + hz) / frontierSide)
  );
}
