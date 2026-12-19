import { expect, it } from "vitest";
import { strict as check } from "node:assert";
import {
  LIMITS,
  openVectorGeneration,
  owner,
  pageBounds,
  type Instance,
  type Context,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
/* eslint-disable no-restricted-imports -- verify emitted walk geometry at every join. */
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { toolStoreProvider } from "../../../asset-packs/generation/urban/tool-store";
import { walkYardWork } from "../../../asset-packs/generation/urban/private-motor-program";
/* eslint-enable no-restricted-imports */
const p = (x: number, z: number) => ({ x, z });
const points = [p(-462, -440), p(470, -440), p(470, 455), p(-462, 455)];
const fixture = {
  seed: 138,
  page: p(-3, -2),
  key: '["streets","Signed-suburb","parcel",-5,-2,"s",1]',
  density: 0.56,
};
function mapFor(seed: number, density: number, context: Context = {}): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed,
    context: {
      era: "modern",
      region: "russia",
      density,
      urbanRelief: 0,
      cost: 0.45,
      cultivation: 0.72,
      ...context,
    },
    features: [{ kind: "area", role: "city", id: "Signed-suburb", points }],
  };
}
const lays = (v: readonly Instance[], id: string) =>
  v.filter((i) => i.id.startsWith(id + walkYardWork));
function realWalk(v: readonly Instance[], id: string, page: typeof fixture.page) {
  const home = v.find((i) => i.id === id),
    pad = v.find((i) => i.id === id + ":paving");
  check(home?.classId === "house" && pad?.params?.layout === "garden-home");
  expect(pad.params?.drive).toBe(0);
  expect(v.some((i) => i.id === id + ":yard-enclosure:0")).toBe(true);
  const items = lays(v, id);
  const stock = items.filter((i) => i.classId !== "public-paving");
  expect(stock.length).toBeGreaterThanOrEqual(2);
  expect(items.every((i) => owner(i.at).x === page.x && owner(i.at).z === page.z)).toBe(true);
  const route = ["front-branch", "side-walk", "rear-bend", "landing"].map((tag) =>
    items.find((i) => i.id.endsWith(":" + tag)),
  );
  const [front, side, bend, landing] = route;
  check(front && side && bend && landing);
  const paths = route.map((a) => relative(pad.at, pad.yaw, a!.at));
  const [f, s, b, e] = paths;
  check(f && s && b && e);
  const approach = [
    p(0, f.z),
    p(s.x, f.z),
    p(s.x, b.z),
    p(e.x, b.z),
    p(e.x, e.z + Number(landing.params?.depth) / 2 - 0.62),
  ];
  const grid = new SurfaceGrid(pageBounds(page));
  for (const a of [pad, front, side, bend, landing])
    for (const mesh of a.meshes) Array.from(grid.add(a, mesh));
  const y = pad.at.y + Number(pad.params.rise);
  for (let n = 1; n < approach.length; n++) {
    const a = approach[n - 1]!,
      b = approach[n]!,
      dx = b.x - a.x,
      dz = b.z - a.z;
    const steps = Math.ceil(Math.hypot(dx, dz) / 0.14);
    for (let k = 0; k <= steps; k++)
      for (const w of [-0.52, 0, 0.52]) {
        const q = offset(
          pad.at,
          pad.yaw,
          a.x + (dx * k) / steps + (Math.abs(dx) < 1e-5 ? w : 0),
          a.z + (dz * k) / steps + (Math.abs(dz) < 1e-5 ? w : 0),
        );
        const hit = grid.sample(q.x, q.z, y + 0.02);
        check(
          hit?.kind === "walk" && Math.abs(hit.y - y) < 0.035,
          "missing physical passage " + JSON.stringify(q),
        );
      }
  }
  expect(stock.every((i) => i.at.y > y && i.at.y < y + 0.018)).toBe(true);
  return { items, stock, at: items.map((i) => [i.id, i.at, i.yaw]) };
}

it("gives a walked-in private yard a nursery without moving its house, fence, road or gate across LOD", async () => {
  const { seed, page, key, density } = fixture;
  const world = openVectorGeneration(mapFor(seed, density));
  let prev: unknown;
  for (const lod of [2, 1, 0] as const) {
    const data = await world.page({ page, lod });
    expect(data.issues).toEqual([]);
    const frame = { page, lod, epoch: 1, revision: 1 };
    expect(
      packetBytes(readPacket({ stamp: frame, result: data, elapsedMs: 0 }, frame)),
    ).toBeLessThan(LIMITS.pageBytes);
    const { at, stock } = realWalk(data.instances, key, page);
    expect(stock.some((i) => i.classId === "greenhouse")).toBe(true);
    expect(stock.filter((i) => i.classId === "planter").length).toBe(3);
    if (prev) expect(at).toEqual(prev);
    else prev = at;
  }
  const old = await openVectorGeneration(mapFor(seed, density), { softDistricts: false }).page({
    page,
    lod: 1,
  });
  expect(lays(old.instances, key)).toEqual([]);
}, 90000);

it("fits several compact kitchen gardens into a different signed quarter without giving every address the same yard", async () => {
  const seed = 176,
    page = p(-2, 1),
    map = mapFor(seed, 0.5);
  const scene = openVectorGeneration(map),
    d = await scene.page({ page, lod: 1 });
  expect(d.issues).toEqual([]);
  const kitchens = d.instances.filter(
    (i) => i.id.includes(walkYardWork) && i.id.endsWith(":landing"),
  );
  expect(kitchens.length).toBeGreaterThanOrEqual(3);
  const residents = d.instances.filter((i) => i.classId === "house");
  expect(residents.length).toBeGreaterThan(kitchens.length);
  const stock = kitchens.flatMap(
    (i) => realWalk(d.instances, i.id.split(walkYardWork)[0]!, page).stock,
  );
  expect(stock.filter((i) => i.classId === "greenhouse").length).toBeGreaterThanOrEqual(3);
  expect(new Set(kitchens.map((i) => i.id)).size).toBe(kitchens.length);
}, 60000);

it("uses native, bounded person-scale timber or metal instead of a whole vehicle garage", async () => {
  const roles = new Set<string>();
  for (const seed of [7, 138, 573, 176]) {
    const tries = [];
    for (const lod of [2, 1, 0] as const) {
      const built = await toolStoreProvider.build({
        id: "private-tool-preview",
        classId: "garden-tool-store",
        seed,
        lod,
        params: { width: 2.42, depth: 2.1, height: 2.11 },
        context: { region: "russia", era: "modern" },
      });
      check(!built.issue);
      expect(built.asset.min.y).toBe(0);
      expect(built.asset.max.x - built.asset.min.x).toBeLessThan(2.77);
      expect(built.asset.max.z - built.asset.min.z).toBeLessThan(2.4);
      expect(built.asset.meshes.map((m) => m.part)).toEqual([
        "tool-plinth",
        "tool-walls",
        "tool-roof",
      ]);
      expect(built.asset.max.y - built.asset.min.y).toBeGreaterThan(2.0);
      tries.push(built.asset.meshes.reduce((n, m) => n + m.indices.length / 3, 0));
      roles.add(String(built.asset.params.cladding));
    }
    expect(tries[2]).toBeGreaterThan(tries[0]!);
  }
  expect(roles.size).toBe(2);
});
it("swaps growing stock for a tool yard at the same signed address without changing its entrance", async () => {
  const { seed, page, key, density } = fixture;
  const receive = (cultivation: number) =>
    openVectorGeneration(mapFor(seed, density, { cultivation })).page({ page, lod: 1 });
  const [growing, tools] = await Promise.all([receive(0.72), receive(0.18)]);
  expect(growing.issues).toEqual([]);
  expect(tools.issues).toEqual([]);
  const warm = realWalk(growing.instances, key, page);
  const sparse = realWalk(tools.instances, key, page);
  expect(warm.stock.map((i) => i.classId).sort()).toEqual([
    "greenhouse",
    "planter",
    "planter",
    "planter",
  ]);
  expect(sparse.stock.map((i) => i.classId).sort()).toEqual(["garden-tool-store", "wheelbarrow"]);
  const invariants = (items: readonly Instance[]) =>
    items
      .filter(
        (i) =>
          i.id === key ||
          i.id === key + ":paving" ||
          i.id.startsWith(key + ":yard-enclosure:") ||
          i.classId === "road" ||
          i.classId === "junction",
      )
      .map((i) => [i.id, i.at, i.yaw]);
  expect(invariants(tools.instances)).toEqual(invariants(growing.instances));
  const stamp = { page, lod: 1 as const, epoch: 1, revision: 1 };
  expect(packetBytes(readPacket({ stamp, result: tools, elapsedMs: 0 }, stamp))).toBeLessThan(
    LIMITS.pageBytes,
  );
}, 60000);
