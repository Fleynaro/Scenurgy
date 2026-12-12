import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { Cell, SitePlan, SiteRequest, SiteLink } from "./model";
import { address, cell, directions } from "./lattice";

/** @param path - A single observed boundary-to-boundary named water course.
 * @param n - Survey side. @param budget - Optional remaining placement probes.
 * @returns Bank labels relative to THIS river, not the combined global wet field.
 *
 * Removing a meander can leave small enclosed pockets. A different component number
 * is therefore insufficient to call a longitudinal boardwalk a crossing. Require
 * dry approaches on opposite outer banks; ignore isolated and ambiguous components.
 * Other rivers, lakes and docks must not split one bank into two for this test. */
export function riverBanks(path: readonly Cell[], n: number, budget?: SpatialBudget) {
  const blocked = new Uint8Array(n * n);
  const bank = new Uint8Array(n * n);
  const queue = new Uint16Array(n * n);
  const first = path[0],
    last = path.at(-1);
  if (!first || !last) return bank;
  const vertical = Math.abs(first[1] - last[1]) === n - 1;
  budget?.spend(path.length + 2 * n * n);
  for (const [x, z] of path) blocked[z * n + x] = 1;
  for (let start = 0; start < n * n; start++) {
    if (blocked[start]) continue;
    queue[0] = start;
    blocked[start] = 1;
    let sides = 0,
      tail = 1;
    for (let head = 0; head < tail; head++) {
      const [x, z] = cell(queue[head] ?? 0, n);
      const v = vertical ? x : z;
      if (!v) sides |= 1;
      if (v === n - 1) sides |= 2;
      for (const [dx, dz] of directions) {
        const j = address(x + dx, z + dz, n);
        if (j < 0 || blocked[j]) continue;
        blocked[j] = 1;
        queue[tail++] = j;
      }
    }
    if (sides === 1 || sides === 2) for (let i = 0; i < tail; i++) bank[queue[i] ?? 0] = sides;
  }
  return bank;
}

/** @param request - Expanded pairs. No endpoint names or actual river positions
 * are interpreted here. @param budget - Charge the planner per pair. The
 * editor passes only its bounded link list and never runs a placement trial.
 * @returns A proved conflict when alternating banks around a cycle would force
 * one entrance onto both banks of the same river. A bipartite graph alone never
 * proves a fit: a subsequent placement still has to provide the real approaches. */
export function contradictoryCrossing(
  request: { readonly links: readonly Pick<SiteLink, "from" | "to" | "via">[] },
  budget?: SpatialBudget,
): string | undefined {
  const graphs = new Map<string, Map<string, string[]>>();
  for (const { via, from, to } of request.links) {
    if (via === undefined) continue;
    budget?.spend();
    const graph = graphs.get(via) ?? new Map<string, string[]>();
    graphs.set(via, graph);
    for (const [a, b] of [
      [from, to],
      [to, from],
    ] as const) {
      const edges = graph.get(a) ?? [];
      edges.push(b);
      graph.set(a, edges);
    }
  }
  for (const [via, graph] of graphs) {
    const assigned = new Map<string, boolean>();
    for (const first of graph.keys()) {
      if (assigned.has(first)) continue;
      assigned.set(first, true);
      const queue = [first];
      for (const current of queue) {
        const opposite = !assigned.get(current);
        for (const next of graph.get(current) ?? []) {
          budget?.spend();
          if (assigned.has(next)) {
            if (assigned.get(next) !== opposite) return via;
          } else {
            assigned.set(next, opposite);
            queue.push(next);
          }
        }
      }
    }
  }
  return;
}

/** Reconstructed proof, not a solver hint or a new mutable bridge identity. */
export interface SiteRiverSpan {
  /** First dry support, wet deck in travel order, second dry support. */
  readonly stations: readonly Cell[];
  /** Actual member of this named river traversed by the wet deck. */
  readonly channel: Cell;
  /** Number of explicit route predicates verified against this one deck. */
  readonly routes?: number;
}

/** @param stream - Wet cells of the named river to exclude from the two approaches.
 * @param plan - Independently reproduced physical occupancy and grade.
 * @returns Dry station components with the named river removed. Other water may be
 * crossed only along a continuous, straight deck with both bearings. A turn in the
 * middle of a wet junction must not masquerade as another certified approach.
 *
 * Each dry cell enters the FIFO once. Looking along wet runs is linear in the
 * number of stations as a run can be entered only from either dry end. */
function dryComponents(stream: ReadonlySet<number>, plan: SitePlan) {
  const { size: n, tiles } = plan,
    labels = new Uint16Array(n * n),
    queue = new Uint16Array(n * n);
  let id = 0;
  for (let start = 0; start < tiles.length; start++) {
    const tile = tiles[start];
    if (!tile?.road || tile.water || labels[start]) continue;
    labels[start] = ++id;
    queue[0] = start;
    let tail = 1;
    for (let head = 0; head < tail; head++) {
      const [x, z] = cell(queue[head] ?? 0, n);
      for (const [dx, dz] of directions) {
        for (let step = 1; step < n; step++) {
          const i = address(x + step * dx, z + step * dz, n),
            t = tiles[i];
          if (!t?.road || stream.has(i)) break;
          if (t.water) {
            if (!t.bridge) break;
            continue;
          }
          if (!labels[i]) {
            labels[i] = id;
            queue[tail++] = i;
          }
          break;
        }
      }
    }
  }
  return labels;
}

/** @param name - Feature identity, unrelated to the identities of its users.
 * @param request - Exact directed pairs committed for this survey.
 * @param plan - Observed geometry from which the two door stations are reconstructed.
 * @param stream - The actual course, not a union of anonymous water.
 * @returns A cheap predicate over deck bearings. All expanded pairs must share the
 * same two approach components, in either orientation. Reject paths that reach a
 * nearby deck by crossing the named stream somewhere else first. */
function approaches(
  name: string,
  request: SiteRequest,
  plan: SitePlan,
  stream: ReadonlySet<number>,
) {
  const routes = request.links.filter((l) => l.via === name);
  if (!routes.length) return { count: 0, accepts: () => true };
  const labels = dryComponents(stream, plan);
  const entrances = new Map<string, number>();
  for (const item of plan.placed) {
    const dir = directions[item.turn];
    if (!Array.isArray(dir) || !Array.isArray(item.at)) return;
    const depth = (item.depth + 1) / 2;
    const i = address(item.at[0] + dir[0] * depth, item.at[1] + dir[1] * depth, plan.size);
    entrances.set(item.id, labels[i] ?? 0);
  }
  let left = 0,
    right = 0;
  const agrees = (a: number, b: number) =>
    (a === left && b === right) || (a === right && b === left);
  for (const route of routes) {
    const from = entrances.get(route.from),
      to = entrances.get(route.to);
    if (!from || !to || from === to) return;
    if (!left) {
      left = from;
      right = to;
    } else if (!agrees(from, to)) return;
  }
  return {
    count: routes.length,
    accepts: (a: number, b: number) => agrees(labels[a] ?? 0, labels[b] ?? 0),
  };
}

/** @param request - Validated named courses with one optional regional crossing each.
 * @param plan - Decoded terrain whose grade, tiles and channel topology are checked
 * separately by verifySite. @returns Measured spans, or no proof if any demand fails.
 *
 * Reconstruct straight runs FROM DRY ROAD ends rather than trusting a solver-chosen
 * axis, charging a water sample as a bridge, or accepting a road on another river. */
export function observeRiverSpans(
  request: SiteRequest,
  plan: SitePlan,
): ReadonlyMap<string, SiteRiverSpan> | undefined {
  const result = new Map<string, SiteRiverSpan>();
  const n = request.size;
  let ordinal = 0;
  for (const feature of request.features ?? []) {
    if (feature.kind !== "river") continue;
    const path = plan.rivers[ordinal++];
    if (!feature.crossing) continue;
    if (!path || !feature.allowedCells) return;
    const banks = riverBanks(path, n);
    const allowed = new Set(feature.allowedCells);
    const stream = new Set(path.map(([x, z]) => z * n + x));
    const users = approaches(feature.id, request, plan, stream);
    if (!users) return;
    outer: for (const start of allowed) {
      const entry = plan.tiles[start];
      if (!entry?.road || entry.water || !banks[start]) continue;
      const [x, z] = cell(start, n);
      // Record only eastward and southward runs. Their reverse has identical evidence.
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ] as const) {
        let channel: Cell | undefined;
        const stations = [cell(start, n)];
        for (let k = 1; k < n; k++) {
          const index = address(x + k * dx, z + k * dz, n);
          const tile = plan.tiles[index];
          if (!tile?.road || !allowed.has(index)) break;
          stations.push(cell(index, n));
          if (!tile.water) {
            if (
              channel &&
              banks[index] &&
              banks[index] !== banks[start] &&
              users.accepts(start, index)
            ) {
              result.set(feature.id, {
                stations,
                channel,
                ...(users.count && { routes: users.count }),
              });
              break outer;
            }
            break;
          }
          if (!tile.bridge) break;
          if (stream.has(index)) channel = cell(index, n);
        }
      }
    }
    if (!result.has(feature.id)) return;
  }
  for (const relation of request.links)
    if (
      relation.via !== undefined &&
      (relation.kind !== "connect" || relation.distance !== 1 || !result.has(relation.via))
    )
      return;
  return result;
}
