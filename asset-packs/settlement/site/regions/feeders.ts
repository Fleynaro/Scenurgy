import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { address, cell, directions } from "../lattice";
import type { Cell, SitePlan, SiteRequest } from "../model";
import { readPaint, requiresCover } from "../terrain";
import { roadRise } from "../road-profile";
import type { SiteFrontier } from "../frontier";
import type { DryFeeder, FrontageZone } from "./contracts";

/** A demand left without even one dry lane in its signed band.
 * The author chooses the district, never an exact connector alignment. */
interface Outlet {
  readonly out: Cell;
  readonly first: number;
  readonly end: number;
}

/** The existing retained reader admits at most four separately verified arms. */
const armLimit = 4;

/** Project from the verified terrain. Bands that can share one mouth keep
 * their common range; disjoint bands need independent arms. */
function needs(field: SiteFrontier, zones: readonly FrontageZone[], budget: SpatialBudget) {
  const n = field.plan.size;
  const missing = new Map<Cell, Outlet[]>();
  for (const zone of zones) {
    const [x, z] = zone.min,
      [right, bottom] = zone.end;
    budget.spend((right - x) * (bottom - z));
    let served = false;
    for (let j = z; !served && j < bottom; j++)
      for (let i = x; i < right; i++)
        if (field.sample(i, j).road) {
          served = true;
          break;
        }
    if (served) continue;
    const out =
      right <= 0
        ? directions[3]
        : x >= n
          ? directions[1]
          : bottom <= 0
            ? directions[2]
            : directions[0];
    const first = Math.max(1, out[0] ? z : x);
    const end = Math.min(n - 1, out[0] ? bottom : right);
    if (first >= end) return [];
    const ranges = missing.get(out) ?? [];
    ranges.push({ out, first, end });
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
        shared = { ...shared, first: Math.max(shared.first, range.first) };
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

/**
 * @param request - Unmodified author demand, never a set of synthetic road marks.
 * @param field - First verified, uncommitted local witness.
 * @param budget - One cancellation and work charge across all alternatives.
 * @returns Detached candidate layouts only. The caller must validate the
 * physical network and solve the complete set of signed goals anew. Nothing
 * from a failed branch is written to the original survey or to a World.
 */
export function* feederTrials(
  request: SiteRequest,
  field: SiteFrontier,
  budget: SpatialBudget,
): Generator<SitePlan> {
  const demand = needs(field, request.frontages ?? [], budget);
  if (!demand.length) return;
  const find = wave(request, field.plan, budget);
  if (!find) return;
  const options = demand.map(find);
  if (options.some((g) => !g.length)) return;
  const used = new Set<number>();
  const selected: DryFeeder[] = [];
  function* choose(depth: number): Generator<SitePlan> {
    const group = options[depth];
    if (!group) {
      budget.spend(field.plan.tiles.length);
      const tiles = field.plan.tiles.map((t, i) =>
        used.has(i) ? { ...t, road: true, vegetation: 0, rock: 0 } : t,
      );
      yield { ...field.plan, tiles, feeders: [...selected] };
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
  yield* choose(0);
}
