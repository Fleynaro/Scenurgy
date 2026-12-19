import { expect, it } from "vitest";
import {
  createResolver, LIMITS, openVectorGeneration, type Instance, type ResolveRequest,
} from "@scenurgy/generation-pack";
import { panelDoors, regionalSkyline } from "@scenurgy/generation-pack/providers";
import { panelTiles, relative, routeProviders } from "@scenurgy/generation-pack/urban";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { windowBounds } from "../../../apps/client/generation/window";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
/* eslint-disable no-restricted-imports -- Exercise the private admission gate, not a second implementation. */
import type { Parcel } from "../../../asset-packs/generation/urban/frontage";
import { panelCourt } from "../../../asset-packs/generation/urban/panel";
import { entryIntent } from "../../../asset-packs/generation/urban/entry-garden";
import { threeStairOffer } from "../../../asset-packs/generation/urban/three-stair";
import { offset } from "../../../asset-packs/generation/urban/metric";
/* eslint-enable no-restricted-imports */

const context = {
  era: "modern", region: "russia", density: 0.71, cost: 0.42, urbanDetail: 0.85, warmth: 0.46,
} as const;
const lot = {
  id: "straight", source: "street", at: { x: 37, z: 42 }, yaw: 0.37, context,
  width: 32, roadWidth: 8, depth: 33, verge: 4.1, kerbReach: 0.4, pavingWidth: 34,
  station: 0, count: 1, block: 1, corridor: "estate", returns: [],
  density: 0.71, centerScore: 0.5, urbanity: 1, village: false, court: false, exposed: false,
  bounds: { min: { x: 7, z: 12 }, max: { x: 67, z: 72 } },
} as const satisfies Parcel;
const r = {
  id: lot.id, seed: 2092073378, classId: "apartment", providerId: "russia.khrushchyovka",
  frontage: "private", context, lod: 1, maxWidth: lot.width, maxDepth: lot.depth,
} as const satisfies ResolveRequest;
const resolve = createResolver(routeProviders, { domain: "exterior" });

it("preserves pinned and ordinary pairs, small settlements, other eras and unsuitable leases", async () => {
  const base = panelCourt(lot, r, 176, 0.23);
  expect(base?.paving).not.toHaveProperty("centreSpur");
  expect(panelDoors(r)).toHaveLength(2);
  for (const change of [
    { params: { sections: 2 } }, { params: { canopyDepth: 1.8 } }, { frontage: "retail" },
    { providerId: "russia.brezhnevka" }, { context: { ...context, region: "american" } },
    { context: { ...context, density: 0.34 } }, { context: { ...context, urbanDetail: 0 } },
    { context: { ...context, era: "medieval" } }, { context: { ...context, industry: 0.84 } },
  ] satisfies Partial<ResolveRequest>[]) {
    expect(threeStairOffer(lot, { ...r, ...change }, 176, 0.23)).toBeUndefined();
  }
  for (const [width, depth] of [[27, 33], [32, 17], [44, 33]] as const) {
    expect(threeStairOffer({ ...lot, width, depth, pavingWidth: width },
      { ...r, maxWidth: width, maxDepth: depth }, 176, 0.23)).toBeUndefined();
  }
  const legacy = panelTiles(34, 37.5, 4.5, 7.86, 7.6);
  expect(legacy?.filter(t => t.entrySpur)).toHaveLength(2);
  expect(legacy?.filter(t => t.use === "kerb" && Math.abs(t.x) < 0.01)).toHaveLength(1);
  const paving = { width: 34, depth: 37.5, rise: 0.23, layout: "slab-court", garden: 7.86,
    apron: 4.5, axes: 10.1, centreSpur: true };
  for (const params of [{ ...paving, axes: 0 }, { ...paving, centreSpur: "yes" },
    { ...paving, span: 31.6, rear: 9, walkLeft: 15, walkRight: 15 }]) {
    const rejected = await resolve({ id: "p", classId: "public-paving", context, seed: 1, lod: 1, params });
    expect(rejected.issue).toBeDefined();
  }
});

it("keeps a recognisably different service and balcony order for each construction type", async () => {
  const treatments = new Set<string>();
  const roofs = new Set<string>();
  for (let seed = 0; seed < 80; seed++) {
    const stock = { ...r, seed };
    const offer = threeStairOffer(lot, stock, 176, 0.23);
    if (!offer) continue;
    const compound = { ...stock, ...offer };
    const profile = regionalSkyline(compound);
    expect(profile?.panelEntryCount).toBe(3);
    const signature = [offer.params?.canopyWidth, offer.params?.canopyDepth, offer.params?.projection].join("/");
    if (treatments.has(signature) && roofs.has(String(profile?.roof))) continue;
    treatments.add(signature);
    roofs.add(String(profile?.roof));
    for (const lod of [0, 1, 2] as const) {
      const built = await resolve({ ...compound, lod });
      if (built.issue) throw Error(built.issue.message);
      const { min, max, meshes, params } = built.asset;
      expect(Math.max(-min.x, max.x)).toBeLessThanOrEqual(lot.width / 2);
      expect(Math.max(-min.z, max.z)).toBeLessThanOrEqual(lot.depth / 2);
      const parts = new Set(meshes.flatMap(m => m.surfaces?.map(s => s.part) ?? []));
      expect([...parts].filter(name => name.endsWith(".service"))).toHaveLength(lod < 2 ? 3 : 0);
      expect([...parts].filter(name => name.endsWith(".drain0"))).toHaveLength(
        lod < 2 && params.roof === "gable" ? 3 : 0);
    }
    if (treatments.size === 3 && roofs.size === 2) break;
  }
  expect(treatments.size).toBe(3);
  expect(roofs.size).toBe(2);
});

it("uses the facing sidewalk and opens the corner approach instead of filling spare grass", () => {
  const place = { ...lot, roadWidth: 8.8 };
  const p = offset(place.at, place.yaw, 0, 2.25);
  const slots = [
    { ...place, options: [{ classId: r.classId, providerId: r.providerId }] },
    { id: place.id + ":paving", at: p, width: 34, depth: 37.5,
      options: [{ classId: "public-paving", params: { layout: "slab-court", axes: 10, centreSpur: true } }] },
  ];
  const input = {
    map: { version: 1, mode: "exterior", seed: 948, features: [] }, page: { x: 0, z: 0 },
    bounds: { min: { x: 0, z: 0 }, max: { x: 128, z: 128 } }, lod: 1,
    contextAt: () => ({ ...context, overheadUtilities: 0 }), reservations: [], resolve,
  } as const;
  function street(walks: readonly [number, number], start = -40) {
    const road = {
      id: "local", source: "residential", classId: "road",
      at: { ...offset(p, place.yaw, 0, 37.5 / 2 + place.roadWidth / 2), y: 5.08 },
      yaw: place.yaw + Math.PI / 2,
      route: { nodes: [start, 40].map(z => ({ x: 0, z, y: 0 })),
        links: [{ from: 0, to: 1, width: place.roadWidth, walks }] },
    } as const;
    return { pieces: [road], heritage: new Set<string>() };
  }
  const local = street([0, 1.75]);
  expect(entryIntent(place, slots, local, input)?.family).toBe("sheltered");
  expect(entryIntent(place, slots, street([0, 1.75], -15), input)).toMatchObject({ family: "return", openEnd: -1 });
  expect(entryIntent(place, slots, street([1.75, 0]), input)).toBeUndefined();
  expect(entryIntent(place, slots, street([0, 1.75], -11), input)).toBeUndefined();
  expect(entryIntent(place, slots, local, { ...input, lod: 2 })).toBeUndefined();
  expect(entryIntent({ ...place, exposed: true }, slots, local, input)).toBeUndefined();
  expect(entryIntent({ ...place, roadWidth: 17.5 }, slots, local, input)).toBeUndefined();
  for (const variant of [{ landUse: "industrial" }, { landUse: "service" }, { region: "american" },
    { plantCover: 0 }, { winter: 1 }, { urbanDetail: 0 }] as const) {
    expect(entryIntent({ ...place, context: { ...context, ...variant } }, slots, local, input)).toBeUndefined();
  }
});

/** @param block - Surveyed stair mouths with actual first-tread positions.
 * @param pad - Installed fitted paving, sharing the address' local chart.
 * @param entries - Native approaches from the same closed-door geometry.
 * @param scene - All delivered owners in the selected native page, with signed integer bounds.
 * @returns Number of verified contact samples. Ignore soil and kerb meshes:
 * the general walking grid treats both as walkable, hiding missed cuts. */
function pavement(block: Instance, pad: Instance, entries: NonNullable<ReturnType<typeof panelDoors>>,
  scene: { center: { x: number; z: number }; instances: readonly Instance[] }) {
  // Never centre a cell table on the floating-point centroid of a building:
  // subtracting a large negative origin can turn 16 columns into 15.999...
  const grid = new SurfaceGrid(windowBounds(scene.center, 1));
  const ground = new ResidentGround({ ...scene, radius: 1 });
  const blocked = new Set<string>();
  let live = 0;
  for (const mesh of pad.meshes) if (mesh.material === "paving")
    for (const _ of grid.add(pad, mesh)) { /* finish installing indexed top faces */ }
  const end = (Number(pad.params?.depth) + Number(pad.params?.apron)) / 2 - 0.04;
  let supported = 0;
  for (const { approach: [axis, toe] } of entries) {
    for (const dx of [-0.83, 0, 0.83]) for (let i = 0; i < 27; i++) {
      const at = offset(block.at, block.yaw, axis + dx, toe + 0.02 + (end - toe - 0.02) * i / 26);
      const hit = grid.sample(at.x, at.z, block.at.y);
      if (hit?.kind === "walk" && Math.abs(hit.y - block.at.y) < 0.005) supported++;
      const standing = ground.sample(at.x, at.z, block.at.y);
      if (standing?.kind === "walk" && Math.abs(standing.y - block.at.y) < 0.005) live++;
      // Include the house itself, trees, lamps and furniture. Check a
      // 50 cm torso on the open approach; its centre stops one radius
      // before the first tread or the outside edge of the access strip.
      const z = toe + 0.26 + (end - toe - 0.52) * i / 26;
      const p = offset(block.at, block.yaw, axis + dx, z);
      ground.nearby(p.x, p.z, 0.25, b => {
        if (b.yMin >= block.at.y + 1.92 || b.yMax <= block.at.y) return;
        const q = relative(b, b.yaw, p);
        if (Math.hypot(Math.max(0, Math.abs(q.x) - b.halfWidth),
          Math.max(0, Math.abs(q.z) - b.halfLength)) < 0.25) blocked.add(b.id);
      });
    }
  }
  ground.dispose();
  expect([...blocked]).toEqual([]);
  expect(live).toBe(243);
  return supported;
}

for (const site of [
  { seed: 176, page: { x: 0, z: -2 }, address: [0, -3, "s", 1], width: 32, depth: 33, family: "return" },
  { seed: 194, page: { x: -1, z: 0 }, address: [-2, -1, "e", 0], width: 33, depth: 33, family: "sheltered" },
  { seed: 162, page: { x: -2, z: -2 }, address: [-2, -2, "w", 1], width: 36, depth: 31, family: undefined },
] as const) it("walks all three real approaches on estate " + String(site.seed), async () => {
  const { seed, page, width, depth } = site;
  const result = await openVectorGeneration({ version: 1, context, mode: "exterior", seed, features: [] })
    .page({ page, lod: 1 });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod: 1 as const, epoch: 1, revision: 1 };
  const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  const id = JSON.stringify(["streets", "~auto:0:0:region", "parcel", ...site.address]);
  const block = result.instances.find(i => i.id === id);
  const pad = result.instances.find(i => i.id === id + ":paving");
  if (!block?.params || !pad?.params) throw Error("Missing building or fitted paving: " + id);
  expect(block.providerId).toBe(r.providerId);
  expect(block.params.sections).toBe(3);
  expect(pad.params).toMatchObject({ centreSpur: true, layout: "slab-court" });
  const entries = panelDoors({ ...r, id, params: block.params, maxWidth: width, maxDepth: depth });
  if (!entries || entries.length !== 3) throw Error("Missing native stair mouths");
  expect(pavement(block, pad, entries, { center: page, instances: result.instances })).toBe(243);
  const span = Number(pad.params.span), rear = Number(pad.params.rear);
  const courses = panelTiles(Number(pad.params.width), Number(pad.params.depth), Number(pad.params.apron),
    Number(pad.params.garden), Number(pad.params.axes), { span, rear }, true);
  expect(courses?.filter(t => t.entrySpur).map(t => t.x)).toHaveLength(3);
  const planter = result.instances.find(i => i.id === id + ":bed");
  const tree = result.instances.find(i => i.id === id + ":tree");
  expect(Boolean(planter)).toBe(Boolean(tree));
  // Retain this known socket. Suppressing its body or dropping both
  // occupants must not be a way to turn a blocked approach green.
  if (site.seed === 194) {
    expect(planter?.classId).toBe("planter");
    expect(tree?.classId).toBe("tree");
    expect(result.instances.some(i => i.id === id + ":entrance-seat")).toBe(true);
  }
  if (planter && tree) {
    const root = relative(block.at, block.yaw, tree.at);
    const basin = relative(block.at, block.yaw, planter.at);
    expect(root.x).toBeCloseTo(basin.x, 6);
    expect(root.z).toBeCloseTo(basin.z, 6);
    // Check the actual outer wall, not simply the tree's centre.
    let edge = Infinity;
    for (const mesh of planter.meshes) for (let j = 0; j < mesh.positions.length; j += 3) {
      const p = offset(planter.at, planter.yaw, Number(mesh.positions[j]), Number(mesh.positions[j + 2]));
      edge = Math.min(edge, Math.abs(relative(block.at, block.yaw, p).x));
    }
    expect(edge).toBeGreaterThan(Number(pad.params.axes) + 1.2);
  }
  const planted = result.instances.find(i => i.id === id + ":front-garden");
  if (!site.family) expect(planted).toBeUndefined();
  else {
    if (!planted?.params || !courses) throw Error("Missing private entry garden: " + id);
    expect(planted.params.family).toBe(site.family);
    expect(planted.contact).toBeUndefined();
    expect(planted.at).toEqual(pad.at);
    expect(planted.meshes).toHaveLength(1);
    const leaves = planted.meshes[0];
    if (!leaves) throw Error("Missing native foliage");
    expect(Number(planted.params.shrubs)).toBeGreaterThan(0);
    expect(leaves.indices.length / 3).toBeLessThan(1200);
    const turf = courses.filter(t => t.use === "grass");
    const blocked = result.instances.filter(i => i.id === id + ":entrance-seat" ||
      (i.classId === "entry-path-light" && i.id.includes(JSON.stringify(id))));
    expect(result.instances.filter(i => i.id === id + ":foundation-garden")).toHaveLength(1);
    expect(result.instances.filter(i => i.id === id + ":front-garden")).toHaveLength(1);
    let clear = true;
    for (let j = 0; j < leaves.positions.length; j += 3) {
      const x = Number(leaves.positions[j]), y = Number(leaves.positions[j + 1]), z = Number(leaves.positions[j + 2]);
      const bed = turf.find(t => Math.abs(x - t.x) < t.width / 2 - 0.25 && Math.abs(z - t.z) < t.depth / 2 - 0.25);
      if (!bed || !(y >= Number(pad.params.rise) - 0.009 && y < 2.2) ||
          (site.family === "return" && x < -Number(pad.params.axes))) clear = false;
      for (const item of blocked) {
        const q = relative(pad.at, pad.yaw, item.at);
        if (Math.hypot(q.x - x, q.z - z) < (item.classId === "bench" ? 1.6 : 0.41)) clear = false;
      }
    }
    expect(clear).toBe(true);
  }
  for (const i of result.instances) {
    if (i.id !== id + ":entrance-seat" && !(i.classId === "entry-path-light" && i.id.startsWith(JSON.stringify(["entry-path-light", id]).slice(0, -1)))) continue;
    const p = relative(block.at, block.yaw, i.at);
    const radius = i.classId === "bench" ? 1.435 : 0.235;
    for (const e of entries) expect(Math.abs(p.x - e.approach[0])).toBeGreaterThan(1.2 + radius - 0.001);
  }
}, 20_000);
