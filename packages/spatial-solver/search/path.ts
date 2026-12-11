import { ContractFault } from "@scenurgy/contracts";
import type { SpatialWork } from "./budget";
import { gridSize, type Grid } from "../geometry/grid";

/** Small indexed heap. One slot per reached node, including after decrease-key; capacities
 * cannot grow with the number of competing edges. Long edges expand into all intervening cells.
 * @param grid - Rectangular grid, row-major addresses. @param starts - Admissible source addresses. @param target - Goal membership.
 * @param edges - Emit only legal cardinal edges with positive cost. @param budget - Shared CPU quota.
 * @returns Ordered expanded cell route, or undefined if this finite graph has no connection.
 * A callback certifies all cells of a long edge and bounds its own per-cell enumeration. */
export function latticePath(
  grid: Grid,
  starts: readonly number[],
  target: (i: number) => boolean,
  edges: (i: number, visit: (j: number, cost: number) => void) => void,
  budget: SpatialWork,
): number[] | undefined {
  budget.spend(starts.length);
  const count = gridSize(grid),
    size = grid.width,
    dist = new Float64Array(count).fill(Infinity),
    parent = new Int32Array(count).fill(-1),
    heap = new Int32Array(count),
    slots = new Int32Array(count).fill(-1);
  let length = 0;
  const before = (a: number, b: number) =>
    (dist[a] ?? Infinity) < (dist[b] ?? Infinity) ||
    ((dist[a] ?? Infinity) === (dist[b] ?? Infinity) && a < b);
  const put = (at: number, value: number) => {
    heap[at] = value;
    slots[value] = at;
  };
  const insert = (index: number) => {
    let pos = slots[index] ?? -1;
    if (pos < 0) pos = length++;
    while (pos > 0) {
      const above = (pos - 1) >> 1,
        other = heap[above] ?? 0;
      if (!before(index, other)) break;
      put(pos, other);
      pos = above;
    }
    put(pos, index);
  };
  for (const i of starts) {
    if (!Number.isInteger(i) || i < 0 || i >= count) throw RangeError("Invalid route origin");
    if (parent[i] === -1) {
      dist[i] = 0;
      parent[i] = i;
      insert(i);
    }
  }
  while (length > 0) {
    budget.spend(1);
    const current = heap[0] ?? 0,
      last = heap[--length] ?? 0;
    slots[current] = -1;
    if (length) {
      let pos = 0;
      while (pos * 2 + 1 < length) {
        let child = pos * 2 + 1;
        if (child + 1 < length && before(heap[child + 1] ?? 0, heap[child] ?? 0)) child++;
        const value = heap[child] ?? 0;
        if (!before(value, last)) break;
        put(pos, value);
        pos = child;
      }
      put(pos, last);
    }
    if (target(current)) {
      const reverse = [current];
      let p = current;
      while (parent[p] !== p) {
        const previous = parent[p] ?? -1;
        const step = (p % size === previous % size ? size : 1) * Math.sign(previous - p);
        const length = (previous - p) / step;
        // A path may zigzag between opposite sides via long edges. Its expanded
        // representation can otherwise grow quadratically in a narrow grid.
        if (reverse.length + length > 65535)
          throw new ContractFault(
            "BudgetExceeded",
            "/route",
            "Expanded route allocation exhausted",
          );
        if (length > 1) budget.spend(length - 1);
        while (p !== previous) {
          p += step;
          reverse.push(p);
        }
      }
      return reverse.reverse();
    }
    edges(current, (j, cost) => {
      // Diagonal edges cannot be expanded by the row/column reconstruction above.
      if (
        !Number.isInteger(j) ||
        j < 0 ||
        j >= count ||
        (current % size !== j % size && Math.floor(current / size) !== Math.floor(j / size)) ||
        !Number.isFinite(cost) ||
        cost <= 0
      )
        throw RangeError("Invalid cardinal route edge");
      const candidate = (dist[current] ?? Infinity) + cost;
      if (!Number.isFinite(candidate)) throw RangeError("Route cost overflow");
      if (candidate >= (dist[j] ?? Infinity)) return;
      dist[j] = candidate;
      parent[j] = current;
      insert(j);
    });
  }
  return undefined;
}
