import { isSurfaceCell, surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec2 } from "@scenurgy/contracts";
import type { TreeDetail } from "@scenurgy/nature-pack/landscape";
import type { CanopyStock, CoverStock } from "../generation/stock-work";

export type FlightStock = CanopyStock | CoverStock;
type Level = FlightStock["batches"][number];
export type StockDraw<Entry, Stock extends FlightStock> = {
  readonly stock: Stock;
  readonly level: Level;
  readonly sites: Entry[];
};
const W = surfaceCellMetres;

/** @param centre - Signed window owner. @param eye - Camera in metres; a
 * prefetch can put the camera one cell behind the chosen centre.
 * @param stands - One complete 5×5 square. @param finest - Allowed minimum
 * detail index. @param limit - Maximum triangles for each requested ring.
 * @param demand - Family checks yielding one entry per admitted station.
 * @param proximity - Optional squared distance for the new near-first
 * projection. Legacy owners retain their exact uniform-tier contract.
 * @returns Global batches. Competing for triangles must not silently thin
 * the population, nor add a new mesh for every promoted instance. */
export function groupStock<
  Tile extends { readonly cell: SurfaceCell },
  Stock extends FlightStock,
  Entry,
>(
  centre: SurfaceCell,
  eye: Vec2,
  stands: readonly Tile[],
  finest: TreeDetail,
  limit: readonly [number, number, number],
  demand: (stand: Tile) => readonly { stock: Stock; entry: Entry }[],
  proximity?: (entry: Entry) => number,
): StockDraw<Entry, Stock>[] {
  if (stands.length !== 25 || !isSurfaceCell(centre) || !eye.every(Number.isFinite))
    throw Error("Partial grove");
  const owners = new Set<string>(),
    groups = new Map<Level, StockDraw<Entry, Stock>>();
  const nearest = (x: number, c: number) => Math.max(c - 1, Math.min(c + 1, Math.floor(x / W)));
  const hx = nearest(eye[0], centre.x),
    hz = nearest(eye[1], centre.z);
  for (const stand of stands) {
    const { cell } = stand;
    const ring = Math.max(Math.abs(cell.x - centre.x), Math.abs(cell.z - centre.z));
    const owner = [cell.x, cell.z].join("/");
    if (!isSurfaceCell(cell) || ring > 2 || owners.has(owner)) throw Error("Stale grove owner");
    owners.add(owner);
    const wanted = demand(stand);
    if (!wanted.length) continue;
    const want: TreeDetail = ring === 2 ? 2 : cell.x === hx && cell.z === hz ? 0 : 1;
    const requested = Math.max(finest, want);
    let detail = requested,
      remaining = 0;
    for (; detail <= 2; detail++) {
      let tris = 0;
      for (const { stock } of wanted) {
        const batch = stock.batches[detail - finest];
        if (!batch || batch.level !== detail) throw Error("Missing range tier");
        tris += batch.triangles;
      }
      if (tris <= limit[want]) {
        remaining = limit[want] - tris;
        break;
      }
    }
    if (detail > 2) throw Error("Grove exceeds minimum tier");
    // Preserve the common O(n) path. Only an overfull near or middle
    // owner needs sorting (at most 48 tree candidates, once per handoff).
    // Start with a tier that can afford every root. Reinvest the spare
    // triangles in the nearest roots first. Equal distances tie by
    // admitted ordinal, not by worker response or insertion order.
    let promotions: Map<Entry, number> | undefined;
    if (proximity && detail > requested) {
      const order = wanted.map(({ stock, entry }, ordinal) => ({
        stock,
        entry,
        ordinal,
        distance: proximity(entry),
      }));
      order.sort((a, b) => a.distance - b.distance || a.ordinal - b.ordinal);
      promotions = new Map();
      for (const { stock, entry } of order) {
        const baseline = stock.batches[detail - finest];
        if (!baseline) throw Error("Missing fallback tier");
        for (let next = requested; next < detail; next++) {
          const upgrade = stock.batches[next - finest];
          if (!upgrade || upgrade.level !== next) throw Error("Missing nearer tier");
          const cost = upgrade.triangles - baseline.triangles;
          if (cost > remaining) continue;
          remaining -= cost;
          promotions.set(entry, next);
          break;
        }
      }
    }
    for (const { stock, entry } of wanted) {
      const level = stock.batches[(promotions?.get(entry) ?? detail) - finest];
      if (!level) throw Error("Missing range tier");
      const group = groups.get(level) ?? { stock, level, sites: [] };
      group.sites.push(entry);
      groups.set(level, group);
    }
  }
  return [...groups.values()];
}
