import { describe, expect, it } from "vitest";
import {
  createResolver, LIMITS, openVectorGeneration, type Context, type Instance,
  type Lod, type Page, type ResolveRequest, type VectorMap,
} from "@scenurgy/generation-pack";
import { readPacket, packetBytes } from "../../../apps/client/generation/packet";
import { panelDoors, regionalSkyline } from "@scenurgy/generation-pack/providers";
import { panelTiles } from "@scenurgy/generation-pack/urban";

// Not an editor example. A dense public road net and an offset renewed
// district inside the same city; an inner neighbourhood opts out again.
const box = (x: number, z: number, x1: number, z1: number) =>
  [{ x, z }, { x: x1, z }, { x: x1, z: z1 }, { x, z: z1 }];
const city = (context: Context, seed = 487431): VectorMap => ({
  version: 1, seed, mode: "exterior",
  context: { era: "modern", density: 0.92, cost: 0.12, ...context },
  features: [{
    id: "westhaven", kind: "area", role: "city",
    points: [{ x: -713, z: -619 }, { x: 545, z: -719 }, { x: 747, z: -520 },
      { x: 731, z: 675 }, { x: 97, z: 751 }, { x: -773, z: 603 }],
  }],
});
const owned = (i: Instance) => i.providerId.startsWith("russia.");
const poses = (items: readonly Instance[]) =>
  items.filter(owned).map(({ id, providerId, at, yaw }) => ({ id, providerId, at, yaw }));

async function load(map: VectorMap, page: Page, lod: Lod = 2) {
  const result = await openVectorGeneration(map).page({ page, lod });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod, revision: 1, epoch: 1 };
  const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  return result.instances;
}

describe("Regional housing on the common street graph", () => {
  it("keeps native stock, pins and era restrictions separate from generic selection", async () => {
    const resolve = createResolver([], { domain: "exterior" });
    const request: ResolveRequest = {
      id: "door", classId: "apartment", seed: 399, context: { region: "russia", era: "modern" },
      lod: 2,
    };
    const pin = { ...request, providerId: "russia.khrushchyovka" };
    expect((await resolve(request)).asset?.providerId).toBe("buildings.apartments");
    for (const era of ["medieval", "scifi"])
      expect((await resolve({ ...pin, context: { era } })).issue?.code).toBe("conflict");
    expect((await resolve({ ...pin, maxWidth: 6 })).issue?.code).toBe("conflict");
    expect((await resolve({ ...pin, params: { floors: 12 } })).issue?.code).toBe("unsupported");
    const set = { ...pin, params: { floors: 4, sections: 2, bays: 2, wear: 0 } };
    const native = await resolve(set);
    expect(native.asset?.params).toMatchObject(set.params);
    expect(native.asset?.meshes.some((m) => m.material.startsWith("russia:"))).toBe(true);
    const skyline = regionalSkyline(set);
    expect(skyline?.floors).toBe(4);
    const doors = panelDoors(set);
    if (!doors?.[0] || !doors[1]) throw Error("Missing native entrance");
    const door = doors[1].approach[0];
    expect(doors[0].approach[0]).toBeCloseTo(-door);
    expect(skyline?.width).toBeCloseTo(4 * door);
    const paving = panelTiles(36, 33, 4.5, 5.5, door);
    expect(paving?.filter((p) => p.use === "walk" && p.width < 3).map((p) => p.x)).toEqual([-door, door]);
    expect(paving?.reduce((sum, p) => sum + p.width * p.depth, 0)).toBeCloseTo(36 * 33);
    expect(panelTiles(16, 33, 4.5, 5.5, door)).toBeUndefined();
  });
  it("does not offer new stock to unchanged maps; respects mixed and nested districts", async () => {
    const map = city({ region: "russia", centrality: 0 });
    const layered: VectorMap = { ...map, features: [
      ...map.features,
      { kind: "area", role: "context", id: "renewal", points: box(-400, -50, 520, 320),
        context: { centrality: 1, cost: 1 } },
      { kind: "area", role: "context", id: "east", points: box(120, -20, 489, 270),
        context: { region: "american", centrality: 0, cost: 0 } },
    ] };
    const west = { x: -3, z: 0 };
    const original = await load(city({}), west);
    const us = await load(city({ region: "american" }), west);
    expect(poses(us)).toEqual([]);
    const architecture = (a: readonly Instance[]) => a.filter((i) =>
      i.providerId.startsWith("buildings.")).map(({ id, at, yaw, providerId, params }) =>
        ({ id, at, yaw, providerId, params }));
    expect(architecture(us)).toEqual(architecture(original));
    const panel = await load(map, west);
    expect(panel.some((i) => ["russia.khrushchyovka", "russia.brezhnevka"].includes(i.providerId))).toBe(true);
    const historic = (await load(layered, west)).filter(owned);
    expect(historic.length).toBeGreaterThan(0);
    expect(historic.every((i) => i.context?.centrality === 1 && i.context.cost === 1)).toBe(true);
    expect(poses(panel)).not.toEqual(poses(historic));
    const east = await load(layered, { x: 2, z: 0 });
    expect(poses(east)).toEqual([]);
    expect(architecture(east).length).toBeGreaterThan(0);
  }, 45_000);
  it("keeps one physical lease through LOD, winter and the horizon", async () => {
    const map = city({ region: "russia", cost: 0.21 }, 94114);
    const page = { x: -3, z: 0 };
    const far = await load(map, page);
    const placed = poses(far);
    expect(placed.length).toBeGreaterThan(0);
    expect(poses(await load(map, page, 0))).toEqual(placed);
    const winter = await load({ ...map, context: { ...map.context, winter: 1, snow: 1 } }, page);
    expect(poses(winter)).toEqual(placed);
    const roof = (a: readonly Instance[]) => a.filter(owned).map((i) => i.params?.roofColour);
    expect(roof(winter)).not.toEqual(roof(far));
    const horizon = await openVectorGeneration(map).page({ page: { x: -4, z: 0 }, lod: 2, horizon: true });
    expect(horizon.issues).toEqual([]);
    const silhouettes = new Set(horizon.instances.flatMap((i) =>
      i.meshes.flatMap((m) => (m.surfaces ?? []).map((s) => s.part))));
    for (const { id } of placed) expect(silhouettes.has(id)).toBe(true);
  }, 45_000);
  it("keeps low-density enclaves coherent rather than scattering tall panels between houses", async () => {
    const map = city({ region: "russia", cost: 0.17 });
    const local: VectorMap = { ...map, features: [...map.features,
      { kind: "area", role: "district", id: "old-lanes", points: box(-460, -160, -210, 160),
        context: { density: 0.45, centrality: 0.19 } }] };
    const street = await load(local, { x: -3, z: 0 });
    expect(street.some((i) => i.classId === "house" && (
      i.providerId === "russia.izba" || Number(i.params?.russian) >= 0.19
    ))).toBe(true);
    expect(street.some((i) => i.classId === "apartment" && owned(i))).toBe(false);
    const snowy = await load({ ...local, context: { ...local.context, winter: 1, snow: 1 } }, { x: -3, z: 0 });
    const addresses = (a: readonly Instance[]) =>
      a.filter((i) => i.classId === "house").map((i) => i.id);
    expect(addresses(snowy)).toEqual(addresses(street));
  }, 35_000);
});
