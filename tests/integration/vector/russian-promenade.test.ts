import {
  createResolver, LIMITS, macroFeatures, openVectorGeneration, owner, pageBounds,
  type Context, type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { surfaceFor, caveReservations } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, relative, streets } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
/* eslint-disable no-restricted-imports -- Survey physical verge geometry without exporting a placement API. */
import { offset } from "../../../asset-packs/generation/urban/metric";
import { promenadeStock } from "../../../asset-packs/generation/urban/promenade-stock";
import { expand, touches } from "../../../asset-packs/generation/core/spatial";
import { conflict } from "../../../asset-packs/generation/urban/wayside";
/* eslint-enable no-restricted-imports */

const resolve = createResolver([], { domain: "exterior" });

function survey(seed: number, page: Page) {
  const context: Context = { era: "modern", region: "russia", density: 0.71,
    urbanDetail: 0.85, warmth: 0.46, cost: 0.42 };
  const map: VectorMap = { mode: "exterior", version: 1, seed, context, features: [] };
  const terrain = (p: Page) => {
    const bounds = pageBounds(p);
    const known = { ...map, features: macroFeatures(map, bounds, []) };
    const surface = surfaceFor(known);
    return { map: known, bounds, surface, reservations: caveReservations(known, surface) };
  };
  const { surface, ...drawing } = terrain(page);
  const input = {
    ...drawing, page, lod: 1 as const, resolve, contextAt: () => context,
    surveyAt: (p: XZ) => terrain(owner(p)),
  };
  const plan = streets(input, surface);
  const layout = publicWay(plan, input, surface).layout;
  return { layout, plan, surface, context, lots: frontages(plan, layout, surface) };
}

it("adjoins real trimmed sidewalks, honours other parcels and keeps winter stems", () => {
  const seeds = new Set<number>();
  let joints = 0;
  for (const seed of [101, 138, 176]) {
    for (const x of [0, 1]) for (const z of [-1, 0, 1]) {
      const { plan, layout, lots } = survey(seed, { x, z });
      for (const p of lots) {
        if (!p.promenade || !touches(layout.bounds, p.bounds)) continue;
        seeds.add(seed);
        const road = plan.pieces.find(r => r.id === p.corridor);
        const link = road?.route.links[0];
        if (!road || !link) throw Error("Lost surveyed host road");
        const a = road.route.nodes[link.from], b = road.route.nodes[link.to];
        if (!a || !b) throw Error("Lost trimmed stations");
        for (const sign of [-1, 1]) {
          const lip = relative(road.at, road.yaw, offset(p.at, p.yaw, sign * p.width / 2, p.depth / 2));
          expect(Math.abs(lip.x)).toBeCloseTo(link.width / 2, 7);
          expect(lip.z).toBeGreaterThan(Math.min(a.z, b.z) + 3.99);
          expect(lip.z).toBeLessThan(Math.max(a.z, b.z) - 3.99);
        }
        for (const other of lots)
          if ((!other.promenade || other.corridor !== p.corridor) &&
              touches(expand(p.bounds, 0.2), other.bounds))
            expect(conflict(p, other)).toBe(false);
        if (!p.promenade.end) {
          const next = lots.find(q => q.promenade && q.block === p.block &&
            q.corridor === p.corridor && q.station === p.station + 1);
          if (!next) throw Error("Missing adjacent course");
          expect(next.promenade?.start).toBe(false);
          expect(relative(p.at, p.yaw, next.at).x).toBeCloseTo(p.width, 7);
          expect(relative(p.at, p.yaw, next.at).z).toBeCloseTo(0, 7);
          joints++;
        }
        const summer = promenadeStock(p, seed, 0.23);
        const winter = promenadeStock({ ...p, context: { ...p.context, winter: 1, snow: 1 } }, seed, 0.23);
        expect(winter).toEqual(summer.filter(s => s.options[0]?.classId !== "shrub"));
        for (const slot of summer.slice(1)) {
          const local = relative(p.at, p.yaw, slot.at);
          expect(local.z + slot.depth / 2).toBeLessThanOrEqual(5 - 2.05);
          expect(Math.abs(local.x) + slot.width / 2).toBeLessThanOrEqual(p.width / 2);
        }
      }
    }
  }
  expect(seeds.size).toBeGreaterThanOrEqual(2);
  expect(joints).toBeGreaterThan(0);
}, 20_000);

it("does not claim American, sparse, protected or detail-zero runs", () => {
  const { plan, surface, layout, lots, context } = survey(176, { x: 0, z: 0 });
  expect(lots.some(l => l.promenade)).toBe(true);
  for (const change of [{ region: "american" }, { density: 0.2 }, { urbanDetail: 0 }] as const) {
    const quiet = { ...layout, contextAt: () => ({ ...context, ...change }) };
    expect(frontages(plan, quiet, surface).some(p => p.promenade)).toBe(false);
  }
  const protectedArea = { ...layout, protectedLand: () => "protected field" };
  expect(frontages(plan, protectedArea, surface).some(p => p.promenade)).toBe(false);
}, 20_000);

it("resolves a planted Russian public walk rather than paving with rejected tree recipes", async () => {
  const example = russiaWorldExamples.find(e => e.map.seed === 176);
  if (!example) throw Error("Missing long-axis town");
  const live = openVectorGeneration(example.map);
  const page = { x: 0, z: 0 }, lod = 1;
  const result = await live.page({ page, lod });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod, revision: 1, epoch: 1 } as const;
  expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
  const group = result.instances.filter(i => i.id.includes('"promenade"'));
  const walks = group.filter(i => i.classId === "public-paving");
  const trees = group.filter(i => i.classId === "tree");
  expect(walks.length).toBeGreaterThanOrEqual(2);
  expect(trees.length).toBeGreaterThanOrEqual(walks.length);
  for (const tree of trees) {
    expect(owner(tree.at)).toEqual(page);
    expect(tree.meshes.length).toBeGreaterThan(0);
    expect(tree.at.y).toBeCloseTo(5.23, 5);
    expect(Number(tree.params?.radius) * 10).toBeCloseTo(Math.round(Number(tree.params?.radius) * 10), 8);
  }
}, 20_000);
