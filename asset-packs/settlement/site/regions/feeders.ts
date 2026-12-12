import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { address, cell, directions } from "../lattice";
import type { Cell, SitePlan, SiteRequest } from "../model";
import { readPaint, requiresCover } from "../terrain";
import { roadRise } from "../road-profile";
import { frontierLane, frontierSide, type FrontierPort, type SiteFrontier } from "../frontier";
import { parcelCells } from "../parcel";
import { districtBlock, fitsDistrictFootprint, serves } from "./plots";
import {
  containsStation,
  type DryFeeder,
  type FrontageZone,
  type RegionContext,
} from "./contracts";

/** A demand left without even one dry lane in its signed band.
 * The author chooses the district, never an exact connector alignment. */
interface Outlet {
  readonly out: Cell;
  readonly first: number;
  readonly end: number;
  readonly zones: readonly FrontageZone[];
}

interface MouthOptions {
  readonly mouth: Outlet;
  readonly routes: readonly DryFeeder[];
}

/** @param zone - One unchanged district demand. @param out - Survey side.
 * @param n - Closed survey size in stations. @returns Its half-open lateral rim band. */
function outletFor(zone: FrontageZone, out: Cell, n: number): Outlet {
  const lateral = out[0] === 0 ? 0 : 1;
  return {
    out,
    first: Math.max(1, zone.min[lateral]),
    end: Math.min(n - 1, zone.end[lateral]),
    zones: [zone],
  };
}

/** The existing retained reader admits at most four separately verified arms. */
const armLimit = 4;

/** Project from the verified terrain. Bands that can share one mouth keep
 * their common range; disjoint bands need independent arms. */
function needs(
  field: SiteFrontier,
  zones: readonly FrontageZone[],
  budget: SpatialBudget,
  shortfall: ReadonlyMap<string, number> | undefined,
) {
  const n = field.plan.size;
  const missing = new Map<Cell, Outlet[]>();
  for (const zone of zones) {
    const [x, z] = zone.min,
      [right, bottom] = zone.end;
    budget.spend((right - x) * (bottom - z));
    // A visible road need not leave enough measured places to build. Only
    // the parcel scan of this *same* field can say its capacity falls short.
    // Retain the full area charge even when this duplicate scan is skipped.
    if (!shortfall?.has(zone.id)) {
      let served = false;
      for (let j = z; !served && j < bottom; j++)
        for (let i = x; i < right; i++)
          if (field.sample(i, j).road) {
            served = true;
            break;
          }
      if (served) continue;
    }
    const out =
      right <= 0
        ? directions[3]
        : x >= n
          ? directions[1]
          : bottom <= 0
            ? directions[2]
            : directions[0];
    const mouth = outletFor(zone, out, n);
    if (mouth.first >= mouth.end) return [];
    const ranges = missing.get(out) ?? [];
    ranges.push(mouth);
    missing.set(out, ranges);
  }

  const outlets: Outlet[] = [];
  for (const side of directions) {
    const ranges = missing.get(side);
    if (!ranges) continue;
    budget.spend(ranges.length);
    // Earliest ending range owns the first group. Each subsequent range
    // that includes its last station can use that same mouth, and every
    // later range that misses it needs another. Preserve the full
    // intersection so the physical search can choose any eligible centre.
    ranges.sort((a, b) => a.end - b.end || a.first - b.first);
    let shared: Outlet | undefined;
    for (const range of ranges) {
      if (shared && range.first < shared.end) {
        shared = {
          ...shared,
          first: Math.max(shared.first, range.first),
          zones: [...shared.zones, ...range.zones],
        };
        continue;
      }
      if (shared) outlets.push(shared);
      shared = range;
    }
    if (shared) outlets.push(shared);
    if (outlets.length > armLimit) throw budget.exhausted;
  }
  return outlets;
}

function interior(i: number, n: number) {
  const [x, z] = cell(i, n);
  return x > 0 && z > 0 && x < n - 1 && z < n - 1;
}

/** A single multi-source wave grows from actual dry local circulation,
 * never from a proposed signed plot. Heights, all hard controls and occupied
 * station centres are immutable. The independent final verifier also measures
 * every constructor spill and the contacts at all incidental junctions. */
function wave(request: SiteRequest, plan: SitePlan, budget: SpatialBudget) {
  const { size: n, tiles } = plan;
  const paint = readPaint(request);
  if (typeof paint === "string") return;
  const rise = roadRise(plan.cellSize, false, false);
  const occupied = new Uint8Array(tiles.length);
  for (const region of plan.patches ?? []) for (const i of region.cells) occupied[i] = 1;
  for (const p of plan.placed) {
    if (p.bay) continue;
    const hx = ((p.turn % 2 ? p.depth : p.width) - 1) / 2,
      hz = ((p.turn % 2 ? p.width : p.depth) - 1) / 2;
    const [x, z] = p.at;
    for (let v = z - hz; v <= z + hz; v++)
      for (let u = x - hx; u <= x + hx; u++) occupied[v * n + u] = 1;
  }
  const previous = new Int16Array(tiles.length).fill(-1);
  const queue: number[] = [];
  const neighbours = (i: number) => {
    const [x, z] = cell(i, n);
    return directions.map(([dx, dz]) => address(x + dx, z + dz, n));
  };
  const suitable = (i: number, from: number) => {
    const tile = tiles[i],
      a = tiles[from],
      p = paint[i];
    if (
      !tile ||
      !a ||
      !p ||
      tile.road ||
      tile.water ||
      tile.excluded ||
      occupied[i] ||
      p.road !== undefined ||
      requiresCover(p) ||
      Math.abs(tile.y - a.y) > rise
    )
      return false;
    // A new spur is not permission to install a second bridge bearing or a
    // shortcut across a wet assembly. Grade against all adjacent dry roads.
    return neighbours(i).every((j) => {
      const b = tiles[j];
      return !b?.road || (!b.water && Math.abs(tile.y - b.y) <= rise);
    });
  };
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (
      t?.road &&
      !t.water &&
      interior(i, n) &&
      neighbours(i).some((j) => tiles[j]?.road && !tiles[j]?.water)
    ) {
      previous[i] = i;
      queue.push(i);
    }
  }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k] ?? -1;
    budget.spend(4);
    for (const j of neighbours(i)) {
      if (previous[j] !== -1 || !interior(j, n) || !suitable(j, i)) continue;
      previous[j] = i;
      queue.push(j);
    }
  }
  return (demand: Outlet) => {
    const {
      out: [dx, dz],
      first,
      end,
    } = demand;
    const choices: DryFeeder[] = [];
    for (let cross = first; cross < end; cross++) {
      const x = dx === 0 ? cross : dx > 0 ? n - 1 : 0,
        z = dz === 0 ? cross : dz > 0 ? n - 1 : 0;
      const rim = address(x, z, n),
        inside = address(x - dx, z - dz, n);
      if (
        previous[inside] === -1 ||
        !suitable(rim, inside) ||
        neighbours(rim).some((j) => j !== inside && tiles[j]?.road)
      )
        continue;
      const path = [rim];
      let node = inside;
      for (;;) {
        budget.spend();
        path.push(node);
        const prior = previous[node];
        if (prior === undefined || prior < 0) throw Error("Broken survey path");
        if (node === prior) break;
        node = prior;
      }
      choices.push({ port: ["road", x, z, dx, dz].join(":"), cells: path.reverse() });
    }
    // Stable shortest walks first. The order never depends on frontages[] order.
    return choices.sort((a, b) => a.cells.length - b.cells.length);
  };
}

/** A road can exist yet never leave enough single-page bearings for the
 * installed purpose. Rank its hypothetical lots without cooking any stock.
 * Future peer mouths may reduce the lane swing, so try each allowed swing
 * and use the result only as a hint, never to exclude a combination. */
function likelyCapacity(
  context: RegionContext,
  { out, zones }: Outlet,
  feeder: DryFeeder,
  spend: () => void,
  shortfall: ReadonlyMap<string, number> | undefined,
): number {
  const { plan, ports } = context.field;
  const n = plan.size;
  const end = feeder.cells.at(-1);
  if (end === undefined) return 2;
  const at = cell(end, n);
  const axial = out[0] ? 0 : 1,
    lateral = out[0] ? 1 : 0;
  const maxSwing = ports.reduce(
    (swing, p) =>
      p.out[0] === out[0] && p.out[1] === out[1]
        ? Math.min(swing, Math.max(0, Math.floor((Math.abs(at[lateral] - p.at[lateral]) - 2) / 2)))
        : swing,
    Math.min(2, at[lateral], n - 1 - at[lateral]),
  );
  let confidence = 0;
  for (const zone of zones) {
    const minimum = shortfall?.get(zone.id) ?? zone.count[0];
    const shapes = context.kit.stock.rows.flatMap((row) => {
      spend();
      if (!serves(context, zone, row)) return [];
      const hi = Math.min(row.maxFloors, zone.floors?.[1] ?? row.floors);
      const lo = Math.max(row.parcel?.minFloors ?? 1, zone.floors?.[0] ?? row.floors);
      const shape = parcelCells(row, plan.cellSize);
      return hi >= lo && shape.width <= frontierSide - 2 && shape.depth <= frontierSide - 2
        ? [shape]
        : [];
    });
    if (!shapes.length) return 2;
    const distance = (i: number) => (i - at[axial]) * out[axial];
    const a = distance(zone.min[axial]),
      b = distance(zone.end[axial] - 1);
    let supported = false;
    for (let swing = maxSwing; swing >= 0; swing--) {
      const port: FrontierPort = { kind: "road", id: feeder.port, at, out, y: 0, swing };
      const blocks = new Set<string>();
      const shared = new Map<number, readonly [number, number]>();
      const lane = (i: number) => {
        let line = shared.get(i);
        if (line === undefined) {
          spend();
          line = frontierLane(port, i, plan.seed);
          shared.set(i, line);
        }
        return line;
      };
      for (let along = Math.max(1, Math.min(a, b)); along <= Math.max(a, b); along++) {
        spend();
        const [lo, hi] = lane(along);
        for (let across = lo; across <= hi; across++) {
          const axis = at[axial] + along * out[axial];
          const front: Cell = axial === 0 ? [axis, across] : [across, axis];
          if (!containsStation(zone, ...front)) continue;
          for (const { width, depth } of shapes) {
            const d = (depth + 1) / 2;
            for (const turn of [0, 1, 2, 3] as const) {
              spend();
              const [dx, dz] = directions[turn];
              const centre: Cell = [front[0] - d * dx, front[1] - d * dz];
              if (!fitsDistrictFootprint(zone, n, { at: centre, turn, width, depth })) continue;
              const extents: Cell =
                turn % 2 ? [(depth - 1) / 2, (width - 1) / 2] : [(width - 1) / 2, (depth - 1) / 2];
              const a = distance(centre[axial]) - extents[axial];
              const b = distance(centre[axial]) + extents[axial];
              let overlaps = false;
              for (let i = a; i <= b; i++) {
                spend();
                const [left, right] = lane(i);
                if (
                  left <= centre[lateral] + extents[lateral] &&
                  right >= centre[lateral] - extents[lateral]
                ) {
                  overlaps = true;
                  break;
                }
              }
              if (!overlaps) blocks.add(districtBlock(centre));
            }
          }
        }
        if (blocks.size >= minimum) break;
      }
      if (blocks.size >= minimum) {
        supported = true;
        if (swing < maxSwing) confidence = 1;
        break;
      }
    }
    if (!supported) return 2;
  }
  return confidence;
}

function entry<T>(items: readonly T[], i: number): T {
  const value = items[i];
  if (value === undefined) throw RangeError("Missing approach search entry");
  return value;
}

/** Stable sums of candidate ranks, not nested-provider order. On a fixed
 * eight-layout allowance each arm can advance before one suffix monopolizes
 * the budget. The caller still pays for each real selected layout. */
function* fairRanks(groups: readonly (readonly DryFeeder[])[], budget: SpatialBudget) {
  const ranks = new Array<number>(groups.length).fill(0);
  const maxima = new Array<number>(groups.length + 1).fill(0);
  for (let i = groups.length - 1; i >= 0; i--)
    maxima[i] = entry(maxima, i + 1) + entry(groups, i).length - 1;
  function* at(depth: number, remaining: number): Generator<readonly number[]> {
    const group = groups[depth];
    if (!group) {
      yield ranks;
      return;
    }
    const end = Math.min(remaining, group.length - 1);
    for (let i = Math.max(0, remaining - entry(maxima, depth + 1)); i <= end; i++) {
      budget.spend();
      ranks[depth] = i;
      yield* at(depth + 1, remaining - i);
    }
  }
  for (let total = 0; total <= entry(maxima, 0); total++) yield* at(0, total);
}

/** @param grouped - Geometrically overlapping bands whose common range has
 * no legal path. @param n - Retained survey size in stations.
 * @param read - Already built wave with hard rim and existing port checks.
 * @param budget - The same account as ordinary grouping and route search.
 * @returns Smaller reachable groups, or no plan when even one band is closed.
 * Keep the original parcel regions. Only the proposed mouth choices change.
 * The earliest-ending order from needs() is retained; disjoint reachable
 * choices split one group, not an unbounded search over all partitions. */
function splitClosedMouth(
  grouped: Outlet,
  n: number,
  read: (mouth: Outlet) => readonly DryFeeder[],
  budget: SpatialBudget,
): readonly MouthOptions[] | undefined {
  const bands = grouped.zones.map((zone) => outletFor(zone, grouped.out, n));
  const lateral = grouped.out[0] === 0 ? 0 : 1;
  // Widen discovery only to the union envelope. A gap is not a permission:
  // every route emitted below must belong to every band of its new group.
  const available = read({
    ...grouped,
    first: Math.min(...bands.map((b) => b.first)),
    end: Math.max(...bands.map((b) => b.end)),
  }).map((route) => {
    budget.spend();
    return { route, at: cell(entry(route.cells, route.cells.length - 1), n)[lateral] };
  });
  type Candidate = (typeof available)[number];
  const inBand = (range: Outlet, choices: readonly Candidate[]) => {
    budget.spend(choices.length);
    return choices.filter(({ at }) => at >= range.first && at < range.end);
  };
  const result: MouthOptions[] = [];
  let current: { readonly mouth: Outlet; readonly candidates: readonly Candidate[] } | undefined;
  for (const band of bands) {
    if (current) {
      const shared = inBand(band, current.candidates);
      if (shared.length) {
        current = {
          mouth: {
            out: band.out,
            first: Math.max(current.mouth.first, band.first),
            end: Math.min(current.mouth.end, band.end),
            zones: [...current.mouth.zones, ...band.zones],
          },
          candidates: shared,
        };
        continue;
      }
      result.push({ mouth: current.mouth, routes: current.candidates.map((p) => p.route) });
    }
    const single = inBand(band, available);
    if (!single.length) return;
    current = { mouth: band, candidates: single };
  }
  if (current)
    result.push({ mouth: current.mouth, routes: current.candidates.map((p) => p.route) });
  return result;
}

/** Exact feedback from the parcel search on the most recently emitted field.
 * A geometry/authority refusal, a heuristic score or an exhausted account
 * must not grant a new group of approaches. */
type MeasuredShortage = readonly string[] | undefined;

/** @param original - Ordered demands and routes from the original shared mouth.
 * @param separated - Member with too few fit-capable pages on that field.
 * @param n - Original survey side. @returns A separate band for that member
 * and the still-shared range of the others. Their full zoning boxes are unchanged. */
function separateBand(original: Outlet, separated: FrontageZone, n: number) {
  const rest = original.zones.filter((zone) => zone !== separated);
  const bands = rest.map((zone) => outletFor(zone, original.out, n));
  return [
    outletFor(separated, original.out, n),
    {
      ...original,
      zones: rest,
      first: Math.max(...bands.map((b) => b.first)),
      end: Math.min(...bands.map((b) => b.end)),
    },
  ] as const;
}

/**
 * @param request - Unmodified author demand, never a set of synthetic road marks.
 * @param field - First verified, uncommitted local witness.
 * @param budget - One cancellation and work charge across all alternatives.
 * @param context - Optional trusted parcel hints for the ordinary joint search.
 * @param shortfall - Bound from the original street scan; not a geometric grant.
 * @param branches - Exact current feeder edition, including reachable splits
 * and shared predecessor trunks. The earlier disjoint path is kept intact.
 * @returns Detached candidate layouts only. The caller must validate the
 * physical network and solve the complete set of signed goals anew. Send only
 * zone keys with an observed footprint shortfall after classified NoFrontage
 * to resume a reachable shared band with more than one mouth. Nothing from a
 * failed branch is written to the original survey or to a World.
 */
export function* feederTrials(
  request: SiteRequest,
  field: SiteFrontier,
  budget: SpatialBudget,
  context?: RegionContext,
  shortfall?: ReadonlyMap<string, number>,
  branches = false,
): Generator<SitePlan, void, MeasuredShortage> {
  const nominal = needs(field, request.frontages ?? [], budget, shortfall);
  if (!nominal.length) return;
  const find = wave(request, field.plan, budget);
  if (!find) return;
  const read = (mouth: Outlet, protect = nominal.length > 1 || !!shortfall?.size) => {
    const group = find(mouth);
    if (!context || !protect) return group;
    const [dx, dz] = mouth.out;
    const lateral = dx === 0 ? 0 : 1;
    const peers = field.ports.filter((p) => p.out[0] === dx && p.out[1] === dz && p.swing > 0);
    // A new arm may narrow its own corridor but never an already committed
    // road/river envelope. The independent reader owns the identical
    // whole-port comparison, including identities and elevations.
    return group.filter((arm) => {
      const cross = cell(entry(arm.cells, arm.cells.length - 1), field.plan.size)[lateral];
      budget.spend(peers.length);
      return peers.every((p) => Math.abs(cross - p.at[lateral]) >= 2 * p.swing + 2);
    });
  };
  const offered: MouthOptions[] = [];
  // Preserve all formerly reachable mouths and their path/ranking order.
  // Refine only genuine holes in the common physical candidate set.
  for (const { mouth, routes } of nominal.map((mouth) => ({ mouth, routes: read(mouth) }))) {
    if (routes.length) offered.push({ mouth, routes });
    else {
      if (!branches || !context || mouth.zones.length < 2) return;
      const split = splitClosedMouth(mouth, field.plan.size, (band) => read(band, true), budget);
      if (!split) return;
      offered.push(...split);
    }
    if (offered.length > armLimit) throw budget.exhausted;
  }
  const demand = offered.map(({ mouth }) => mouth);
  const options = offered.map(({ routes }) => routes);
  const used = new Set<number>();
  const selected: DryFeeder[] = [];
  const layout = (feeders: readonly DryFeeder[]): SitePlan => {
    budget.spend(field.plan.tiles.length);
    const tiles = field.plan.tiles.map((t, i) =>
      used.has(i) ? { ...t, road: true, vegetation: 0, rock: 0 } : t,
    );
    return { ...field.plan, tiles, feeders: [...feeders] };
  };
  const assemble = (feeders: readonly DryFeeder[]) => {
    used.clear();
    for (const arm of feeders) {
      budget.spend(arm.cells.length);
      // Every arm came from the same predecessor forest. Reusing a station
      // therefore reuses its whole leading path, never a second predecessor.
      // The independent reader still checks untrusted parent claims exactly.
      if (!branches && arm.cells.some((i) => used.has(i))) return;
      for (const i of arm.cells.slice(1)) used.add(i);
    }
    return layout(feeders);
  };
  const partlyServed = demand.some(({ zones }) =>
    zones.some((z) => {
      const missing = shortfall?.get(z.id);
      return missing !== undefined && missing < z.count[0];
    }),
  );
  const hintLimit = 24_000;
  let hintSpent = 0;
  /** Hints preserve old trial order and cost. Refined mouths may use only
   * the remainder of the same advisory allowance, never a fresh quota. */
  const rank = (groups: readonly MouthOptions[], trusted: RegionContext) => {
    const noHint = Error("Advisory footprint allowance exhausted");
    const share = Math.floor((hintLimit - hintSpent) / groups.length);
    return groups.map(({ mouth, routes }) => {
      let remaining = share;
      const spend = () => {
        if (remaining-- <= 0) throw noHint;
        budget.spend();
        hintSpent++;
      };
      const scored = routes.map((arm) => {
        try {
          return { arm, rank: likelyCapacity(trusted, mouth, arm, spend, shortfall) };
        } catch (error) {
          if (error !== noHint) throw error;
          return { arm, rank: 1 };
        }
      });
      return scored.sort((a, b) => a.rank - b.rank).map(({ arm }) => arm);
    });
  };
  const refined = new Set<string>();
  /** @param groups - Stable sorted physical possibilities for each arm.
   * @param first - Already emitted primary tuple; absence denotes refinement.
   * @returns Detached layouts in fair rank order, never two claims on one new mouth. */
  function* combine(
    groups: readonly (readonly DryFeeder[])[],
    first?: readonly DryFeeder[],
  ): Generator<SitePlan> {
    for (const ranks of fairRanks(groups, budget)) {
      const combination = groups.map((group, i) => entry(group, entry(ranks, i)));
      if (first) {
        if (combination.every((arm, i) => arm === first[i])) continue;
      } else {
        // Every mouth has exactly one path in this predecessor wave. Two
        // partitions which choose the same ports are the same physical trial.
        const ports = combination.map(({ port }) => port).sort();
        if (ports.some((port, i) => port === ports[i - 1])) continue;
        const key = ports.join("|");
        if (refined.has(key)) continue;
        refined.add(key);
      }
      const candidate = assemble(combination);
      if (candidate) yield candidate;
    }
  }
  function* choose(depth: number): Generator<SitePlan> {
    const group = options[depth];
    if (!group) {
      yield layout(selected);
      return;
    }
    for (const candidate of group) {
      budget.spend(candidate.cells.length);
      if (candidate.cells.some((i) => used.has(i))) continue;
      const added = candidate.cells.slice(1);
      for (const i of added) used.add(i);
      selected.push(candidate);
      yield* choose(depth + 1);
      selected.pop();
      for (const i of added) used.delete(i);
    }
  }
  /** Exhaust the old grouping first: if any exact older solution succeeds,
   * its preserved order and complete checkpoint bytes are unaffected. */
  function* primary(): Generator<SitePlan> {
    if (context && (options.length > 1 || partlyServed)) {
      const first = options.map((group) => entry(group, 0));
      const former = assemble(first);
      if (former) yield former;
      yield* combine(rank(offered, context), first);
    } else yield* choose(0);
  }
  const shortage = new Set<string>();
  for (const candidate of primary()) {
    const measured: MeasuredShortage = yield candidate;
    if (measured) for (const zone of measured) shortage.add(zone);
  }
  if (!branches || !context || !shortage.size || offered.length >= armLimit) return;

  // Reopen only a band which the actual parcel pass found too small. A
  // detached alternative retains the other common mouths and adds exactly
  // one. Retain the common range for the companion group, not each
  // individual zone, so an extra approach cannot be manufactured needlessly.
  const possible: Generator<SitePlan>[] = [];
  for (const [i, { mouth }] of offered.entries()) {
    if (mouth.zones.length < 2) continue;
    for (const zone of mouth.zones) {
      budget.spend();
      if (!shortage.has(zone.id)) continue;
      const axes = separateBand(mouth, zone, field.plan.size);
      const trusted = context;
      const branch = function* (): Generator<SitePlan> {
        const divided = axes.map((band) => ({ mouth: band, routes: read(band, true) }));
        if (divided.some(({ routes }) => routes.length === 0)) return;
        yield* combine([
          ...options.slice(0, i),
          ...rank(divided, trusted),
          ...options.slice(i + 1),
        ]);
      };
      possible.push(branch());
      // Removing either member of a two-region group gives the same pair.
      if (mouth.zones.length === 2) break;
    }
  }
  // One page/stock check per available partition before another is tried.
  // The caller retains the single earlier 8-trial and work account.
  while (possible.length) {
    for (let i = 0; i < possible.length; ) {
      budget.spend();
      const step = entry(possible, i).next();
      if (step.done) possible.splice(i, 1);
      else {
        yield step.value;
        i++;
      }
    }
  }
}
