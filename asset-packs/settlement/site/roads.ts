import type { SiteRequest } from "./model";
import { address, cell, directions, latticePath, type SiteBudget } from "./lattice";
import type { Paint, Tile } from "./terrain";

import { siteBridgeLiftM as bridgeLift, siteRoadGrade as roadGrade } from "./model";

/** Grade the entire connected road graph, including every incidental at-grade junction.
 * Upper/lower distance envelopes preserve exact fixed elevations and share one work quota.
 * @param r - Metric scale and elevation range. @param tiles - Reversible trial tiles.
 * @param locked - Exact height of paint, foundations and access stations (NaN elsewhere).
 * @param budget - Cumulative quota. @returns False when a fixed pair is too close for its rise. */
function grade(r: SiteRequest, tiles: Tile[], locked: Float64Array, budget: SiteBudget): boolean {
  const active: number[] = [],
    floor = new Float64Array(tiles.length),
    height = new Float64Array(tiles.length);
  const step = r.cellSize * roadGrade;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (!t?.road) continue;
    active.push(i);
    if (t.water) locked[i] = bridgeLift;
    const fixed = locked[i];
    floor[i] = fixed === undefined || Number.isNaN(fixed) ? 0 : fixed;
  }
  // Monotone propagation terminates on a finite graph with a strictly positive edge length.
  // Ring storage bounds queued data even when many locks improve one distant neighbourhood.
  const spread = (values: Float64Array, downhill: boolean) => {
    const capacity = tiles.length,
      queue = new Uint32Array(capacity),
      pending = new Uint8Array(capacity);
    let read = 0,
      write = 0;
    for (const i of active) {
      queue[write++ % capacity] = i;
      pending[i] = 1;
    }
    while (read < write) {
      budget.spend();
      const i = queue[read++ % capacity] ?? 0;
      pending[i] = 0;
      const [x, z] = cell(i, r.size),
        next = (values[i] ?? 0) + (downhill ? step : -step);
      for (const [dx, dz] of directions) {
        const j = address(x + dx, z + dz, r.size),
          old = values[j];
        if (
          !tiles[j]?.road ||
          old === undefined ||
          (downhill ? next >= old - 1e-10 : next <= old + 1e-10)
        )
          continue;
        values[j] = next;
        if (!pending[j]) {
          queue[write++ % capacity] = j;
          pending[j] = 1;
        }
      }
    }
  };
  spread(floor, false);
  for (const i of active) {
    const fixed = locked[i] ?? NaN,
      t = tiles[i],
      minimum = floor[i] ?? 0;
    if (!t || (!Number.isNaN(fixed) && fixed + 1e-7 < minimum)) return false;
    height[i] = Number.isNaN(fixed) ? Math.max(minimum, t.y) : fixed;
  }
  spread(height, true);
  for (const i of active) {
    const t = tiles[i];
    if (t && !t.water) t.y = height[i] ?? 0;
  }
  return true;
}

/** Reserve and route hard painted stations and directed link endpoints. Wet steps use one
 * straight edge all the way to the far dry bearing. Graph search never turns in open water.
 * @param r - Resolved links. @param tiles - Detached reversible terrain trial.
 * @param paint - Hard samples. @param occupied - Stock interiors, unavailable to transport.
 * @param locked - Foundation, entrance and paint heights. @param ports - Selected frontages.
 * @param budget - Shared work. @returns An independently inspectable union of roads and spans. */
export function routeSite(
  r: SiteRequest,
  tiles: Tile[],
  paint: readonly Paint[],
  occupied: Int16Array,
  locked: Float64Array,
  ports: ReadonlyMap<string, number>,
  budget: SiteBudget,
): boolean {
  const { size } = r;
  const allows = (i: number) => {
    const t = tiles[i],
      p = paint[i];
    return (
      t !== undefined &&
      p !== undefined &&
      !t.excluded &&
      !occupied[i] &&
      p.road !== 0 &&
      (p.forest ?? 0) === 0 &&
      (p.rock ?? 0) === 0
    );
  };
  const lay = (i: number) => {
    const t = tiles[i];
    if (t) {
      t.road = true;
      t.bridge = t.water;
      t.vegetation = 0;
      t.rock = 0;
    }
  };
  const bearing = (wet: number, dx: number, dz: number) => {
    const [x, z] = cell(wet, size);
    for (let k = 1; k < size; k++) {
      const j = address(x + dx * k, z + dz * k, size);
      if (!allows(j)) return -1;
      if (!tiles[j]?.water) return j;
    }
    return -1;
  };
  // A painted crossing has no incoming heading. Try both axes and select the shortest pair
  // of real dry bearings; endpoint land heights participate in the final profile check.
  for (let i = 0; i < tiles.length; i++) {
    if ((paint[i]?.road ?? 0) <= 0) continue;
    if (!allows(i)) return false;
    if (!tiles[i]?.water) {
      lay(i);
      continue;
    }
    let best: number[] | undefined;
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const a = bearing(i, -dx, -dz),
        b = bearing(i, dx, dz);
      if (a < 0 || b < 0) continue;
      const step = dx || size,
        path: number[] = [];
      for (let j = a; j <= b; j += step) path.push(j);
      if (!best || path.length < best.length) best = path;
    }
    if (!best) return false;
    best.forEach(lay);
  }
  const connections = r.links
    .filter((l) => l.kind === "connect")
    .map((l) => [l.from, l.to].sort())
    .sort(
      (a, b) =>
        (a[0] ?? "").localeCompare(b[0] ?? "", "en") ||
        (a[1] ?? "").localeCompare(b[1] ?? "", "en"),
    );
  for (const pair of connections) {
    const from = ports.get(pair[0] ?? ""),
      to = ports.get(pair[1] ?? "");
    if (
      from === undefined ||
      to === undefined ||
      !allows(from) ||
      !allows(to) ||
      tiles[from]?.water ||
      tiles[to]?.water
    )
      return false;
    const path = latticePath(
      size,
      [from],
      (i) => i === to,
      (i, visit) => {
        const [x, z] = cell(i, size);
        for (const [dx, dz] of directions) {
          const j = address(x + dx, z + dz, size);
          if (!allows(j)) continue;
          const t = tiles[j];
          if (!t) continue;
          if (t.water) {
            const end = bearing(j, dx, dz);
            if (end < 0) continue;
            const length = Math.abs(end - i) / (dz === 0 ? 1 : size);
            // Existing decks are cheaper to share. Every intervening wet station is still checked.
            visit(end, length * (t.bridge ? 0.65 : 2.1));
          } else {
            const base = tiles[i]?.y ?? 0,
              slope = Math.abs(t.y - base) / r.cellSize;
            visit(j, (t.road ? 0.48 : 1) + slope * 0.6 + t.rock * 0.35 + t.vegetation * 0.18);
          }
        }
      },
      budget,
    );
    if (!path) return false;
    path.forEach(lay);
  }
  return grade(r, tiles, locked, budget);
}
