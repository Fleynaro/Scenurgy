import { linkChart } from "./cross-link";
import { promenadeGraph } from "./promenade-network";
import { clipCollectors } from "./rim-search";
import { freezeData } from "@scenurgy/contracts";
import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { frontierSide, type FrontierPort } from "../frontier";
import { itemKey, noise } from "../lattice";
import { infillBands, infillDemand } from "./infill";
import { needsAvenue } from "./avenue-reading";
import type { SitePlan } from "../model";
import type { DistrictFit } from "./dense-proof";
import { subdivisionBands } from "./urban-pairs";
import type { DistrictNetwork } from "./avenues";
import { blockDomains, blockSeparation, readBlockStreets } from "./block-streets";
import { regionIssue, type BlockStreets, type FrontageZone, type RegionContext } from "./contracts";
import { planDistricts } from "./index";

/** A soft preference, not a grid of fixed buildings. A larger cell covers
 * more metres; fewer are then needed for a neighbourhood block. Bias lines
 * towards signed page boundaries to leave room for actual stock footprints.
 * Salt by global line address so a different visit order cannot move them. */
function bands(lo: number, hi: number, pitch: number, salt: number): number[] {
  const spacing = Math.min(frontierSide * 2, Math.max(frontierSide, Math.round(54 / pitch)));
  const lines: number[] = [];
  for (let k = Math.ceil((lo + 1) / spacing); k * spacing <= hi - 2; k++) {
    const base = k * spacing;
    const offset = Math.floor(noise(salt ^ Math.imul(k, 0x45d9f3b)) * 3) - 1;
    lines.push(Math.max(lo + 1, Math.min(hi - 2, base + offset)));
  }
  return lines;
}

function grid(
  context: RegionContext,
  zone: FrontageZone,
  port: FrontierPort,
  trial: number,
  tight: boolean,
): BlockStreets | undefined {
  // The two anchors are hard: never replace them by a convenient lattice.
  if (zone.promenade) return promenadeGraph(zone, port);
  const { cellSize, seed } = context.field.plan;
  const axis = port.out[0] === 0 ? 1 : 0,
    cross = axis === 0 ? 1 : 0;
  const skew = itemKey(port.id, seed ^ Math.imul(trial, 0x9e3779b9));
  // Spend at most the same three trials. If neither side of an owner page
  // works (wet station or conflicting grant), the ordinary chart still gets
  // a chance. Every line must pass the unchanged physical street reader.
  const lines = (direction: 0 | 1, salt: number) =>
    zone.subdivide && trial < 2
      ? subdivisionBands(zone.min[direction], zone.end[direction], trial ^ direction)
      : tight && trial < 2
        ? infillBands(zone.min[direction], zone.end[direction], trial === 0 ? 0 : -1)
        : bands(zone.min[direction], zone.end[direction], cellSize, salt);
  let rows = lines(axis, skew);
  if (zone.bank) {
    const chart = linkChart(zone.bank.between),
      row = chart.point(0)[axis];
    const first = rows[0],
      last = rows.at(-1);
    // The Director pins an actual outlet, not a new field of intersections.
    // Keep both terminal returns and all compatible trial rows fixed.
    if (
      chart.cross !== axis ||
      first === undefined ||
      last === undefined ||
      row - first < blockSeparation ||
      last - row < blockSeparation
    )
      return;
    rows = rows.filter((t) => Math.abs(t - row) >= blockSeparation);
    rows.push(row);
    rows.sort((a, b) => a - b);
  }
  const columns = lines(cross, skew ^ 0x62e2b6a5).filter(
    (c) => Math.abs(c - port.at[cross]) >= port.swing + blockSeparation,
  );
  if (rows.length < 2 || columns.length < 2) return;
  const candidate: BlockStreets = {
    zone: zone.id,
    ...(zone.subdivide && { subdivide: true as const }),
    port: port.id,
    ...(zone.bank && { bank: zone.bank }),
    ...(zone.publicLead && { publicLead: zone.publicLead }),
    rows,
    columns,
    ...(zone.collectorLane !== undefined && { collectorLane: zone.collectorLane }),
    ...(zone.transverseLane !== undefined && { transverseLane: zone.transverseLane }),
  };
  return zone.outline ? clipCollectors(context, zone, port, candidate) : candidate;
}

/** @param context - Already linked signed site implementation.
 * @param zones - Original service groups. @param budget - One account for
 * the base street and all subsequent attempts from newly measured feeders.
 * @param audit - When subdividing, meter every affected signed page in this exact graph.
 * @returns A candidate on a proved shortfall or explicit street commission. The
 * weaker ordinary solve remains free to commission a different dry mouth. */
export function tryBlockStreets(
  context: RegionContext,
  zones: readonly FrontageZone[],
  budget: SpatialBudget,
  audit?: (plan: SitePlan) => DistrictFit,
): DistrictNetwork | undefined {
  if (regionIssue(context, zones)) return;
  const { field } = context;
  const selected: BlockStreets[] = [];
  const sectors = blockDomains(zones);
  const pressure = infillDemand(context, zones);
  let area = 0,
    leadCharge = 0;
  for (const zone of sectors) {
    const cells = (zone.end[0] - zone.min[0]) * (zone.end[1] - zone.min[1]);
    // A projected outlet has its own transverse proof on every trial and
    // on both whole-graph reads. Max swing = 2 plus one collar each side.
    const lead = zone.publicLead;
    const work = lead
      ? 7 * (3 + Math.abs(lead[0][0] - lead[1][0]) + Math.abs(lead[0][1] - lead[1][1]))
      : 0;
    area += cells;
    leadCharge += work;
    // Both grants pay for their share of the three-station survey on
    // both complete reads. The nominal lead account remains unchanged.
    if (zone.bank) leadCharge += 32;
    if (zone.crossLink) {
      const [a, b] = zone.crossLink;
      leadCharge += 3 * (1 + Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]));
    }
    budget.spend(cells);
    if (
      !zone.promenade &&
      !zone.outline &&
      !zone.subdivide &&
      zone.collectorLane === undefined &&
      !needsAvenue(field, zone)
    )
      continue;
    // An existing road must actually enter this volume. A distant parallel
    // street on another side of the survey grants no construction right.
    const ports = field.ports.filter((p) => {
      if (p.kind !== "road") return false;
      const axis = p.out[0] === 0 ? 1 : 0,
        cross = axis === 0 ? 1 : 0;
      return (
        (p.out[axis] > 0 ? zone.min[axis] > p.at[axis] : zone.end[axis] <= p.at[axis]) &&
        p.at[cross] >= zone.min[cross] &&
        p.at[cross] < zone.end[cross]
      );
    });
    let route: BlockStreets | undefined;
    for (let attempt = 0; attempt < (zone.promenade ? 1 : 3) && !route; attempt++) {
      for (const p of ports) {
        // An unsuccessful clipped survey still visited up to the entire
        // rectangle. Precharge every trial, including early exclusions.
        if (zone.outline) budget.spend(cells * 3);
        const candidate = grid(context, zone, p, attempt, pressure.has(zone.id));
        if (!candidate) continue;
        budget.spend(cells * 3 + work + (zone.bank ? 32 : 0));
        if (readBlockStreets(context, zones, [candidate])) {
          route = candidate;
          break;
        }
      }
    }
    if (!route) return;
    selected.push(route);
  }
  if (!selected.length) return;
  budget.spend(area * 3 + leadCharge);
  const next = readBlockStreets(context, zones, selected);
  if (!next) return;
  context.decisions?.record("route_alternative");
  const result = planDistricts(
    { ...context, field: next },
    zones,
    undefined,
    audit ? (plots) => audit({ ...next.plan, districts: plots }) : undefined,
  );
  if (result.kind !== "Planned") return result.reason === "NoFrontage" ? undefined : result;
  budget.spend(area * 3 + leadCharge);
  if (!readBlockStreets(context, zones, selected, result.plots)) return;
  return { ...result, blockStreets: freezeData(selected) };
}
