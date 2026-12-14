import { expect } from "vitest";
import {
  observeRiverSpans,
  type Cell,
  type SiteRequest,
  type SitePlacement,
} from "@scenurgy/settlement-pack";
import { frontierSide, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { dirs, front, route } from "../settlement/site-footpath";

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const outlet: Cell = [7, 0];
const gate: Cell = [7, 7];

/** Reconstruct a cardinal route purely on retained dry supply, without
 * accepting interior cells of the new branch as a shortcut.
 * @param field - Independently reopened field. @param port - Original licensed outlet.
 * @param start - The outlet or an existing junction. @param end - A different existing junction. @returns Old street including both endpoints. */
function trunk(field: SiteFrontier, port: string, start: Cell, end: Cell): Cell[] {
  const paths: Cell[][] = [[start]];
  const seen = new Set([start.join(":")]);
  for (const path of paths) {
    const here = path.at(-1);
    if (!here) throw Error("Empty search path");
    if (same(here, end)) return path;
    for (const [dx, dz] of dirs) {
      const next: Cell = [here[0] + dx, here[1] + dz];
      const [x, z] = next;
      if (x < -42 || x >= 16 || z < -24 || z >= 0 || seen.has(next.join(":"))) continue;
      seen.add(next.join(":"));
      const t = field.sample(x, z);
      if (t.road && !t.water && !t.bridge && !t.excluded && t.port === port)
        paths.push([...path, next]);
    }
  }
  throw Error("Missing parent street to " + end.join(":"));
}

/** @param item - Realized entrance role, not its delivery point.
 * @param limits - Half-open survey polygon. Check all rotated footprint cells. */
function contained(item: SitePlacement, limits: [number, number, number, number]) {
  const [cx, cz] = item.at;
  const rx = ((item.turn % 2 === 0 ? item.width : item.depth) - 1) / 2;
  const rz = ((item.turn % 2 === 0 ? item.depth : item.width) - 1) / 2;
  expect(cx - rx).toBeGreaterThanOrEqual(limits[0]);
  expect(cz - rz).toBeGreaterThanOrEqual(limits[1]);
  expect(cx + rx).toBeLessThan(limits[2]);
  expect(cz + rz).toBeLessThan(limits[3]);
}

/** @param request - Restored demand, not the original draft object.
 * @param field - Cold source including signed districts.
 * @returns Independently measured continuous station itinerary. A connected
 * tile graph is a prerequisite, not proof of native walking or clearances. */
export function northRoute(request: SiteRequest, field: SiteFrontier) {
  const { plan } = field;
  const { avenue, districts } = plan;
  if (!avenue || !districts) throw Error("No two-ended street and signed houses");
  const roads = field.ports.filter((p) => p.kind === "road" && p.out[1] === -1);
  expect(roads).toHaveLength(1);
  expect(roads[0]).toMatchObject({ id: avenue.port, at: outlet, out: [0, -1] });
  expect(roads[0]?.swing).toBeLessThanOrEqual(2);
  // One home per page, two columns (x=2..12 even allowing full 3-cell
  // offsets), three rows (-24..-3). A seventh must use new circulation.
  expect(frontierSide).toBe(8);
  expect(districts.length).toBeGreaterThanOrEqual(7);
  expect(districts.length).toBeLessThanOrEqual(8);
  const pages = new Set<string>();
  for (const plot of districts) {
    expect(plot).toMatchObject({ zone: "switch", item: { form: "built:Dwelling", floors: 1 } });
    expect(plot.front).toEqual(front(plot.item));
    expect(field.sample(...plot.front)).toMatchObject({
      road: true,
      water: false,
      port: plot.port,
    });
    contained(plot.item, [-42, -24, 16, -2]);
    pages.add(plot.item.at.map((v) => Math.floor(v / frontierSide)).join(":"));
  }
  expect(pages.size).toBe(districts.length);
  const home = districts.find((p) => p.port === "avenue:switch");
  const first = avenue.cells[0],
    last = avenue.cells.at(-1);
  if (!home || !first || !last) throw Error("Missing genuine new signed frontage or junctions");
  const branch = first[1] < last[1] ? [...avenue.cells] : [...avenue.cells].reverse();
  const far = branch[0],
    near = branch.at(-1);
  if (!far || !near || far[1] === near[1]) throw Error("No independent ends");
  const outbound = trunk(field, avenue.port, outlet, far);
  const inbound = trunk(field, avenue.port, outlet, near).reverse();
  // Do not close a fake cycle by going back through the outlet and
  // counting the common approach twice. Stay outside, require two simple
  // paths in the same direction and permit only their two ends to coincide.
  const direct = trunk(field, avenue.port, far, near);
  const keys = (path: readonly Cell[]) => new Set(path.map((p) => p.join(":")));
  for (const way of [direct, branch]) {
    expect(way[0]).toEqual(far);
    expect(way.at(-1)).toEqual(near);
    expect(way.length).toBeGreaterThan(2);
    expect(keys(way).size).toBe(way.length);
  }
  const old = keys(direct);
  expect(branch.filter((p) => old.has(p.join(":")))).toEqual([far, near]);
  for (const at of branch.slice(1, -1)) {
    expect(field.sample(...at)).toMatchObject({
      port: "avenue:switch",
      road: true,
      water: false,
      bridge: false,
    });
  }
  expect(branch.slice(1, -1)).toContainEqual(home.front);
  const loop = [...outbound, ...branch.slice(1), ...inbound.slice(1)];

  const shop = plan.placed.find((p) => p.id === "mart");
  const cave = plan.placed.find((p) => p.id === "deep");
  const lamp = plan.placed.find((p) => p.id === "lamp");
  if (!shop || !cave || !lamp) throw Error("Missing local service roles");
  expect(shop.form).toBe("built:Shop");
  expect(cave.form).toBe("hollow:Cavern");
  contained(shop, [1, 9, 14, 28]);
  contained(cave, [19, 2, 31, 29]);
  contained(cave, [21, 6, 30, 25]);
  expect(lamp.at).toEqual([8, 7]);
  const accesses = dirs
    .map(([x, z]): Cell => [lamp.at[0] + x, lamp.at[1] + z])
    .filter((at) => field.sample(...at).road);
  expect(accesses).toEqual([gate]);
  const painted = Array.from({ length: 8 }, (_, z): Cell => [7, z]);
  const market = route(plan, gate, front(shop));
  const gallery = route(plan, front(shop), front(cave));
  const measured = observeRiverSpans(request, plan);
  expect(measured?.size).toBe(1);
  expect(measured?.get("arch")).toMatchObject({ river: "rill", channel: [16, 17], routes: 1 });
  const wet = gallery.findIndex((p) => same(p, [16, 17]));
  expect(gallery.slice(wet - 1, wet + 2)).toEqual([
    [15, 17],
    [16, 17],
    [17, 17],
  ]);
  const path = [...loop, ...painted.slice(1), ...market, ...gallery];
  for (const [i, at] of path.entries()) {
    const t = field.sample(...at);
    const over = same(at, [16, 17]);
    expect(t).toMatchObject({ road: true, bridge: over, water: over });
    const previous = path[i - 1];
    if (previous) expect(Math.abs(previous[0] - at[0]) + Math.abs(previous[1] - at[1])).toBe(1);
  }
  return { path, home, lamp, shop, cave, branch, direct, outbound, inbound, market, gallery };
}
