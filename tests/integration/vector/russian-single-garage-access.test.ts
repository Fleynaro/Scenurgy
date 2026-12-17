import assert from "node:assert/strict";
import { it, vi } from "vitest";
import { LIMITS, openVectorGeneration, type Instance, type Lod, type XZ } from "@scenurgy/generation-pack";
import { rejection } from "../../../asset-packs/generation/resolver/assets";
import { garageProvider } from "../../../asset-packs/generation/resolver/regional-garage";
import { routeProviders } from "../../../asset-packs/generation/urban/provider";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";

const auto = "~auto:0:0:region";
const address = (...x: (string | number)[]) => JSON.stringify(["streets", ...x]);
const cases = [
  {
    map: "Seeded long avenue", page: { x: 1, z: 1 },
    household: address(auto, "parcel", 0, 2, "e", 1),
    road: address(address(auto, "edge", 1, 2, "north"), "217572250:123270955", "258797184:179502377"),
    walk: 1.8,
  },
  {
    map: "Seeded market town", page: { x: 0, z: -2 },
    household: address(auto, "parcel", 2, -2, "w", 0),
    road: address(address(auto, "edge", 2, -2, "north"), "67802524:-178541929", "96348372:-134966162"),
    walk: 1.4,
  },
] as const;
type Site = (typeof cases)[number];

function board(site: Site) {
  const e = russiaWorldExamples.find(i => i.name.endsWith(site.map));
  assert(e);
  return e.map;
}
function mouth(slab: Instance) {
  return offset(slab.at, slab.yaw, Number(slab.params?.drive), Number(slab.params?.depth) / 2);
}
/** Count only actual projected ramp vertices in this shed's original bank. */
function ramp(road: Instance, p: XZ, yaw: number) {
  let count = 0;
  for (const m of road.meshes) for (const face of m.surfaces ?? []) {
    if (!face.part.includes(".drive-ramp")) continue;
    for (let k = face.firstIndex; k < face.firstIndex + face.indexCount; k++) {
      const i = 3 * m.indices[k]!;
      const point = relative(p, yaw, offset(road.at, road.yaw, m.positions[i]!, m.positions[i + 2]!));
      if (Math.abs(point.x) < 1.91 && point.z >= -.005 && point.z < 2.25) count++;
    }
  }
  return count;
}
function sampleSteps(grid: SurfaceGrid, p: XZ, yaw: number) {
  let max = 0;
  for (const track of [-.68742, .68742]) {
    let prev: number | undefined;
    for (let t = -1.11; t < 4.1; t += .025) {
      const q = offset(p, yaw, track, t), h = grid.sample(q.x, q.z);
      assert(h && (h.kind === "road" || h.kind === "walk"), "A tyre escaped its actual driveway/road stock");
      if (prev !== undefined) max = Math.max(max, Math.abs(prev - h.y));
      prev = h.y;
    }
  }
  return max;
}
function measure(site: Site, page: Awaited<ReturnType<ReturnType<typeof openVectorGeneration>["page"]>>, shouldDrop: boolean) {
  assert.deepEqual(page.issues, []);
  const road = page.instances.find(i => i.id === site.road);
  const slab = page.instances.find(i => i.id === site.household + ":paving");
  assert(road && slab && slab.params?.layout === "garden-home" && Number(slab.params.drive) !== 0);
  const p = mouth(slab), n = ramp(road, p, slab.yaw), street = new SurfaceGrid(page.bounds);
  for (const i of [road, slab]) for (const m of i.meshes) for (const _ of street.add(i, m)) {}
  const max = sampleSteps(street, p, slab.yaw);
  assert.equal(road.params?.width, 8.8);
  if (shouldDrop) {
    assert(n > 0, "No real lowered public bank");
    assert(max < .017, "A retained vertical kerb still interrupts the closed drive");
    // Keep the outside walking edge, the adjacent bank surface and the
    // opposite footway's raised kerb. Do not solve a shed by flattening the
    // whole street or deleting a neighbour's pedestrian pavement.
    for (const [x, z] of [[0, .023], [-4.15, site.walk / 2], [4.15, site.walk / 2], [0, 8.54]]) {
      const q = offset(p, slab.yaw, x!, z!), h = street.sample(q.x, q.z);
      assert(h?.kind === "walk" && Math.abs(h.y - 5.23) < .013);
    }
  } else {
    assert.equal(n, 0);
    assert(max > .13, "The original kerb must not be cut without an accepted garage or road");
  }
  return { p, slab, road, n, max };
}

for (const s of cases) for (const lod of [0, 1, 2] as const)
  it("keeps a real detached-shed drive flush on " + s.map + " LOD " + lod, async () => {
    const out = await openVectorGeneration(board(s)).page({ page: s.page, lod });
    const home = out.instances.find(i => i.id === s.household), shed = out.instances.find(i => i.id === s.household + ":garage");
    assert(home?.classId === "house" && shed?.providerId === "russia.garages" && shed.params?.bays === 1);
    const { n, max } = measure(s, out, true);
    const stamp = { page: s.page, lod, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({ stamp, result: out, elapsedMs: 0 }, stamp));
    assert(bytes < LIMITS.pageBytes);
    console.log("SingleGarageCut", s.map, lod, { n, max, bytes });
  }, 30_000);

it("keeps the cut when a street-only crop hides the shed and house", async () => {
  const s = cases[0], city = openVectorGeneration(board(s)), lod: Lod = 1;
  const baseline = await city.page({ page: s.page, lod });
  const { p, slab, n } = measure(s, baseline, true);
  const crop = { min: { x: p.x - .45, z: p.z - .45 }, max: { x: p.x + .45, z: p.z + .45 } };
  const cropped = await city.page({ page: s.page, lod, crop });
  assert.deepEqual(cropped.issues, []);
  assert(!cropped.instances.some(i => i.id === s.household || i.id === s.household + ":garage"));
  const road = cropped.instances.find(i => i.id === s.road);
  assert(road && ramp(road, p, slab.yaw) === n);
}, 30_000);

it("does not leave a ghost ramp when the native shed provider declines", async () => {
  const s = cases[0], native = garageProvider.build;
  const spy = vi.spyOn(garageProvider, "build").mockImplementation(r =>
    r.id === s.household + ":garage"
      ? Promise.resolve(rejection(r, "unsupported", "Test rejects only this detached garage"))
      : native(r));
  try {
    const out = await openVectorGeneration(board(s)).page({ page: s.page, lod: 1 });
    assert(spy.mock.calls.some(([r]) => r.id === s.household + ":garage"));
    assert(!out.instances.some(i => i.id === s.household + ":garage"));
    measure(s, out, false);
  } finally { spy.mockRestore(); }
}, 30_000);

it("keeps its original road and bank if the provider declines the optional cut", async () => {
  const s = cases[0], provider = routeProviders.find(p => p.id === "routes:network");
  assert(provider);
  const native = provider.build;
  const spy = vi.spyOn(provider, "build").mockImplementation(r =>
    r.id === s.road && r.route?.drives?.length
      ? Promise.resolve(rejection(r, "unsupported", "Test rejects only a new driveway on this street"))
      : native(r));
  try {
    const out = await openVectorGeneration(board(s)).page({ page: s.page, lod: 1 });
    assert(spy.mock.calls.some(([r]) => r.id === s.road && !!r.route?.drives?.length));
    assert(out.instances.some(i => i.id === s.household + ":garage"));
    measure(s, out, false);
  } finally { spy.mockRestore(); }
}, 30_000);
