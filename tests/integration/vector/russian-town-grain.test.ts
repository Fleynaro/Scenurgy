import {
  createResolver, macroFeatures, pageBounds, type Area, type Bounds, type Context, type Line, type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { frontages, relative, streets } from "@scenurgy/generation-pack/urban";
import { describe, expect, it } from "vitest";

const id = "~auto:0:0:region";
const b0 = pageBounds({ x: 0, z: 0 });
const b1 = pageBounds({ x: -1, z: 0 });
const c: Context = { region: "russia", era: "modern", density: 0.71, cost: 0.42 };
const dry = {
  groundAt: () => 5, wetDistance: () => Infinity, waterAt: () => undefined,
};
const fixtures = [[101, "market", 68], [176, "estate", 87], [138, "linear", 79]] as const;
const map = (seed: number, context: Context = c, features: VectorMap["features"] = []): VectorMap =>
  ({ version: 1, mode: "exterior", seed, context, features });

/** Signed source vectors and flat-ground networking are separate proof
 * from rendered roads. Reuse production streets/frontages, not ID counts. */
function plan(drawing: VectorMap, bounds: Bounds, water = dry) {
  const fact = { ...drawing, features: [
    ...drawing.features, ...macroFeatures(drawing, bounds, drawing.features),
  ] };
  const local = { map: fact, bounds, reservations: [] };
  const surveys = streets({ ...local, surveyAt: () => ({ ...local, surface: water }) }, water);
  const town = surveys.towns.find((d) => d.zone.id === id);
  if (!town) throw Error("The candidate seed does not own an inferred city at the origin");
  return { town, surveys, local };
}

function lengths(rs: ReturnType<typeof streets>["kept"], source = id) {
  return rs.filter((r) => r.source === source)
    .map((r) => Math.hypot(r.a.x - r.b.x, r.a.z - r.b.z));
}

const pose = (p: XZ) => [Math.round(1000 * p.x), Math.round(1000 * p.z)].join(":");

/** Exact physical endpoints within one observed plan, without route-ID names.
 * Includes successful path degree and the longest connected component. */
function network(links: Iterable<readonly [string, string]>) {
  const nodes = new Map<string, Set<string>>();
  for (const [a, b] of links) {
    if (a === b) continue;
    const row = nodes.get(a) ?? new Set();
    const col = nodes.get(b) ?? new Set();
    row.add(b);
    col.add(a);
    nodes.set(a, row);
    nodes.set(b, col);
  }
  const remaining = new Set(nodes.keys());
  let main = 0, total = 0, crossings = 0;
  for (const row of nodes.values()) {
    total += row.size;
    if (row.size >= 3) crossings++;
  }
  while (remaining.size) {
    const a = remaining.values().next().value;
    if (a === undefined) break;
    const open = [a];
    remaining.delete(a);
    for (const p of open)
      for (const q of nodes.get(p) ?? [])
        if (remaining.delete(q)) open.push(q);
    main = Math.max(main, open.length);
  }
  return { stations: nodes.size, edges: total / 2, crossings, main };
}

/** Installed routes share transformed sockets at a junction. Parcel frontages
 * alone omit the receiving authored roads, connectors and the joint itself. */
function drivenNetwork(plan: ReturnType<typeof streets>) {
  return network(plan.pieces.flatMap((p) => {
    const sockets = p.route.nodes.map((at) => {
      const delta = relative({ x: 0, z: 0 }, -p.yaw, at);
      return pose({ x: p.at.x + delta.x, z: p.at.z + delta.z }) + ":" + String(Math.round(1000 * (p.at.y + at.y)));
    });
    return p.route.links.flatMap((e) => {
      const a = sockets[e.from], b = sockets[e.to];
      return a === undefined || b === undefined || e.transitOnly ? [] : [[a, b] as const];
    });
  }));
}

const describeRuns = (r: ReturnType<typeof streets>["kept"]) =>
  r.filter((e) => e.source === id).map((e) => [e.id, pose(e.a), pose(e.b), e.width] as const);

describe("autonomous Russian city morphology", () => {
  it("selects different actual street grain and still offers buildable parcels", () => {
    const statistics = fixtures.map(([seed, name, start]) => {
      const { town, surveys, local } = plan(map(seed), b0);
      expect(town.townGrain).toBe(name);
      expect(town.pitch).toBeGreaterThanOrEqual(start);
      expect(town.pitch).toBeLessThanOrEqual(start + 5);
      const meshless = frontages(surveys, { ...local, page: { x: 0, z: 0 }, lod: 2,
        contextAt: () => c, resolve: createResolver() }, dry);
      const lots = meshless.filter((l) => l.source === id);
      expect(lots.filter((l) => l.width >= 15 && l.depth >= 16).length).toBeGreaterThanOrEqual(2);
      expect(lots.some((l) => l.townGrain === name)).toBe(true);
      const graph = network(surveys.kept.filter((r) => r.source === id)
        .map((r) => [pose(r.a), pose(r.b)] as const));
      expect(graph.stations).toBeGreaterThan(8);
      expect(graph.crossings).toBeGreaterThan(1);
      const half = Math.max(town.radius * 1.6, 430);
      const bounds = {
        min: { x: town.center.x - half, z: town.center.z - half },
        max: { x: town.center.x + half, z: town.center.z + half },
      };
      const built = drivenNetwork(plan(map(seed), bounds).surveys);
      expect(built.main / built.stations, JSON.stringify({ seed, graph, built })).toBeGreaterThan(0.6);
      const links = lengths(surveys.kept).sort((a, b) => a - b);
      if (!links.length) throw Error("Missing measured streets");
      return { name, graph, fit: lots.length, metres: Math.round(links[Math.floor(links.length / 2)] ?? 0) };
    });
    expect(new Set(statistics.map(({ graph }) => JSON.stringify(graph))).size).toBe(3);
    expect((statistics[1]?.metres ?? 0) - (statistics[0]?.metres ?? 0)).toBeGreaterThan(7);
  }, 35_000);

  it("aligns the long avenue with real long land, keeping a shared signed edge through opposite requests", () => {
    const drawing = map(138);
    const r = plan(drawing, b0), l = plan(drawing, b1);
    const xy = r.town.zone.points.map((p) => relative(r.town.center, r.town.yaw, p));
    const spans = (axis: keyof XZ) => Math.max(...xy.map((p) => p[axis])) - Math.min(...xy.map((p) => p[axis]));
    expect(spans("x") / spans("z")).toBeGreaterThan(1.45);
    expect(r.town.yaw).toBe(l.town.yaw);
    const seen = new Map(describeRuns(l.surveys.kept).map(([id, a, b, w]) => [id, [a, b, w]]));
    let shared = 0;
    for (const [id, a, b, w] of describeRuns(r.surveys.kept)) {
      const other = seen.get(id);
      if (!other) continue;
      expect(other).toEqual([a, b, w]);
      shared++;
    }
    expect(shared).toBeGreaterThan(4);
    expect(describeRuns(plan(drawing, b1).surveys.kept)).toEqual(describeRuns(l.surveys.kept));
  }, 25_000);

  it("does not restyle America, medieval or explicit zero, and does not replace a named town network", () => {
    const ordinary = map(101, { era: "modern", density: .71 });
    const us = map(101, { ...ordinary.context, region: "american" });
    expect(macroFeatures(ordinary, b0, [])).toEqual(macroFeatures(us, b0, []));
    for (const era of ["medieval", "scifi"] as const)
      expect(macroFeatures(map(101, { era, region: "russia" }), b0, []))
        .toEqual(macroFeatures(map(101, { era }), b0, []));
    const zero = map(101, { ...c, density: 0 });
    expect(plan(zero, b0).surveys.kept.filter((r) => r.source === id)).toEqual([]);
    const saved: Area = { id: "enclosed-authored-plan", kind: "area", role: "city", points: [
      { x: -375, z: -350 }, { x: 369, z:-352 }, { x:370,z:340 }, { x:-365,z:345 },
    ] };
    const route: Line = {
      id: "signed-boulevard", kind: "line", role: "road", width: 12,
      points: [{ x: -268, z: 37 }, { x: 287, z: 37 }],
    };
    const planned = (region: "russia" | "american") =>
      streets({ map: map(101, { ...c, region }, [saved, route]), bounds: b0, reservations: [] }, dry);
    const ru = planned("russia");
    expect(ru.towns[0]?.townGrain).toBeUndefined();
    expect(ru.pieces.some((piece) => piece.source === route.id)).toBe(true);
    const local = (r: ReturnType<typeof streets>) =>
      r.kept.map((e) => [pose(e.a), pose(e.b), e.width]);
    expect(local(ru)).toEqual(local(planned("american")));
  }, 25_000);
});
