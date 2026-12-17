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
  { seed: 176, page: { x: 0, z: -2 }, address: [0, -3, "s", 1], width: 32, depth: 33 },
  { seed: 162, page: { x: -2, z: -2 }, address: [-2, -2, "w", 1], width: 36, depth: 31 },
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
  for (const i of result.instances) {
    if (i.id !== id + ":entrance-seat" && !(i.classId === "entry-path-light" && i.id.startsWith(JSON.stringify(["entry-path-light", id]).slice(0, -1)))) continue;
    const p = relative(block.at, block.yaw, i.at);
    const radius = i.classId === "bench" ? 1.435 : 0.235;
    for (const e of entries) expect(Math.abs(p.x - e.approach[0])).toBeGreaterThan(1.2 + radius - 0.001);
  }
}, 20_000);
