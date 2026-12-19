import {
  createResolver, pageBounds, type Instance, type ResolveRequest, type Resolved, type VectorMap,
} from "@scenurgy/generation-pack";
import { panelDoors } from "@scenurgy/generation-pack/providers";
import { courtLightSites, panelPathLight, panelTiles, relative, routeProviders } from "@scenurgy/generation-pack/urban";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { lampPoints, streetPracticalLights } from "../../../apps/client/generation/street-lighting";
import { surfaces } from "../../../apps/client/generation/materials";
import { sampling } from "../../../apps/client/gallery/rendering/quality";

type Input = Parameters<typeof panelPathLight>[0];
type Lot = Parameters<typeof panelPathLight>[1];

const map = {
  version: 1,
  mode: "exterior",
  seed: 23041,
  context: { era: "modern", region: "russia", density: 0.81, winter: 1, snow: 1 },
  features: [],
} as const satisfies VectorMap;
const context = map.context;
const page = { x: -1, z: -1 };
const at = { x: -70, y: 0.23, z: -55 };
const width = 22;
const depth = 24;
const apron = 4.5;
const lot = {
  id: "one-panel",
  source: "one-court",
  context, yaw: 0, at, width, depth,
  verge: 4, roadWidth: 0, station: 0, count: 1,
  corridor: "entry-mews", block: 0, pavingWidth: width,
  kerbReach: 0.5, returns: [], centerScore: 0, urbanity: 1, density: 0.81,
  bounds: { min: { x: -82, z: -68 }, max: { x: -58, z: -37 } },
  village: false, court: true, exposed: false,
} as const satisfies Lot;

function asset(r: Resolved) {
  if (r.issue) throw Error(r.issue.message);
  return r.asset;
}

/** Two admitted native witnesses, not a mocked facade or a generic pad.
 * Use the same measured door and the same slab provider as infill. */
async function court() {
  const resolve = createResolver(routeProviders, { domain: "exterior" });
  const input = { map, page, bounds: pageBounds(page), lod: 1,
    contextAt: () => context, resolve, reservations: [] } as const satisfies Input;
  const request = {
    id: lot.id, seed: 318, classId: "apartment", providerId: "russia.khrushchyovka",
    lod: 1, context, params: { sections: 1, depth: 11.4, floors: 5, bays: 2, plinth: 0.82 },
  } as const satisfies ResolveRequest;
  const b = asset(await resolve(request));
  const instance: Instance = {
    id: lot.id, at, yaw: 0, providerId: b.providerId, classId: b.classId,
    context, params: b.params, meshes: b.meshes, source: lot.source,
  };
  const entry = panelDoors({ ...request, params: b.params })?.[0];
  if (!entry) throw Error("Missing native door");
  const garden = depth / 2 - entry.approach[1];
  const p = asset(await resolve({
    id: lot.id + ":paving", seed: 31, lod: 1, classId: "public-paving",
    providerId: "base.public-paving", context,
    params: { layout: "slab-court", width, depth: depth + apron, rise: 0.23, garden, apron, axes: 0 },
  }));
  const pad: Instance = {
    id: lot.id + ":paving", at: { ...at, z: at.z + apron / 2 }, yaw: 0,
    providerId: p.providerId, classId: p.classId, context, params: p.params, meshes: p.meshes,
  };
  return { entry, garden, input, pad, host: { instance, request } };
}

it("keeps a path-light socket outside a real measured crosspath and rejects a narrow strip", () => {
  const tiles = panelTiles(24, 28, 4, 3, 0);
  if (!tiles) throw Error("Missing the certified tile schedule");
  const candidates = [...courtLightSites(tiles, { x: 0, z: 7 }, -1)];
  expect(candidates.length).toBeGreaterThan(1);
  expect(candidates.every(({ tile, p }) => tile.use === "grass" && Math.abs(p.x) > 1.7)).toBe(true);
  expect([...courtLightSites(tiles, { x: 0.7, z: 7 }, 1)]).toEqual([]);
  const narrow = panelTiles(24, 28, 4, 1.5, 0);
  if (!narrow) throw Error("Missing the narrow physical terrace");
  expect([...courtLightSites(narrow, { x: 0, z: 8.5 }, 1)]).toEqual([]);
});

it("uses actual native slab bearing, a pickable head and a clear orientation; skips prohibited land", async () => {
  const { entry, input, host, pad } = await court();
  const placed = await panelPathLight(input, lot, host, pad, []);
  if (!placed) throw Error("Expected a native lamp to fit the lawn beside the physical approach");
  expect(placed.id).toBe(JSON.stringify(["entry-path-light", host.instance.id, entry.id]));
  expect(placed.providerId).toBe("streetscape.street-light");
  const world = relative(pad.at, pad.yaw, placed.at);
  expect(Math.abs(world.x)).toBeGreaterThan(1.7);
  const floor = Math.min(...placed.meshes.map((m) => {
    let lo = Infinity;
    for (let i = 1; i < m.positions.length; i += 3)
      lo = Math.min(lo, Number(m.positions[i]));
    return lo;
  }));
  expect(placed.at.y + floor).toBeCloseTo(pad.at.y + 0.23, 6);
  // An isolated draw names its part directly; a material batch supplies
  // indexed member ranges. Picking accepts both native representations.
  const lens = "apex.diffuser.lens";
  expect(placed.meshes.some((m) => (m.emission ?? 0) > 0 &&
    (m.surfaces?.length ? m.surfaces.some((s) => s.part === lens && s.indexCount >= 3)
      : m.part === lens && m.indices.length >= 3))).toBe(true);
  const obstruction = { id: "test-bench", at: placed.at, width: 0.8, depth: 0.8,
    options: [{ classId: "bench" }] };
  const moved = await panelPathLight(input, lot, host, pad, [obstruction]);
  if (moved)
    expect(Math.max(Math.abs(moved.at.x - placed.at.x), Math.abs(moved.at.z - placed.at.z)))
      .toBeGreaterThan(0.7);
  expect(await panelPathLight({ ...input, lod: 2 }, lot, host, pad, [])).toBeUndefined();
  expect(await panelPathLight({ ...input, contextAt: () => ({ ...context, urbanDetail: 0 }) },
    lot, host, pad, [])).toBeUndefined();
  expect(await panelPathLight({ ...input, protectedLand: () => "historic-plot" }, lot, host, pad, [])).toBeUndefined();
  expect(await panelPathLight(input, lot, host, { ...pad, params: {} }, [])).toBeUndefined();
});

it("keeps its physical lens picked but cold in the day, and shares just two real night spills", async () => {
  const { input, host, pad } = await court();
  const lamp = await panelPathLight(input, lot, host, pad, []);
  if (!lamp) throw Error("Expected an installed entry-path fixture");
  const lens = lamp.meshes.find((m) => (m.emission ?? 0) > 0);
  if (!lens) throw Error("No physical emitting lens geometry");
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const quality = sampling("hd", engine.getCaps(), 320, 180, 1);
    const day = surfaces(scene, quality, () => 0);
    const night = surfaces(scene, quality, () => 1);
    const cold = day.entryLens(lens, lamp);
    expect(cold).toBe(day.entryLens(lens, lamp));
    expect(cold.emission).toBe(0);
    expect(cold.positions).toBe(lens.positions);
    expect(cold.surfaces).toBe(lens.surfaces);
    expect(cold.opacity).toBe(lens.opacity);
    expect(night.entryLens(lens, lamp)).toBe(lens);
    expect(day.entryLens(lens, { ...lamp, classId: "street-light" })).toBe(lens);
    expect(lampPoints([lamp], 0)).toEqual([]);
    expect(lampPoints([lamp], 1).map((p) => p.instanceId)).toEqual([lamp.id]);
    expect(lampPoints([{ ...lamp, providerId: "other.light" }], 1)).toEqual([]);
    const nightRig = streetPracticalLights(scene, 1);
    const family = [0, 5, 10, 15].map((x) => ({
      ...lamp, id: lamp.id + ":" + String(x), at: { ...lamp.at, x: lamp.at.x + x },
    }));
    nightRig.read(family, [lamp.at.x, lamp.at.z]);
    nightRig.follow(new Vector3(0, lamp.at.y + 1.6, -1));
    expect(scene.lights).toHaveLength(2);
    expect(scene.lights.every((l) => l.intensity > 0 && l.range < 8)).toBe(true);
    const selected = scene.lights.map((l) => (l.metadata as { instanceId: string }).instanceId);
    expect(selected).toEqual([family[0]?.id, family[1]?.id]);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
