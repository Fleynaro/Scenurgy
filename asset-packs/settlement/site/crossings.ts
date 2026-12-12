import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { Cell, SitePlan, SiteRequest, SiteLink } from "./model";
import { crossingScopes, validReaches } from "./reaches";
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
  request: {
    readonly links: readonly Pick<SiteLink, "from" | "to" | "via">[];
    readonly crossings?: readonly { readonly id: string; readonly river: string }[];
  },
  budget?: SpatialBudget,
): string | undefined {
  // Parity is about a physical bank, not a deck. Traversing three different
  // named bridges over one channel cannot make an odd access cycle possible.
  const courses = new Map(request.crossings?.map((c) => [c.id, c.river]));
  const graphs = new Map<string, Map<string, string[]>>();
  for (const { via, from, to } of request.links) {
    if (via === undefined) continue;
    budget?.spend();
    const river = courses.get(via) ?? via;
    const graph = graphs.get(river) ?? new Map<string, string[]>();
    graphs.set(river, graph);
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

/** Measured proof, not the solver's chosen support nomination. */
export interface SiteRiverSpan {
  /** Named watercourse when the map is keyed by distinct crossing identities. */
  readonly river?: string;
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
 * @param components - Lazy approach labels shared by all users of one actual course.
 * @returns A cheap predicate over deck bearings. All expanded pairs must share the
 * same two approach components, in either orientation. Reject paths that reach a
 * nearby deck by crossing the named stream somewhere else first. */
function approaches(
  name: string,
  request: SiteRequest,
  plan: SitePlan,
  components: () => Uint16Array,
) {
  const routes = request.links.filter((l) => l.via === name);
  if (!routes.length) return { count: 0, accepts: () => true };
  const labels = components();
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

/** @param request - Validated named courses and independently scoped spans.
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
  if (!validReaches(request)) return;
  const scopes = crossingScopes(request);
  const receipts = plan.crossings;
  if (
    request.crossings
      ? !Array.isArray(receipts) || receipts.length !== scopes.length
      : receipts !== undefined
  )
    return;
  const claimed = new Set<number>();
  const inGrid = (p: readonly number[]) =>
    Array.isArray(p) && p.length === 2 && p.every((i) => Number.isInteger(i) && i >= 0 && i < n);
  // Course order groups siblings. Drop the label tables when the next
  // course begins; multiple named decks do not multiply flood-fill cost.
  let previous = -1;
  let banks = new Uint8Array(0),
    stream = new Set<number>();
  let labels: Uint16Array | undefined;
  for (const [ordinal, feature] of scopes.entries()) {
    const path = plan.rivers[feature.ordinal];
    if (!path || !feature.allowedCells.length) return;
    const selected = receipts?.[ordinal];
    if (
      receipts &&
      (!selected ||
        selected.id !== feature.id ||
        selected.river !== feature.river ||
        !inGrid(selected.start) ||
        !inGrid(selected.end))
    )
      return;
    if (feature.ordinal !== previous) {
      previous = feature.ordinal;
      banks = riverBanks(path, n);
      stream = new Set(path.map(([x, z]) => z * n + x));
      labels = undefined;
    }
    const allowed = new Set(feature.allowedCells);
    const users = approaches(
      feature.id,
      request,
      plan,
      () => (labels ??= dryComponents(stream, plan)),
    );
    if (!users) return;
    // Historical receipts have no chosen supports. The optional distinct
    // contract must instead reproduce exactly these two *dry* endpoints:
    // finding another valid deck in the same region cannot discharge it.
    outer: for (const start of selected ? [address(...selected.start, n)] : allowed) {
      if (!allowed.has(start)) return;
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
              users.accepts(start, index) &&
              (!selected || index === address(...selected.end, n))
            ) {
              if (selected) {
                for (const station of stations) {
                  const at = address(...station, n);
                  if (claimed.has(at)) return;
                  claimed.add(at);
                }
              }
              result.set(feature.id, {
                ...(selected && { river: feature.river }),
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
