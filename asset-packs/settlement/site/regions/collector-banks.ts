import { frontierSide, type SiteFrontier } from "../frontier";
import type { Cell } from "../model";
import { installedCollectorBanks } from "./connection-identity";
import type { BlockStreets, FrontageZone, RegionContext } from "./contracts";
import { linkChart } from "./cross-link";
import { sameLead, type PublicLead } from "./public-lead";
import { permitted } from "./avenue-reading";

/** One path names the two OUTERMOST junction centres. It is not a road
 * across the intervening river, nor permission to survey a third region. */
export interface BankPair {
  readonly river: string;
  readonly between: PublicLead;
}
const component = (n: number) => Math.floor(n / frontierSide);
const phase = (n: number) => n - component(n) * frontierSide;

/** @param input - Untrusted field at a Worker, author or recovery boundary.
 * @returns A bounded exact axial pair. Soil near each join and the
 * one-station outward throat must belong to the same two page owners.
 * Require the transverse sample stencil inside their lateral bounds.
 * Signed stations use floor, never a truncating remainder. */
export function validBank(input: unknown): input is BankPair {
  if (!input || typeof input !== "object" || Object.keys(input).length !== 2) return false;
  const raw = input as Partial<BankPair>;
  const station = (q: unknown): q is Cell =>
    Array.isArray(q) &&
    q.length === 2 &&
    [q[0], q[1]].every(
      (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && Math.abs(v) <= 2 ** 24,
    );
  const pair = (v: unknown): v is PublicLead =>
    Array.isArray(v) && v.length === 2 && station(v[0]) && station(v[1]);
  const line = raw.between;
  if (typeof raw.river !== "string" || !raw.river.length || raw.river.length > 128 || !pair(line))
    return false;
  const { axis, cross, point, distance } = linkChart(line);
  const a = point(0),
    b = point(distance);
  return (
    line[0][axis] < line[1][axis] &&
    line[0][cross] === line[1][cross] &&
    distance >= frontierSide + 1 &&
    distance <= 2 * frontierSide + 1 &&
    phase(a[axis]) === frontierSide - 1 &&
    phase(b[axis]) === 0 &&
    phase(a[cross]) >= 2 &&
    phase(a[cross]) < frontierSide - 2
  );
}

/** @param a - Issued demand. @param b - Proposed compact receipt.
 * @returns Equality including the actual named intervening water. */
export function sameBank(a?: BankPair, b?: BankPair) {
  return a && b ? a.river === b.river && sameLead(a.between, b.between) : a === b;
}

/** @param context - Locally sealed public network and station envelope.
 * @param zones - Already admitted disjoint or identical regional boxes.
 * @returns Reciprocal permission at exactly two independent scopes. An
 * absent request never alters the pre-existing dry street semantics. */
export function validBankPair(context: RegionContext, zones: readonly FrontageZone[]) {
  const members = zones.filter((z) => z.bank !== undefined);
  if (!members.length) return true;
  const { kit, grant, field } = context;
  if (
    !installedCollectorBanks(kit, grant.catalog) ||
    members.length !== 2 ||
    !Number.isSafeInteger(field.plan.cellSize * 2)
  )
    return false;
  const [first, second] = members;
  if (
    !first ||
    !second ||
    !validBank(first.bank) ||
    !validBank(second.bank) ||
    !sameBank(first.bank, second.bank)
  )
    return false;
  const { axis, cross, point, distance } = linkChart(first.bank.between);
  const [a, b] = first.min[axis] < second.min[axis] ? [first, second] : [second, first];
  if (a.end[axis] !== b.min[axis] || a.transverseLane !== b.transverseLane) return false;
  for (const zone of [a, b]) {
    if (
      !zone.collectorLane ||
      !zone.transverseLane ||
      !zone.subdivide ||
      zone.outline ||
      zone.promenade ||
      zone.crossLink
    )
      return false;
    // The opposite right cannot be supplied by an unrelated use or box.
    if (zones.some((z) => z !== zone && z.min[0] === zone.min[0] && z.min[1] === zone.min[1]))
      return false;
    for (let i = 0; i <= 2; i++)
      for (let d = -1; d <= 1; d++) {
        const cell = point(zone === a ? i : distance - i, d);
        if (!permitted(context, zone, ...cell)) return false;
      }
  }
  // No wet survey or occupancy right here: verify the named river was
  // already commissioned between the two banks on this bounded row.
  for (let i = 3; i <= distance - 3; i++) {
    const p = point(i);
    const water = field.sample(...p);
    if (
      water.water &&
      field.ports.some(
        (port) =>
          port.id === water.port &&
          port.kind === "river" &&
          port.feature === first.bank?.river &&
          port.out[cross] !== 0,
      )
    )
      return true;
  }
  return false;
}

/** @param route - One real grid member; no synthetic uncommissioned T.
 * @param axis - Longitudinal bearing of the original public road.
 * @returns The existing outer hub and one new station toward its peer. */
export function bankArm(route: BlockStreets, axis: 0 | 1) {
  const bank = route.bank;
  if (!bank) return;
  const chart = linkChart(bank.between);
  if (axis !== chart.cross) return;
  const { point, distance } = chart;
  const row = point(0)[axis];
  const index = route.rows.indexOf(row);
  if (index <= 0 || index >= route.rows.length - 1) return;
  const left = route.columns.at(-1) === point(0)[chart.axis];
  const right = route.columns[0] === point(distance)[chart.axis];
  if (left === right) return;
  const sign: 1 | -1 = left ? 1 : -1;
  const at = (i: number, d = 0) => point(left ? i : distance - i, d);
  return {
    row,
    index,
    sign,
    at,
    tip: at(1)[chart.axis],
    j: left ? route.columns.length - 1 : 0,
  } as const;
}

/** @param field - Verified layout before applying proposed lot grading.
 * @param route - Matching outermost T selected by this district.
 * @returns Full dry untouched collar at each side, or no measurement. The
 * centre station alone does not establish the supporting quad, nor can a
 * building's future pad flatten a deficient river bank. */
export function dryArm(field: SiteFrontier, route: BlockStreets) {
  const p = field.ports.find((q) => q.id === route.port && q.kind === "road");
  if (!p) return;
  const arm = bankArm(route, p.out[0] === 0 ? 1 : 0);
  if (!arm) return;
  const cells: Cell[] = [];
  for (let i = 0; i <= 2; i++)
    for (let d = -1; d <= 1; d++) {
      const cell = arm.at(i, d);
      const raw = field.sample(...cell);
      if (
        raw.water ||
        raw.excluded ||
        raw.bridge ||
        raw.road ||
        raw.port !== undefined ||
        raw.y !== p.y ||
        (i > 0 && (raw.rock > 0 || raw.vegetation > 0))
      )
        return;
      cells.push(cell);
    }
  return { ...arm, p, cells };
}

/** @param routes - Bound block receipts from the independently recovered field.
 * @returns Only the actual pages owning the terminal and its mated arm.
 * No distance-dependent work over the unowned gap. */
export function bankPages(routes: readonly BlockStreets[]) {
  const pages = new Map<string, Cell>();
  for (const route of routes)
    if (route.bank) {
      const { cross } = linkChart(route.bank.between);
      const arm = bankArm(route, cross);
      if (!arm) return;
      for (const at of [arm.at(0), arm.at(1)]) {
        const p: Cell = [component(at[0]), component(at[1])];
        pages.set(p.join(":"), p);
      }
    }
  return pages;
}
