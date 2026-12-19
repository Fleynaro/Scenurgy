import { legacyCourtFeatures } from "./estate-court-fixture";
import { expect, it } from "vitest";
import {
  createResolver, LIMITS, openVectorGeneration, pageBounds, type Instance,
  type Page, type VectorMap,
} from "@scenurgy/generation-pack";
import { panelDoors } from "@scenurgy/generation-pack/providers";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { clearWalk, frontages, publicWay, relative, streets } from "@scenurgy/generation-pack/urban";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles, type EnvelopeCache } from "../../../apps/client/games/drive/obstacles";
import type { GroundBlock } from "../../../apps/client/games/drive/contact";
// eslint-disable-next-line no-restricted-imports -- actual authored masks on the surveyed lot.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- inspect fallback before native projection.
import { massingOptions } from "../../../asset-packs/generation/urban/infill";
// eslint-disable-next-line no-restricted-imports -- sample in the native yard's frame.
import { address, offset } from "../../../asset-packs/generation/urban/metric";

const context = {
  era: "modern", region: "russia", density: 0.71, cost: 0.42, urbanDetail: 0.85, warmth: 0.46,
} as const;
const city = (seed: number): VectorMap => ({ version: 1, mode: "exterior", seed, context, features: legacyCourtFeatures(seed) });
const id = (x: number, z: number, side: string) => address("~auto:0:0:region", "parcel", x, z, side, 1);
const home = id(1, -1, "s");
const page = { x: 0, z: -2 };

const plots = [
  { seed: 162, pages: [page], plot: home, floors: [4, 8, 4], walk: 1.9 },
  { seed: 194, pages: [{x:-1,z:-1}], plot: id(-1, -2, "s"), floors: [5, 5, 5], walk: 1.72 },
  { seed: 273, pages: [page], plot: id(1, -2, "n"), floors: [5, 5, 9], walk: 1.9 },
  // The roadway is owned by a different page from all three buildings.
  { seed: 237, pages: [{x:1,z:-2}, {x:1,z:-1}], plot: id(1, -2, "n"), floors: [5, 5, 5], walk: 1.9 },
] as const;

async function collect(seed: number, pages: readonly Page[], lod: 0 | 1 | 2) {
  const session = openVectorGeneration(city(seed));
  const rows: Instance[] = [];
  for (const p of pages) {
    const result = await session.page({page: p, lod});
    expect(result.issues).toEqual([]);
    const stamp = {page:p, lod, epoch:1, revision:1};
    const bytes = packetBytes(readPacket({stamp, result, elapsedMs:0}, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    rows.push(...result.instances);
  }
  expect(new Set(rows.map(i => i.id)).size).toBe(rows.length);
  return rows;
}

/** The mesh is the authority, not a planned trim or a nominal drive width.
 * Inspect both sides of the actual four-corner public ramp. */
function verifyRamp(rows: Instance[], lane: Instance, end: number) {
  const mouth = offset(lane.at, lane.yaw, 0, end);
  const ramp = [];
  for (const road of rows) if (road.classId === "road") {
    for (const m of road.meshes) for (const p of m.surfaces ?? []) if (p.part.includes("drive-ramp")) {
      for (let j = p.firstIndex; j < p.firstIndex + p.indexCount; j++) {
        const k = 3 * Number(m.indices[j]);
        const knot = offset(road.at, road.yaw, Number(m.positions[k]), Number(m.positions[k + 2]));
        const q = relative(mouth, lane.yaw, knot);
        if (Math.abs(q.z) < 2.2 && Math.abs(q.x) < 2)
          ramp.push({ ...q, y: road.at.y + Number(m.positions[k + 1]) });
      }
    }
  }
  for (const side of [-1, 1]) {
    const cheek = ramp.filter(v => Math.abs(v.x - side * 1.9) < 0.0001);
    expect(cheek.some(v => Math.abs(v.z) < 0.0001 && Math.abs(v.y - 5.23) < 0.0001)).toBe(true);
    expect(cheek.some(v => v.z >= 1.399 && Math.abs(v.y - 5.08) < 0.0001)).toBe(true);
  }
}

for (const site of plots) it("links all four stair doors and an independent drive on " + String(site.seed), async () => {
  for (const lod of site.seed === 162 ? [0,1,2] as const : [1] as const) {
    const rows = await collect(site.seed, site.pages, lod);
    const group = rows.filter(r => r.id.startsWith(site.plot + ":inward-block:"));
    const bars = group.filter(i => i.classId === "apartment").sort((a,b) => a.id < b.id ? -1 : 1);
    expect(bars.map(b => b.params?.floors)).toEqual(site.floors);
    expect(group.filter(i => i.id.includes(":spur"))).toHaveLength(4);
    expect(group.filter(i => i.id.includes(":base"))).toHaveLength(3);
    const drive = group.find(i => i.id.endsWith(":drive"));
    if (!drive) throw Error("No service head");
    expect(drive.params).toMatchObject({layout:"service-drive", width:5.6, shortCourt:true});
    const end = Number(drive.params?.depth) / 2;
    const table = end - Number(drive.params?.apron);
    verifyRamp(rows, drive, end);
    const grid = new SurfaceGrid(pageBounds(site.pages[0]));
    const cache: EnvelopeCache = new WeakMap();
    const blocks: GroundBlock[] = [];
    for (const item of rows) {
      if (item.classId === "public-paving" || item.classId === "road")
        for (const mesh of item.meshes) Array.from(grid.add(item, mesh));
      for (const b of obstacles(item, cache)) if (b && b.yMax > 5.31 && b.yMin < 7.33) blocks.push(b);
    }
    const failures: string[] = [];
    const check = (sx: number, sz: number, kind?: "road" | "walk") => {
      const p = offset(drive.at, drive.yaw, sx, sz);
      const touch = grid.sample(p.x, p.z, 5.23);
      const blocked = blocks.find(b => {
        const q = relative(b, b.yaw, p);
        return Math.abs(q.x) < b.halfWidth + 0.04 && Math.abs(q.z) < b.halfLength + 0.04;
      });
      if (!touch || (kind && touch.kind !== kind) || blocked ||
          (sz < end && Math.abs(touch.y - 5.23) > 0.02) || touch.y < 5.075 || touch.y > 5.235)
        failures.push(JSON.stringify({sx, sz, kind, touch, blocked}));
    };
    // Two full side paths meet behind the bay. Never count road asphalt
    // under a spur as continuous walking contact.
    const back = -end - clearWalk / 2;
    const line = 2.8 + site.walk / 2;
    for (const side of [-1,1]) {
      const path = group.find(i => i.id.endsWith(":walk" + String(side)));
      expect(Number(path?.params?.width)).toBeCloseTo(site.walk);
      for (const dx of [-0.64,0,0.64])
        for (let v = back; v < end + 0.55; v += 0.1) check(side*line + dx, v, "walk");
    }
    for (let h = -line; h < line; h += 0.1) check(h, back, "walk");
    for (const bar of bars) {
      const side = Math.round(-Math.sin(bar.yaw - drive.yaw));
      const doors = panelDoors({
        id:bar.id, seed:site.seed, lod, classId:bar.classId, providerId:bar.providerId,
        ...(bar.params && {params:bar.params}),
      });
      expect(doors).toHaveLength(side ? 1 : 2);
      for (const door of doors ?? []) {
        const toe = relative(drive.at, drive.yaw, offset(bar.at, bar.yaw, ...door.approach));
        for (let k = 0; k <= 32; k++) {
          const t = k / 32;
          if (side) check(toe.x + (side*line - toe.x)*t, toe.z, "walk");
          else check(toe.x, toe.z + (back - toe.z)*t, "walk");
        }
      }
    }
    // Trace an actual vehicle sweep across the road cut, pedestrian table,
    // sinusoidal neck, and the 5.6 x 6.4 m reversing head, not a through road.
    for (let v = -end + 0.03; v < end + 2; v += 0.1) {
      const t = Math.max(0, Math.min(1, (v + end - 6.4) / (table + end - 6.4)));
      const axis = Number(drive.params?.side) * 0.62 * Math.sin(Math.PI * t) ** 2;
      for (const dx of [-1.4,0,1.4])
        check(axis + dx, v, v > end ? undefined : v < table || v > table + clearWalk ? "road" : "walk");
      if (v < 6.4 - end) for (const cheek of [-2.74,2.74]) check(cheek, v, "road");
    }
    expect(failures.slice(0, 5), "Disconnected " + String(site.seed) + "/" + String(lod)).toEqual([]);
  }
}, 45000);

/** Re-evaluate the ordinary programme on the same physical frontage, not
 * a detached test prefab. Water, historical land and requested densities
 * are resolved through the editor's production prepareMap path. */
function survey(map: VectorMap, closeBank = false) {
  const {prepared} = prepareMap(map);
  if (!prepared) throw Error("Bad block fixture");
  const local = prepared.forPage(page);
  const surface = surfaceFor(local);
  const input = {
    page, map:local, bounds:pageBounds(page), lod:1 as const, contextAt:prepared.contextAt,
    reservations:caveReservations(local,surface), resolve:createResolver(),
    ...(prepared.protectedLand && {protectedLand:prepared.protectedLand}),
  };
  const plan = streets(input, surface);
  const layout = publicWay(plan, input, surface).layout;
  const lots = frontages(plan, layout, surface);
  const lot = lots.find(l => l.id === home);
  if (!lot?.driveFront) return {bars:[], surface, prepared};
  const road = lot.driveFront;
  const frontage = closeBank ? {
    ...lot, driveFront:{...road, route:{...road.route,
      links:road.route.links.map(l => ({...l, walks:[0,0] as const})),
    }},
  } : lot;
  const bars = [...massingOptions(frontage, layout, {lots,plan,surface})]
    .map(r => r.slot).filter(s => s.id.startsWith(home + ":inward-block:bar"));
  return {bars, surface, prepared};
}

it("does not reserve three buildings over a missing walk, a quiet district or an authored river", () => {
  const map = city(162);
  const {bars} = survey(map);
  expect(bars).toHaveLength(3);
  const wing = bars.find(b => b.id.endsWith("bar1"));
  if (!wing) throw Error("Missing wing");
  expect(survey(map, true).bars).toHaveLength(0);
  for (const patch of [{density:0.27}, {urbanDetail:0}, {centrality:0.91}])
    expect(survey({...map,context:{...context,...patch}}).bars).toHaveLength(0);
  const {x,z} = wing.at;
  const district = survey({...map, features:[{
    id:"quiet", kind:"area", role:"context", context:{density:0},
    points:[{x:x-0.2,z:z-0.2},{x:x+0.2,z:z-0.2},{x:x+0.2,z:z+0.2},{x:x-0.2,z:z+0.2}],
  }]});
  expect(district.prepared.contextAt(wing.at).density).toBe(0);
  expect(district.bars).toHaveLength(0);
  const wet = survey({...map, features:[{
    id:"stream", kind:"line", role:"river", width:14, points:[{x,z:z-55},{x,z:z+55}],
  }]});
  expect(wet.surface.waterAt(wing.at)).toBeDefined();
  expect(wet.bars).toHaveLength(0);
});
