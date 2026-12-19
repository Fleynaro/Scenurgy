import assert from "node:assert/strict";
import { it } from "vitest";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type Bounds,
  type Context,
  type Lod,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- owner sampler and actual route projection used by the worker.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- identical signed stations, no approximate nearest-node weld.
import {
  distance,
  heading,
  interpolate,
  offset,
} from "../../../asset-packs/generation/urban/metric";
// eslint-disable-next-line no-restricted-imports -- actual physical motor lane allocation.
import {
  allocate,
  projectStreet,
} from "../../../asset-packs/generation/urban/projection";

const base: Context = {
  region: "russia",
  era: "modern",
  density: 0.71,
  urbanDetail: 0.85,
};
const city = (seed: number, context: Context = base): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context,
  features: [],
});
const pageKey = ({ x, z }: XZ) => x + ":" + z;
const vertex = ({ x, z }: XZ) =>
  Math.round(x * 1e5) + ":" + Math.round(z * 1e5);
const world = (p: RoadPiece, n: number) =>
  offset(p.at, p.yaw, p.route.nodes[n]!.x, p.route.nodes[n]!.z);

function survey(map: VectorMap) {
  const { prepared, issues } = prepareMap(map);
  assert(prepared, JSON.stringify(issues));
  const source = (bounds: Bounds) => {
    const map = prepared.featuresFor(bounds);
    return {
      bounds,
      map,
      surface: surfaceFor(map),
      reservations: [],
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
    };
  };
  const at = (bounds: Bounds) => {
    const t = source(bounds);
    return streets(
      {
        ...t,
        contextAt: prepared.contextAt,
        transitAt: source,
        surveyAt: (p) => source(pageBounds(owner(p))),
      },
      t.surface,
    );
  };
  return { at, contextAt: prepared.contextAt };
}

function assemble(map: VectorMap) {
  const layout = survey(map),
    wide = (p: RoadPiece) =>
      p.source === "~auto:0:0:region" &&
      p.route.links.some((r) => r.width === 18);
  const { pieces, issues } = layout.at({
    min: { x: -347, z: -347 },
    max: { x: 347, z: 347 },
  });
  assert.deepEqual(issues, []);
  const roads = pieces.filter((p) => wide(p) && p.classId === "road");
  const hubs = pieces.filter((p) => wide(p) && p.classId === "junction");
  const nodes = new Map<
    string,
    { p: XZ; stat: number; links: { r: RoadPiece; end: number }[] }
  >();
  for (const r of roads)
    for (const end of [0, 1]) {
      const p = world(r, end),
        key = vertex(p),
        n = nodes.get(key) ?? { p, stat: 0, links: [] };
      n.links.push({ r, end });
      nodes.set(key, n);
    }
  const junctions = new Map<RoadPiece, string[]>();
  for (const p of hubs) {
    const tips = p.route.links
      .filter((l) => l.width === 18)
      .map((l) => vertex(world(p, l.to)));
    junctions.set(p, tips);
    for (const tip of tips) {
      const n = nodes.get(tip);
      assert(n);
      n.stat++;
    }
  }
  assert([...nodes.values()].every((n) => n.stat + n.links.length === 2));
  const gates = hubs.filter((h) => junctions.get(h)?.length === 1);
  assert.equal(gates.length, 2);
  const first = vertex(
    world(gates[0]!, gates[0]!.route.links.find((l) => l.width === 18)!.to),
  );
  let guide = first,
    previous: RoadPiece | undefined;
  const order: { r: RoadPiece; a: XZ; b: XZ }[] = [];
  for (let i = 0; i < roads.length; i++) {
    const next = nodes.get(guide)?.links.find((l) => l.r !== previous);
    assert(next);
    const a = world(next.r, next.end),
      b = world(next.r, 1 - next.end);
    order.push({ r: next.r, a, b });
    previous = next.r;
    const at = vertex(b);
    const junction = [...junctions.values()].find((tips) => tips.includes(at));
    guide = junction?.find((v) => v !== at) ?? at;
  }
  assert.equal(new Set(order.map((o) => o.r)).size, roads.length);
  assert.equal(
    guide,
    vertex(
      world(gates[1]!, gates[1]!.route.links.find((l) => l.width === 18)!.to),
    ),
  );
  const extent = distance(gates[0]!.at, gates[1]!.at);
  return { ...layout, pieces, roads, hubs, gates, order, extent, wide };
}

type Tip = { p: XZ; readonly yaw: number };
function lane(center: XZ, yaw: number, lateral: number): Tip {
  return { p: offset(center, yaw, lateral, 0), yaw };
}
function between(a: Tip, b: Tip) {
  const handle = distance(a.p, b.p) * 0.35,
    u = offset(a.p, a.yaw, 0, handle),
    v = offset(b.p, b.yaw, 0, -handle);
  const n = Math.max(2, Math.ceil(distance(a.p, b.p) / 0.3));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      q = interpolate(a.p, u, t),
      w = interpolate(u, v, t),
      e = interpolate(v, b.p, t);
    return interpolate(interpolate(q, w, t), interpolate(w, e, t), t);
  });
}

function testCourse(
  grid: SurfaceGrid,
  points: readonly XZ[],
  expected: number,
) {
  let count = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!,
      length = distance(a, b);
    if (length < 1e-8) continue;
    const n = Math.ceil(length / 0.42),
      yaw = heading(a, b);
    for (let j = 0; j <= n; j++) {
      // The same car envelope in both directions: 1.64 m track and
      // 2.64 m wheelbase, not a ray down a suspicious centre mark.
      const p = interpolate(a, b, j / n);
      if (
        (i === 1 && (j / n) * length < 1.5) ||
        (i === points.length - 1 && (1 - j / n) * length < 1.5)
      )
        continue;
      for (const track of [-0.82, 0.82])
        for (const wheel of [-1.32, 1.32]) {
          const c = offset(p, yaw, track, wheel),
            at = grid.sample(c.x, c.z, expected);
          assert(
            at?.kind === "road" && Math.abs(at.y - expected) < 0.018,
            JSON.stringify({ c, at, yaw }),
          );
          count++;
        }
    }
  }
  return count;
}

async function check(map: VectorMap, lod: Lod, descendingOwners: boolean) {
  const plan = assemble(map);
  assert(plan.roads.length >= 3 && plan.extent > 220);
  assert(
    plan.pieces.some(
      (p) => p.classId === "road" && p.route.links[0]?.width === 8.8,
    ),
  );
  assert(
    plan.pieces.some(
      (p) => p.classId === "road" && p.route.links[0]?.width === 10.6,
    ),
  );
  const signed = [plan.gates[0]!.at, plan.gates[1]!.at];
  const portal = plan.gates.map((g) => {
    const axis = g.route.links.find((l) => l.width === 18)!;
    const into = heading(g.at, world(g, axis.to));
    const eligible = g.route.links.filter(
      (l) => l.width < 18 && l.width >= 8.8,
    );
    assert(eligible.length >= 2 && eligible.some((l) => l.width === 10.6));
    const candidates = eligible
      .map((l) => ({ l, tip: world(g, l.to) }))
      .sort(
        (a, b) =>
          Math.cos(heading(g.at, a.tip) - into) -
          Math.cos(heading(g.at, b.tip) - into),
      );
    const other = candidates[0];
    assert(other);
    const away = heading(g.at, other.tip);
    assert(Math.cos(away - into) < -0.72);
    const connected = plan.pieces.find(
      (r) =>
        r.classId === "road" &&
        r.route.links[0]?.width === other.l.width &&
        [0, 1].some((end) => vertex(world(r, end)) === vertex(other.tip)),
    );
    assert(
      connected,
      "The smaller approach must exist across its exact physical road socket",
    );
    const native = projectStreet(
      connected.route,
      plan.contextAt(connected.at),
      lod,
    );
    assert(
      native.ports.some((p) => p.surface === "road" && p.profile?.lanes === 2),
    );
    const { laneWidth } = allocate(other.l, plan.contextAt(g.at));
    return { ...other, away, connected, laneWidth };
  });
  const want = [...plan.roads, ...plan.hubs, ...portal.map((q) => q.connected)];
  const owners = new Map(want.map((r) => [pageKey(owner(r.at)), owner(r.at)]));
  const pages = [...owners.values()];
  if (descendingOwners) pages.reverse();
  const min = {
    x: Math.min(...pages.map((p) => pageBounds(p).min.x)),
    z: Math.min(...pages.map((p) => pageBounds(p).min.z)),
  };
  const max =
    Math.max(
      Math.max(...pages.map((p) => pageBounds(p).max.x)) - min.x,
      Math.max(...pages.map((p) => pageBounds(p).max.z)) - min.z,
    ) + 8;
  const grid = new SurfaceGrid({
    min,
    max: { x: min.x + max, z: min.z + max },
  });
  const worldGenerator = openVectorGeneration(map);
  const requested = new Set(want.map((r) => r.id)),
    found = new Set<string>();
  let geometry = 0;
  async function install(page: XZ) {
    const result = await worldGenerator.page({ page, lod, crop: grid.bounds });
    assert.deepEqual(result.issues, []);
    for (const p of result.instances)
      if (requested.has(p.id)) {
        assert.equal(p.providerId, "routes:network");
        found.add(p.id);
        for (const mesh of p.meshes) {
          for (const _ of grid.add(p, mesh)) {
            /* install real native stock */
          }
          geometry += mesh.indices.length;
        }
      }
  }
  for (const page of pages) await install(page);
  assert.deepEqual([...found].sort(), [...requested].sort());
  const totals: number[] = [];
  for (const reverse of [false, true]) {
    const order = reverse
      ? [...plan.order].reverse().map(({ r, a, b }) => ({ r, a: b, b: a }))
      : plan.order;
    const start = portal[reverse ? 1 : 0]!,
      finish = portal[reverse ? 0 : 1]!;
    const profile = allocate(plan.roads[0]!.route.links[0]!, base);
    assert.equal(profile.lanes, 4);
    let tyreContacts = 0;
    // The inner lane can enter/leave the smaller collector, unlike the
    // outer lane whose capacity is received by separate crossing streets.
    for (const outer of [false, true]) {
      const lateral = (outer ? 1.5 : 0.5) * profile.laneWidth;
      const sections = order.map(({ a, b }) => {
        const yaw = heading(a, b);
        return [lane(a, yaw, lateral), lane(b, yaw, lateral)] as const;
      });
      if (outer) {
        const start = sections[0]!,
          last = sections.at(-1)!;
        start[0].p = offset(start[0].p, start[0].yaw, 0, 2);
        last[1].p = offset(last[1].p, last[1].yaw, 0, -2);
      }
      const points: XZ[] = [];
      const append = (q: XZ) => {
        if (!points.length || distance(points[points.length - 1]!, q) > 1e-7)
          points.push(q);
      };
      if (!outer) {
        const yaw = start.away + Math.PI,
          tip = lane(start.tip, yaw, start.laneWidth * 0.5);
        append(offset(tip.p, yaw, 0, -8));
        append(tip.p);
        for (const q of between(tip, sections[0]![0])) append(q);
      }
      for (const [i, [a, b]] of sections.entries()) {
        append(a.p);
        append(b.p);
        const n = sections[i + 1];
        if (n) for (const q of between(b, n[0])) append(q);
      }
      if (!outer) {
        const tip = lane(finish.tip, finish.away, finish.laneWidth * 0.5);
        for (const q of between(sections.at(-1)![1], tip)) append(q);
        append(offset(tip.p, finish.away, 0, 8));
      }
      tyreContacts += testCourse(grid, points, plan.roads[0]!.at.y);
    }
    const p = order[0]!,
      mid = interpolate(p.a, p.b, 0.5),
      yaw = heading(p.a, p.b);
    for (const lateral of [-8, +8]) {
      const q = offset(mid, yaw, lateral, 0);
      assert.equal(grid.sample(q.x, q.z)?.kind, "walk");
    }
    assert(tyreContacts > 3500);
    totals.push(tyreContacts);
  }
  return {
    seed: map.seed,
    lod,
    descendingOwners,
    meters: plan.extent,
    blocks: plan.roads.length,
    hubs: plan.hubs.length,
    owners: pages.length,
    geometry,
    totals,
    signed: signed.map(({ x, z }) => [x, z]),
    routeIds: want.map((r) => r.id),
  };
}

for (const [seed, lod, reverse] of [
  [110, 1, false],
  [149, 2, true],
] as const)
  it(
    "connects a context-selected four-lane collector in native World seed " +
      seed,
    async () => {
      // Actual Mid/Far geometry on different street grains, different tile
      // orders, and a continuous contact path in both travel directions.
      await check(city(seed), lod, reverse);
    },
    45000,
  );

it("retains quiet stock, medieval streets, and the existing six-lane capital", () => {
  for (const map of [
    city(101),
    city(138),
    city(176),
    city(110, { ...base, era: "medieval" }),
    city(110, { ...base, density: 0.55 }),
  ]) {
    const pieces = survey(map).at({
      min: { x: -347, z: -347 },
      max: { x: 347, z: 347 },
    }).pieces;
    assert(
      !pieces.some(
        (p) =>
          p.source === "~auto:0:0:region" &&
          p.route.links.some((r) => r.width === 18),
      ),
    );
  }
  const capital = russiaWorldExamples.find((s) =>
    s.name.endsWith("Capital avenue"),
  );
  assert(capital);
  const p = survey(capital.map).at({
    min: { x: -347, z: -430 },
    max: { x: 359, z: 232 },
  }).pieces;
  assert.equal(
    p.filter(
      (v) => v.classId === "road" && v.route.links.some((l) => l.width === 24),
    ).length,
    3,
  );
});

it("keeps the operating filling-station gate while widening the adjacent blocks", async () => {
  const page = { x: -1, z: -2 },
    lod = 2;
  const result = await openVectorGeneration(city(149)).page({
    page,
    lod,
    crop: pageBounds(page),
  });
  assert.deepEqual(result.issues, []);
  const id = JSON.stringify([
    "streets",
    "~auto:0:0:region",
    "parcel",
    0,
    -3,
    "w",
    1,
  ]);
  const station = result.instances.find((p) => p.id === id);
  const table = result.instances.find((p) => p.id === id + ":paving");
  assert.equal(station?.classId, "filling-station");
  assert.equal(station?.params?.islands, 3);
  assert(station && table && table.params?.layout === "fuel-crossing");
  assert.equal(table.params.aisle, 3);
  assert(
    Math.abs(station.at.x + 33.52177) < 0.00005 &&
      Math.abs(station.at.z + 158.67193) < 0.00005,
  );
  const retained = result.instances.filter(
    (p) => p.classId === "road" && p.providerId === "routes:network",
  );
  const contact = new SurfaceGrid(pageBounds(page));
  for (const p of [table, ...retained])
    for (const m of p.meshes)
      for (const _ of contact.add(p, m)) {
        /* Native contact surfaces. */
      }
  const at = (x: number, z: number) => {
    const p = offset(table.at, table.yaw, x, z);
    return contact.sample(p.x, p.z, 5.23);
  };
  let touches = 0;
  // The original two tire paths are supported from the accessible forecourt
  // right across its lowered kerb and onto the original two-lane carriageway.
  for (const lateral of [3.82, 2.18])
    for (let station = 0.025; station < 6.2; station += 0.025) {
      const support = at(lateral, station);
      assert(
        support &&
          Math.abs(
            support.y -
              (5.23 - 0.15 * Math.min(1, Math.max(0, (station - 1.15) / 1.85))),
          ) < 0.013,
      );
      if (station >= 3.15) assert.equal(support.kind, "road");
      touches++;
    }
  assert(touches > 475);
  assert(
    retained.some(
      (p) =>
        p.params?.width === 10.6 &&
        p.meshes.some((m) =>
          m.surfaces?.some((s) => s.part.includes("drive-ramp")),
        ),
    ),
  );
  assert.equal(
    result.instances.filter((p) => p.classId === "apartment").length,
    6,
  );
  assert.equal(
    result.instances.filter((p) => p.classId === "commercial").length,
    2,
  );
}, 30000);

it("leaves an explicitly placed parcel at the old kerb instead of paving through it", async () => {
  const map = city(110),
    road = assemble(map).order[1]!;
  const yaw = heading(road.a, road.b);
  const point = offset(interpolate(road.a, road.b, 0.5), yaw, 7.7, 0);
  const draft: VectorMap = {
    ...map,
    features: [
      {
        kind: "point",
        role: "object",
        id: "Existing-kerb-parcel",
        at: point,
        yaw,
        need: {
          classId: "public-paving",
          params: { width: 2.5, depth: 3.0, rise: 0.2 },
        },
      },
    ],
  };
  const world = await openVectorGeneration(draft).page({
    page: owner(point),
    lod: 2,
  });
  assert.deepEqual(world.issues, []);
  const saved = world.instances.find(
    (p) => p.id === "pin:Existing-kerb-parcel",
  );
  // Author coordinates are canonical millimetres in the worker. A two-axis rounding shift is at most 0.7072 mm.
  assert(
    saved &&
      saved.classId === "public-paving" &&
      distance(saved.at, point) < 0.00071,
  );
  const grid = new SurfaceGrid(pageBounds(owner(point)));
  for (const item of world.instances.filter(
    (i) => i.providerId === "routes:network",
  ))
    for (const mesh of item.meshes)
      for (const _ of grid.add(item, mesh)) {
        /* Compare the actual installed road surface. */
      }
  assert.equal(grid.sample(point.x, point.z), undefined);
}, 30000);
