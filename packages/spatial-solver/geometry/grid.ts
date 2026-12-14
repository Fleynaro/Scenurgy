import { ContractFault } from "@scenurgy/contracts";
import type { BoundedGraph, LocalId } from "@scenurgy/contracts";
import type { SpatialWork } from "../search/budget";

/** Dense, finite working window only. Index i denotes row floor(i/width), column i%width. */
export interface Grid {
  readonly width: number;
  readonly height: number;
}

/** @param grid - Positive dimensions of a local working window. @returns Checked allocation size. */
export function gridSize(grid: Grid) {
  const { width, height } = grid;
  if (![width, height].every(Number.isSafeInteger) || width < 1 || height < 1)
    throw RangeError("Invalid spatial grid");
  // This ceiling also keeps the largest taxicab distance below the reserved Uint16 sentinel.
  if (width * height > 65535)
    throw new ContractFault("BudgetExceeded", "/grid", "Local grid allocation exhausted");
  return width * height;
}

/** @param cells - Nonempty subset of a single local grid. @param count - Number of cells in that grid. */
function requireCells(cells: readonly number[], count: number) {
  if (!cells.length || cells.some((i) => !Number.isInteger(i) || i < 0 || i >= count))
    throw RangeError("Invalid grid footprint");
}

/**
 * Exact distance to a nonempty cell set in a rectangular survey, ignoring obstacles.
 * Two opposite sweeps propagate distances from all four quadrants. This measures
 * geographic proximity, never route length or continuous solid-to-solid spacing.
 * @param grid - Same finite survey for all source and target footprints.
 * @param cells - Known source coverage. Missing observations must not be passed as empty.
 * @param work - Trial budget, charged before allocating or reading the sources.
 * @returns Minimum L1 distances in grid steps at every row-major address.
 */
export function cellDistances(
  grid: Grid,
  cells: readonly number[],
  work: SpatialWork,
): Uint16Array {
  const count = gridSize(grid),
    { width } = grid;
  work.spend(2 * count + cells.length);
  requireCells(cells, count);
  const d = new Uint16Array(count).fill(65535);
  for (const i of cells) d[i] = 0;
  for (const sign of [1, -1]) {
    for (let k = 0; k < count; k++) {
      const i = sign === 1 ? k : count - 1 - k;
      const prev = i % width === (sign === 1 ? 0 : width - 1) ? Infinity : d[i - sign];
      d[i] = Math.min(
        d[i] ?? Infinity,
        (prev ?? Infinity) + 1,
        (d[i - sign * width] ?? Infinity) + 1,
      );
    }
  }
  return d;
}

/**
 * @param distances - Same-window Manhattan transform from cellDistances.
 * @param footprint - Every reserved address including projections, never an inferred centre.
 * @param work - Shared probe allowance.
 * @returns Nearest and farthest distance in cells. A maximum of zero proves full inclusion.
 */
export function cellCoverage(
  distances: Uint16Array,
  footprint: readonly number[],
  work: SpatialWork,
) {
  work.spend(footprint.length);
  requireCells(footprint, distances.length);
  let min = Infinity,
    max = 0;
  for (const index of footprint) {
    const d = distances[index];
    if (d === undefined || d === 65535) throw RangeError("Incomplete cell measurement");
    min = Math.min(min, d);
    max = Math.max(max, d);
  }
  return { metric: "manhattan", unit: "cell", value: min, max } as const;
}

/**
 * @param grid - Complete local survey.
 * @param open - Known traversability in this particular relaxation or graph.
 * @param work - Shared budget covering both initial scan and all four neighbour probes.
 * @returns Positive component IDs or zero for closed cells. Diagonals and row wraps never connect.
 */
export function gridComponents(
  grid: Grid,
  open: readonly boolean[],
  work: SpatialWork,
): Uint16Array {
  const count = gridSize(grid),
    { width } = grid;
  work.spend(count);
  if (open.length !== count) throw RangeError("Missing connectivity observations");
  const labels = new Uint16Array(count);
  let label = 0;
  for (let start = 0; start < count; start++) {
    if (!open[start] || labels[start]) continue;
    const queue = [start];
    labels[start] = ++label;
    const push = (index: number) => {
      if (!open[index] || labels[index]) return;
      labels[index] = label;
      queue.push(index);
    };
    for (let at = 0; at < queue.length; at++) {
      const i = queue[at] ?? 0;
      work.spend(4);
      if (i % width !== 0) push(i - 1);
      if (i % width !== width - 1) push(i + 1);
      push(i - width);
      push(i + width);
    }
  }
  return labels;
}

/**
 * Directed reachability on an admitted graph. This is a topological predicate, never
 * a certificate of walkability, clearance, support, or live transition readiness.
 * @param graph - Canonical topology in a single declared scope and movement mode.
 * @param from - Existing start node. @param to - Existing destination.
 * @param work - Reserve adjacency construction and one traversal before allocation.
 * @returns Whether the declared edges permit travel, including a zero-length path.
 */
export function connected(graph: BoundedGraph, from: LocalId, to: LocalId, work: SpatialWork) {
  work.spend(2 * graph.nodes.length + 4 * graph.edges.length);
  const adjacent = new Map(graph.nodes.map((node) => [node, new Set<LocalId>()]));
  if (!adjacent.has(from) || !adjacent.has(to)) throw RangeError("Unknown graph endpoint");
  for (const edge of graph.edges) {
    adjacent.get(edge.from)?.add(edge.to);
    if (!graph.directed) adjacent.get(edge.to)?.add(edge.from);
  }
  const reached = new Set([from]);
  for (const node of reached) {
    if (node === to) return true;
    for (const next of adjacent.get(node) ?? []) reached.add(next);
  }
  return false;
}
