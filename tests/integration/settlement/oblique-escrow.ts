import { assert, expect } from "vitest";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  frontierSide,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";

/** Reconstruct each closed pad from its actual cardinal bearing, independent
 * of the grading stencil and without assuming the facade shares that bearing. */
function rectangle(lot: StreetPlot, margin: number) {
  const { item } = lot;
  const dx = (item.turn % 2 ? item.depth : item.width) - 1 + 2 * margin;
  const dz = (item.turn % 2 ? item.width : item.depth) - 1 + 2 * margin;
  const cells: Cell[] = [];
  for (let x = -dx / 2; x <= dx / 2; x++)
    for (let z = -dz / 2; z <= dz / 2; z++) cells.push([item.at[0] + x, item.at[1] + z]);
  return cells;
}

/** @param field - Recovered commissioned street.
 * @param raw - Same exact original survey before any exterior reservations.
 * @returns Independent earthwork census and a genuinely sloping target
 * under one incoming facade. Neither terminal, street turn nor building is
 * selected by an exemplar owner id, plot order or camera alignment. */
export function measureHillside(field: SiteFrontier, raw: SiteFrontier) {
  const { plan } = field,
    graph = plan.blockStreets?.[0],
    ends = graph?.promenade;
  assert(graph && ends && plan.districts);
  expect(field.ports).toEqual(raw.ports);
  const port = field.ports.find((p) => p.id === graph.port);
  assert(port);
  const axis = port.out[0] === 0 ? 1 : 0,
    cross = axis === 0 ? 1 : 0;
  const hub = ends[0][axis] > ends[1][axis] ? ends[0] : ends[1];
  const chart = (u: number, v: number): Cell => (axis === 0 ? [u, v] : [v, u]);
  const river = field.ports.find((p) => p.kind === "river" && p.out[axis] === port.out[axis]);
  assert(river);
  const side = frontierSide;
  const centre = chart(
    Math.floor((hub[axis] - side) / side),
    Math.round((hub[cross] + river.at[cross]) / (2 * side) - 0.5),
  );
  const origin: Cell = [(centre[0] - 2) * side, (centre[1] - 2) * side];
  const beds = new Set<string>();
  const candidates = [];
  for (const plot of plan.districts) {
    const foundation = rectangle(plot, 0);
    const heights = foundation.map((c) => raw.sample(...c).y);
    const range = Math.max(...heights) - Math.min(...heights);
    for (const p of rectangle(plot, 1)) {
      const before = raw.sample(...p),
        now = field.sample(...p);
      assert(!before.water && !before.bridge && !before.excluded && now.y === plot.item.y);
      beds.add(p.join());
    }
    const steps = hub[axis] - plot.front[axis];
    // The contact lease excludes the outer half-station. Select a complete
    // foundation inside it; an Incomplete ray is not a successful sample.
    const within = foundation.every(
      ([x, z]) =>
        x > origin[0] &&
        z > origin[1] &&
        x < origin[0] + 5 * side - 1 &&
        z < origin[1] + 5 * side - 1,
    );
    if (plot.frontNormal && steps >= 4 && within) candidates.push({ lot: plot, range, foundation });
  }
  const chosen = candidates.sort((a, b) => b.range - a.range)[0];
  assert(
    chosen,
    "No complete oblique foundation inside " +
      JSON.stringify({
        origin,
        hub,
        plots: plan.districts.map((p) => [p.item.at, p.front, p.item.width, p.item.depth]),
      }),
  );
  const normal = chosen.lot.frontNormal;
  assert(normal);
  const span = Math.abs(ends[0][axis] - ends[1][axis]) - 4;
  const rise = ends[0] === hub ? ends[0][cross] - ends[1][cross] : ends[1][cross] - ends[0][cross];
  assert(normal[axis] && normal[cross] && normal[axis] * span + normal[cross] * rise === 0);
  expect(chosen.range).toBeGreaterThan(0.2);
  let fill = 0,
    cut = 0,
    exterior = 0,
    wet = 0;
  const pave = (x: number, z: number) => field.sample(x, z).road && !raw.sample(x, z).road;
  const clearance = (x: number, z: number) => {
    for (let a = x - 1; a <= x + 1; a++)
      for (let b = z - 1; b <= z + 1; b++) if (pave(a, b)) return true;
    return false;
  };
  const wetPoints: Cell[] = [];
  // Grade is authorized only at an actual road or inside a closed pad.
  // A verge may lose its plants but cannot silently change elevation.
  for (let i = 0; i < 5 * side; i++)
    for (let j = 0; j < 5 * side; j++) {
      const x = origin[0] + i,
        z = origin[1] + j,
        t = raw.sample(x, z),
        u = field.sample(x, z);
      assert(t.water === u.water && t.excluded === u.excluded && t.bridge === u.bridge);
      if (t.water) {
        wet++;
        if (i >= 2 && j >= 2 && i < 5 * side - 2 && j < 5 * side - 2) wetPoints.push([x, z]);
      }
      if (pave(x, z) || beds.has([x, z].join())) {
        assert(!t.water && !t.bridge && !t.excluded && u.y === port.y);
        cut = Math.max(cut, t.y - u.y);
        fill = Math.max(fill, u.y - t.y);
      } else {
        assert(t.y === u.y);
        if (!clearance(x, z)) {
          exterior++;
          expect(t).toEqual(u);
        }
      }
    }
  expect(Math.max(cut, fill)).toBeLessThanOrEqual(Math.min(3, 0.8 * plan.cellSize));
  expect(Math.min(cut, fill)).toBeGreaterThan(0.2);
  expect(exterior).toBeGreaterThan(800);
  assert(wetPoints.length > 10);
  return {
    ...chosen,
    hub,
    centre,
    port,
    wetPoints,
    axis,
    cross,
    chart,
    report: { span, rise, range: chosen.range, wet, cut, fill, exterior },
  } as const;
}
