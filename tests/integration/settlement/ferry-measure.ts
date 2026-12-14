import { expect } from "vitest";
import {
  observeRiverSpans,
  type Cell,
  type SitePlacement,
  type SiteRequest,
} from "@scenurgy/settlement-pack";
import type { SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";

const dirs = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const key = (p: Cell) => p.join(":");
const page = ([x, z]: Cell): Cell => [Math.floor(x / 8), Math.floor(z / 8)];

/** @param p - Chosen native placement; local positive Z faces the entrance.
 * @param u - Width offset in whole stations. @param v - Depth offset.
 * @returns Actual signed address, independently rotated about the footprint. */
function turn(p: SitePlacement, u: number, v: number): Cell {
  const [dx, dz] = dirs[p.turn];
  return [p.at[0] + dz * u + dx * v, p.at[1] - dx * u + dz * v];
}

/** @param p - Oriented functional entrance. @returns Outside road station,
 * not a point somewhere on the reservation or circulation through its centre. */
function front(p: SitePlacement) {
  expect(p).toMatchObject({ entrance: true, support: "land" });
  return turn(p, 0, (p.depth + 1) / 2);
}

/** @param request - Both the channel and crossing have independent original masks.
 * @param field - Freshly checked cold survey and continuations.
 * @returns One admissible hop in either direction, but never a turn at a wet station. */
function ferry(request: SiteRequest, field: SiteFrontier) {
  const { plan } = field;
  const span = observeRiverSpans(request, plan)?.get("ferry");
  const river = plan.rivers[0];
  if (!span || !river) throw Error("Missing ordered span");
  expect(request.features).toMatchObject([{ id: "rush", kind: "river" }]);
  expect(request.crossings).toMatchObject([{ id: "ferry", river: "rush" }]);
  expect(request.links).toMatchObject([
    { from: "forge", to: "court", via: "ferry", kind: "connect" },
  ]);
  expect(span).toMatchObject({ river: "rush", routes: 1 });
  expect(plan.rivers).toHaveLength(1);
  const channel = new Set(river.map(key));
  expect(channel.has(key(span.channel))).toBe(true);
  const a = span.stations[0],
    b = span.stations.at(-1);
  if (!a || !b || span.stations.length < 3) throw Error("Missing dry banks");
  const steps = span.stations.length - 1;
  const dx = (b[0] - a[0]) / steps,
    dz = (b[1] - a[1]) / steps;
  expect([
    [1, 0],
    [0, 1],
  ]).toContainEqual([dx, dz]);
  for (const [i, p] of span.stations.entries()) {
    const wet = i > 0 && i < steps;
    expect(p).toEqual([a[0] + dx * i, a[1] + dz * i]);
    expect(p[0] >= 12 && p[0] < 24 && p[1] >= 6 && p[1] < 30).toBe(true);
    expect(request.crossings?.[0]?.allowedCells).toContain(p[0] + 36 * p[1]);
    expect(field.sample(...p)).toMatchObject({
      water: wet,
      road: true,
      bridge: wet,
      excluded: false,
    });
  }
  expect(span.stations.slice(1, -1)).toContainEqual(span.channel);
  return { a, b, channel: span.channel };
}

type Seam = "none" | "west" | "east" | "gap" | "deck";

/** @param field - The recovered station field, not an adjacency list supplied by planning.
 * @param span - Independently remeasured full crossing.
 * @param start - Dry approach to one of the two real local entrances.
 * @param cut - Omit one join or the entire signed gap section, without changing the World.
 * @returns Reachable dry stations in the frozen rectangular corridor. */
function flood(field: SiteFrontier, span: ReturnType<typeof ferry>, start: Cell, cut: Seam) {
  const inside = ([x]: Cell) => x >= 0 && x < 36;
  const open = ([x, z]: Cell) => {
    if (x < -80 || x >= 74 || z < 0 || z >= 36 || (x === -39 && cut === "gap")) return;
    const sample = field.sample(x, z);
    return sample.road && !sample.water && !sample.bridge && !sample.excluded ? sample : undefined;
  };
  const reached = new Set<string>();
  const queue: Cell[] = [];
  const add = (p: Cell) => {
    if (reached.has(key(p)) || !open(p)) return;
    reached.add(key(p));
    queue.push(p);
  };
  add(start);
  for (const p of queue) {
    const t = open(p);
    if (!t) throw Error("Dry-road observation changed");
    if (cut !== "deck") {
      if (key(p) === key(span.a)) add(span.b);
      if (key(p) === key(span.b)) add(span.a);
    }
    for (const [dx, dz] of dirs) {
      const q: Cell = [p[0] + dx, p[1] + dz];
      const v = open(q);
      if (!v || reached.has(key(q))) continue;
      if (inside(p) !== inside(q)) {
        const rim = inside(p) ? p : q,
          outside = inside(p) ? q : p;
        const sense = outside[0] < 0 ? -1 : 1;
        if (cut === (sense < 0 ? "west" : "east")) continue;
        const station = field.sample(...outside);
        const arm = field.ports.find((x) => x.kind === "road" && x.id === station.port);
        if (
          !arm ||
          key(arm.at) !== key(rim) ||
          key(arm.out) !== key([sense, 0]) ||
          !open([rim[0] - sense, rim[1]]) ||
          arm.y !== v.y ||
          t.y !== v.y
        )
          continue;
      } else if (!inside(p) && (!v.port || t.port !== v.port || v.y !== t.y)) continue;
      add(q);
    }
  }
  expect(queue.length).toBeLessThanOrEqual(154 * 36);
  return (at: Cell) => reached.has(key(at));
}

/** @param request - Recovered signed intent. @param field - Independently installed terrain.
 * @param kit - Existing receiving implementation. @returns Measured trips by bank,
 * not a new grant. Every optional receiver present in the recipe participates. */
export function measureFerry(request: SiteRequest, field: SiteFrontier, kit: SiteInstallation) {
  const { plan, growth } = field;
  const { districts, feeders, placed } = plan;
  const forge = placed.find((p) => p.id === "forge"),
    court = placed.find((p) => p.id === "court");
  if (!districts || !growth || !feeders || !forge || !court || !request.frontages)
    throw Error("Incomplete plan");
  expect(plan.placed).toHaveLength(2);
  expect(plan.avenue).toBeUndefined();
  expect(feeders).toHaveLength(2);
  expect([forge.width, forge.depth, court.width, court.depth]).toEqual([3, 5, 5, 3]);
  const span = ferry(request, field);
  const pages = new Set<string>(),
    pads = new Set<string>();
  const west = new Set<string>(),
    east = new Set<string>();
  const entries = districts.map(({ item: p, zone, port, front: entry }) => {
    const area = request.frontages?.find((q) => q.id === zone);
    const recipe = kit.stock.form(p.form);
    if (!area?.floors || !recipe) throw Error("Unknown signed receiver");
    expect(kit.metadata.isSubtype(recipe.type, area.type)).toBe(true);
    expect(p.floors >= area.floors[0] && p.floors <= area.floors[1]).toBe(true);
    expect([p.width, p.depth]).toEqual(zone === "bond" ? [3, 5] : [3, 3]);
    expect(front(p)).toEqual(entry);
    expect(field.sample(...entry)).toMatchObject({
      road: true,
      port,
      y: p.y,
      water: false,
      bridge: false,
    });
    const block = page(p.at);
    expect(growth.at(block)?.item).toEqual(p);
    expect(pages.has(key(block))).toBe(false);
    pages.add(key(block));
    // A foundation must fit on one page. Its construction apron may
    // spill over a page edge, but never over another owner's apron.
    const w = (p.width + 1) / 2,
      d = (p.depth + 1) / 2;
    for (let v = -d; v <= d; v++)
      for (let u = -w; u <= w; u++) {
        const at = turn(p, u, v);
        if (Math.abs(u) < w && Math.abs(v) < d) expect(page(at)).toEqual(block);
        expect(
          at[0] >= area.min[0] &&
            at[0] < area.end[0] &&
            at[1] >= area.min[1] &&
            at[1] < area.end[1],
        ).toBe(true);
        expect(pads.has(key(at))).toBe(false);
        pads.add(key(at));
      }
    const arm = field.ports.find((a) => a.kind === "road" && a.id === port);
    if (!arm) throw Error("Missing port");
    const onEast = zone === "bond";
    expect(arm.out).toEqual([onEast ? 1 : -1, 0]);
    expect(arm.at[1]).toBeGreaterThanOrEqual(onEast ? 20 : 7);
    expect(arm.at[1]).toBeLessThanOrEqual(onEast ? 28 : 14);
    (onEast ? east : west).add(port);
    return { entry, zone };
  });
  expect(pages.size).toBe(districts.length);
  expect(west.size).toBe(1);
  expect(east.size).toBe(1);
  expect(new Set(feeders.map((f) => f.port))).toEqual(new Set([...west, ...east]));
  for (const area of request.frontages) {
    const count = entries.filter((p) => p.zone === area.id).length;
    expect(count).toBeGreaterThanOrEqual(2);
    expect(count).toBeLessThanOrEqual(3);
  }
  for (const root of [forge, court]) {
    const start = front(root);
    expect(field.sample(...start)).toMatchObject({ road: true, water: false, bridge: false });
    const fromEast = root === court;
    for (const cut of ["none", "west", "east", "gap", "deck"] as const) {
      const has = flood(field, span, start, cut);
      expect(has(front(fromEast ? forge : court))).toBe(cut !== "deck");
      if (cut === "deck") expect(has(span.a)).not.toBe(has(span.b));
      for (const { entry, zone } of entries) {
        const onEast = zone === "bond";
        const lost =
          (cut === "deck" && onEast !== fromEast) ||
          (cut === "gap" && zone === "loft") ||
          (cut === "east" && onEast) ||
          (cut === "west" && !onEast);
        expect(has(entry), key(entry) + "/" + cut).toBe(!lost);
      }
    }
  }
  return { channel: span.channel, pages: pages.size };
}
