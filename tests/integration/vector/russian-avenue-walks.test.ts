import { expect, it } from "vitest";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type Context,
  type Lod,
  type Page,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- Use the worker's signed inputs, not an artificial road graph.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Measure the live lane allocation before inspecting its native triangles.
import { allocate } from "../../../asset-packs/generation/urban/projection";

const capital = russiaWorldExamples.find((i) => i.name.endsWith("Capital avenue"))?.map;
if (!capital) throw Error("Missing Capital avenue");
const city = capital;
const coordinate = (x: number, z: number) => ({ x, z });
const layout = [
  { seed: 138, width: 24, page: coordinate(1, -3), at: coordinate(176, -275), side: -1, lod: 1 },
  { seed: 261, width: 18, page: coordinate(2, -1), at: coordinate(285, -73), side: -1, lod: 2 },
  { seed: 909, width: 24, page: coordinate(-2, 1), at: coordinate(-228, 203), side: 1, lod: 1 },
] as const;

/** @param seed - Editable independent city seed. @param change - Optional regional/play-direction override.
 * @returns The existing Capital plan or a second irregular authored city boundary, not a bespoke avenue. */
function drawing(seed: number, change?: Context): VectorMap {
  return {
    ...city,
    seed,
    context: { ...city.context, ...change },
    features:
      seed === city.seed
        ? city.features
        : [
            {
              id: "Independent-avenue",
              kind: "area",
              role: "city",
              points: [
                { x: -530, z: -530 },
                { x: 490, z: -574 },
                { x: 554, z: -304 },
                { x: 512, z: 545 },
                { x: -529, z: 560 },
                { x: -581, z: 250 },
              ],
            },
          ],
  };
}

/** @param map - Director's complete admitted map. @param page - Observer signed owner.
 * @returns A real junction survey with the same cross-page clearance and stock lookup as the worker. */
function scan(map: VectorMap, page: Page) {
  const { prepared, issues } = prepareMap(map);
  if (!prepared) throw Error(JSON.stringify(issues));
  const local = prepared.forPage(page),
    ground = surfaceFor(local);
  return streets(
    {
      bounds: pageBounds(page),
      map: local,
      reservations: caveReservations(local, ground),
      contextAt: prepared.contextAt,
      ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }),
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
      transitAt(bounds) {
        const m = prepared.featuresFor(bounds),
          s = surfaceFor(m);
        return { bounds, map: m, reservations: caveReservations(m, s), surface: s };
      },
    },
    ground,
  );
}

/** @param item - Local native road transform. @param x - Lateral metres. @param z - Along the road.
 * @returns Signed metre point from the same clipped socket frame in either observer. */
function world(item: RoadPiece, x: number, z: number) {
  const c = Math.cos(item.yaw),
    s = Math.sin(item.yaw);
  return { x: item.at.x + x * c + z * s, z: item.at.z + z * c - x * s };
}
const gap = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);

for (const setup of layout)
  it(`keeps every through lane, two different kerbs and both signed mouths, ${String(setup.seed)}`, async () => {
    const { seed, page, width, at, side, lod } = setup,
      map = drawing(seed);
    const plan = scan(map, page);
    expect(plan.issues).toEqual([]);
    const road = plan.pieces.find(
      (p) => p.classId === "road" && p.route.links[0]?.width === width && gap(p.at, at) < 1.6,
    );
    if (!road) throw Error("Missing generated avenue in source drawing");
    const link = road.route.links[0],
      expected = side < 0 ? ([2.4, 1.6] as const) : ([1.6, 2.4] as const);
    if (!link) throw Error("Missing avenue carriageway");
    expect(link.walks).toEqual(expected);
    const original = allocate({ from: 0, to: 1, width });
    const section = allocate(link);
    expect([section.lanes, section.laneWidth, section.shoulder]).toEqual([
      original.lanes,
      original.laneWidth,
      original.shoulder,
    ]);
    expect(section.lanes).toBe(width === 24 ? 6 : 4);

    const nodes = road.route.nodes,
      near = nodes[link.from],
      far = nodes[link.to];
    if (!near || !far) throw Error("Missing native avenue sockets");
    const ends = [near, far].map((n) => world(road, n.x, n.z));
    const mates = ends.map((end, i) => {
      const hub = plan.pieces.find(
        (p) =>
          p.classId === "junction" &&
          p.route.links.some((l) => {
            const to = p.route.nodes[l.to];
            return l.width === width && !!to && gap(end, world(p, to.x, to.z)) < 0.00005;
          }),
      );
      if (!hub) throw Error("Native avenue does not have a receiving hub");
      const arm = hub.route.links.find((l) => {
        const to = hub.route.nodes[l.to];
        return l.width === width && !!to && gap(end, world(hub, to.x, to.z)) < 0.00005;
      });
      expect(arm?.walks).toEqual(i === 0 ? expected : [...expected].reverse());
      return hub;
    });

    // Signed owners and a redeclared feature order see the same uncropped links.
    const observers = [
      { x: page.x - 1, z: page.z },
      { x: page.x + 1, z: page.z },
      { x: page.x, z: page.z - 1 },
      { x: page.x, z: page.z + 1 },
    ];
    const visible = observers
      .map((observer) =>
        scan({ ...map, features: [...map.features].reverse() }, observer).pieces.find(
          (p) => p.id === road.id,
        ),
      )
      .filter((i) => i !== undefined);
    expect(visible.length).toBeGreaterThan(0);
    for (const match of visible) expect(match).toEqual(road);

    const instances = await native(map, lod, [road, ...mates]);
    const grid = new SurfaceGrid({
      min: { x: road.at.x - 160, z: road.at.z - 160 },
      max: { x: road.at.x + 160, z: road.at.z + 160 },
    });
    for (const item of instances) for (const mesh of item.meshes) Array.from(grid.add(item, mesh));
    const center = (expected[0] - expected[1]) / 2,
      half = width / 2;
    const laneCentres = Array.from(
      { length: section.lanes },
      (_, i) => center + (i + 0.5 - section.lanes / 2) * section.laneWidth,
    );
    let wheel = 0,
      paving = 0;
    // Continue all wheel paths one metre into both actual hubs, not just
    // into the footprint of a standalone road. Both tyres must be supported.
    for (let z = near.z - 1; z <= far.z + 1; z += 0.5) {
      for (const x of laneCentres)
        for (const tyre of [-0.75, 0.75]) {
          const p = world(road, x + tyre, z);
          expect(grid.sample(p.x, p.z)?.kind, [seed, lod, x, z].join(":")).toBe("road");
          wheel++;
        }
      if (z < near.z + 1 || z > far.z - 1) continue;
      for (const edge of [-1, 1]) {
        const p = world(road, edge * (half - 2), z);
        expect(grid.sample(p.x, p.z)?.kind).toBe(edge === side ? "walk" : "road");
        const outer = world(road, edge * (half - 0.42), z);
        expect(grid.sample(outer.x, outer.z)?.kind).toBe("walk");
        paving += 2;
      }
    }
    expect(wheel).toBeGreaterThan(600);
    expect(paving).toBeGreaterThan(150);
    console.log("Native avenue", seed, page, width, lod, side, {
      wheel,
      paving,
      at: road.at,
      yaw: road.yaw,
    });
  }, 30000);

/** @param map - Authored source. @param lod - Physical display tier to verify.
 * @param pieces - Centre road and both true receiving hubs. @returns Only matching indexed engine instances. */
async function native(map: VectorMap, lod: Lod, pieces: readonly RoadPiece[]) {
  const run = openVectorGeneration(map),
    ids = new Set(pieces.map((p) => p.id));
  const pages = new Map(
    pieces.map((p) => {
      const page = owner(p.at);
      return [JSON.stringify(page), page];
    }),
  );
  const content = await Promise.all([...pages.values()].map((page) => run.page({ page, lod })));
  for (const p of content) expect(p.issues).toEqual([]);
  const instances = content.flatMap((p) => p.instances.filter((i) => ids.has(i.id)));
  expect(new Set(instances.map((i) => i.id))).toEqual(ids);
  return instances;
}

it("leaves American, explicitly requested and authored wide-road banks at their old section", () => {
  const base = drawing(138);
  const ru = layout[0];
  const baseline = scan(base, ru.page).pieces.find(
    (p) => p.classId === "road" && p.route.links[0]?.width === 24 && gap(p.at, ru.at) < 1.6,
  );
  expect(baseline?.route.links[0]?.walks).toEqual([2.4, 1.6]);
  const specified = scan(
    drawing(138, { walkLeftDemand: 0, walkRightDemand: 1 }),
    ru.page,
  ).pieces.find((p) => p.id === baseline?.id);
  expect(specified?.route.links[0]?.width).toBe(24);
  expect(specified?.route.nodes).toEqual(baseline?.route.nodes);
  expect(specified?.route.links[0]?.walks).toBeUndefined();
  const rail = scan(base, { x: 0, z: -3 }).pieces.find(
    (p) =>
      p.classId === "road" && p.route.links[0]?.width === 24 && gap(p.at, { x: 59, z: -310 }) < 1.6,
  );
  expect(rail?.route.tram?.length).toBeGreaterThan(0);
  expect(rail?.route.links[0]?.walks).toBeUndefined();
  const us = scan(drawing(138, { region: "american" }), ru.page).pieces.filter(
    (p) => p.classId === "road" && p.route.links[0]?.width === 18,
  );
  expect(us.length).toBeGreaterThan(0);
  for (const p of us) expect(p.route.links[0]?.walks).toBeUndefined();
  const mixed = russiaWorldExamples.find((i) => i.name.endsWith("Staggered market junctions"))?.map;
  if (!mixed) throw Error("Missing editable staggered road control");
  const authored = scan(mixed, { x: -1, z: 0 }).pieces.filter(
    (p) =>
      p.classId === "road" &&
      p.route.links[0]?.width === 18 &&
      mixed.features.some((f) => f.id === p.source && f.kind === "line" && f.role === "road"),
  );
  expect(authored.length).toBeGreaterThan(0);
  for (const p of authored) expect(p.route.links[0]?.walks).toBeUndefined();
});

it("lets sustained occupied frontage override the inward bank without changing traffic", () => {
  const entry = layout[1],
    map = drawing(entry.seed);
  const road = scan(map, entry.page).pieces.find(
    (p) =>
      p.classId === "road" && p.route.links[0]?.width === entry.width && gap(p.at, entry.at) < 1.6,
  );
  if (!road) throw Error("Missing direct control boulevard");
  const bank = (lo: number, hi: number) => [
    world(road, lo, -110),
    world(road, hi, -110),
    world(road, hi, 110),
    world(road, lo, 110),
  ];
  const painted: VectorMap = {
    ...map,
    features: [
      ...map.features,
      {
        id: "Loading-frontage",
        kind: "area",
        role: "context",
        points: bank(-24, -15),
        context: { landUse: "service", density: 0.35, centrality: 0.18 },
      },
      {
        id: "Active-frontage",
        kind: "area",
        role: "context",
        points: bank(15, 24),
        context: { landUse: "mixed", density: 0.86, centrality: 0.7 },
      },
    ],
  };
  const contrasted = scan(painted, entry.page).pieces.find((p) => p.id === road.id);
  const l = contrasted?.route.links[0];
  expect(contrasted?.route.nodes).toEqual(road.route.nodes);
  expect(l?.walks).toEqual([1.4, 2.6]);
  if (!l) throw Error("Context changed the original road");
  expect(allocate(l).lanes).toBe(4);
  expect(allocate(l).laneWidth).toBe(3.375);
});
