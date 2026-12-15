import {
  createResolver, LIMITS, openVectorGeneration, owner, pageBounds,
  type Bounds, type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, prepareExcavations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, relative, streets } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
/* eslint-disable no-restricted-imports -- Inspect a signed bank and native plot ownership without a new public API. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import type { PageInput } from "../../../asset-packs/generation/contracts";
import { corners, occupies, offset } from "../../../asset-packs/generation/urban/metric";
import { expand, touches } from "../../../asset-packs/generation/core/spatial";
import { riverPromenades } from "../../../asset-packs/generation/urban/river-promenade";
import { conflict } from "../../../asset-packs/generation/urban/wayside";
/* eslint-enable no-restricted-imports */

const resolve = createResolver([], { domain: "exterior" });
const example = russiaWorldExamples.find(e => e.map.seed === 23041);
if (!example) throw Error("Missing signed river-town example");
const map = example.map;

function survey(drawing: VectorMap, page: Page) {
  const { prepared, issues } = prepareMap(drawing);
  expect(issues).toEqual([]);
  if (!prepared) throw Error("Missing prepared signed map");
  expect(prepared.obligations).toHaveLength(0);
  const excavations = prepareExcavations(prepared.map, prepared.featuresFor);
  const at = (bounds: Bounds, candidate = prepared.featuresFor(bounds)) => {
    const surface = surfaceFor(candidate, excavations);
    return { bounds, map: candidate, surface, reservations: caveReservations(candidate, surface),
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }) };
  };
  const surveyAt = (p: XZ) => { const q = owner(p); return at(pageBounds(q), prepared.forPage(q)); };
  const box = at(pageBounds(page), prepared.forPage(page));
  const input: PageInput = { ...box, lod: 1, page, resolve, contextAt: prepared.contextAt };
  const plan = streets({ ...input, surveyAt, transitAt: at }, box.surface);
  const { layout } = publicWay(plan, input, box.surface);
  return { plan, layout, surface: box.surface, lots: frontages(plan, layout, box.surface) };
}

it("continues an authored lower river terrace in fit, unoccupied upper reaches only", () => {
  const seen = new Set<string>();
  let joints = 0;
  for (const z of [-2, -1, 0, 1]) {
    const page = { x: 2, z };
    const { plan, layout, surface, lots } = survey(map, page);
    const bank = lots.filter(p => p.promenade && p.roadWidth === 0);
    for (const lot of bank) {
      const here = owner(lot.at);
      if (here.x !== page.x || here.z !== page.z) continue;
      expect(seen.has(lot.id)).toBe(false);
      seen.add(lot.id);
      const loop = corners(lot.at, lot.yaw, lot.width, lot.depth);
      expect(plan.paved.some(({ run }) => occupies(loop, run))).toBe(false);
      const toe = offset(lot.at, lot.yaw, 0, lot.depth / 2);
      expect(surface.riverfrontAt(toe)).toBeGreaterThanOrEqual(0.35);
      expect(surface.riverfrontAt(offset(toe, lot.yaw, 0, 13))).toBeGreaterThanOrEqual(0.35);
      expect(surface.wetDistance(toe)).toBeGreaterThanOrEqual(23.74);
      expect(lot.promenade?.start && lot.promenade.end).toBe(false);
      for (const other of lots)
        if (other.corridor !== lot.corridor && touches(expand(lot.bounds, 0.2), other.bounds))
          expect(conflict(lot, other)).toBe(false);
      if (lot.promenade?.end) continue;
      const next = bank.find(q => q.block === lot.block && q.corridor === lot.corridor && q.station === lot.station + 1);
      if (!next) throw Error("Missing following river station");
      expect(next.promenade?.start).toBe(false);
      expect(relative(lot.at, lot.yaw, next.at).x).toBeCloseTo(lot.width, 6);
      expect(relative(lot.at, lot.yaw, next.at).z).toBeCloseTo(0, 6);
      joints++;
    }
    if (!bank.length) continue;
    const prior = lots.filter(p => !bank.includes(p));
    for (const reset of [{ region: "american" }, { density: 0 }, { riverfront: 0 }] as const) {
      const changed = { ...layout, contextAt: (p: XZ) => ({ ...layout.contextAt(p), ...reset }) };
      expect(riverPromenades(prior, plan, changed, surface, expand(layout.bounds, 32))).toHaveLength(0);
    }
    const unmarked = { ...layout, map: { ...layout.map, context: { ...layout.map.context, riverfront: 1 },
      features: layout.map.features.filter(f => !f.context?.riverfront) } };
    expect(riverPromenades(prior, plan, unmarked, surface, expand(layout.bounds, 32))).toHaveLength(0);
  }
  expect(joints).toBeGreaterThanOrEqual(3);
}, 20_000);

it("keeps native planted river paving on the urban shoulder with a continuous return to grade", async () => {
  const session = openVectorGeneration(map);
  const page = { x: 2, z: 0 }, lod = 1;
  const result = await session.page({ page, lod });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod, revision: 1, epoch: 1 } as const;
  expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
  const bank = result.instances.filter(i => i.id.includes("upper-bank"));
  const walks = bank.filter(i => i.classId === "public-paving");
  const trees = bank.filter(i => i.classId === "tree");
  expect(walks.length).toBeGreaterThanOrEqual(2);
  expect(trees.length).toBeGreaterThanOrEqual(walks.length);
  for (const tree of trees) expect(tree.at.y).toBeCloseTo(5.04, 4);
  for (const walk of walks) {
    expect(walk.at.y).toBeCloseTo(5, 4);
    const strip = walk.meshes.find(m => m.part === "avenue-walk");
    if (!strip) throw Error("Missing walk surface");
    const p = strip.positions;
    for (let i = 0; i <= 8; i++) {
      expect(p[i * 9 + 1]).toBeCloseTo(0, 5);
      expect(p[i * 9 + 4]).toBeCloseTo(0.04, 5);
      expect(Number(p[i * 9 + 5]) - Number(p[i * 9 + 8])).toBeGreaterThan(2.049);
    }
  }
}, 20_000);
