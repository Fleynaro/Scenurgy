import assert from "node:assert/strict";
import { it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Instance, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { pointInPolygon } from "../../../asset-packs/generation/core/geometry";
import { distance, offset, relative } from "../../../asset-packs/generation/urban/metric";

const sample = russiaWorldExamples.find(e => e.name.endsWith("Industrial tram campus"));
assert(sample);
const map = sample.map;
const origin = { x: -37, z: 119 }, hall = offset(origin, 0, 0, 48);
const railDoor = offset(hall, 0, 0, -17), gate = offset(hall, 0, 53, -10.5);
const junction = { x: 30, z: gate.z };
const crop = { min: { x: -128, z: 94 }, max: { x: 108, z: 211 } };

/** Measure actual tip faces in the same metre frame rather than recipe dimensions. */
function railHeads(actor: Instance, socket: XZ, shed = false) {
  const heads: { x: number; y: number }[] = [];
  for (const mesh of actor.meshes) for (const surface of mesh.surfaces ?? []) {
    if (shed ? !/^road\.(left|right)\.rail\.[+-]?1$/.test(surface.part) : !surface.part.endsWith(".head"))
      continue;
    const edge: { x: number; y: number }[] = [];
    for (let j = surface.firstIndex; j < surface.firstIndex + surface.indexCount; j++) {
      const k = 3 * Number(mesh.indices[j]);
      const at = relative(socket, 0, offset(actor.at, actor.yaw,
        Number(mesh.positions[k]), Number(mesh.positions[k + 2])));
      if (Math.abs(at.z) < .001) edge.push({ x: at.x, y: actor.at.y + Number(mesh.positions[k + 1]) });
    }
    if (edge.length >= 2) heads.push({
      x: (Math.min(...edge.map(p => p.x)) + Math.max(...edge.map(p => p.x))) / 2,
      y: Math.max(...edge.map(p => p.y)),
    });
  }
  return heads.sort((a, b) => a.x - b.x);
}

/** @param actor - Native road, lead or terminal shed. @param joined - True
 * measures the original rail stock forming the four shed sockets. */
function assertGauge(actor: Instance, socket: XZ, joined = false) {
  const heads = railHeads(actor, socket, joined);
  assert.equal(heads.length, 4, JSON.stringify({ actor: actor.id, socket, heads }));
  for (const [i, x] of [-2.2575, -0.8225, 0.8225, 2.2575].entries()) {
    const item = heads[i];
    assert(item && Math.abs(item.x - x) < .002 && Math.abs(item.y - 5.113) < .002);
  }
}

const campus = (items: readonly Instance[]) => items.find(i => i.classId === "tram-depot" && i.params?.campus === true);

it("places the signed industrial tram campus inside a populated city with public traffic and private rail kept separate", async () => {
  const world = openVectorGeneration(map), city = map.features.find(f => f.kind === "area" && f.role === "city");
  assert(city?.kind === "area");
  const canonical: string[] = [];
  for (const lod of [0, 1, 2] as const) {
    const orders: Page[] = [owner(origin), owner(hall), owner(gate), { x: 0, z: 0 }];
    if (lod === 2) orders.reverse();
    const items: Instance[] = [];
    for (const page of orders) {
      const result = await world.page({ page, lod, crop });
      assert.deepEqual(result.issues, []);
      if (page.x === -1 && page.z === 1) assert(result.dependencies.some(p => p.x === 0 && p.z === 1));
      items.push(...result.instances);
    }
    assert.equal(new Set(items.map(item => item.id)).size, items.length);
    const depot = campus(items);
    const branch = items.find(i => i.id.includes("motor-gate") && i.classId === "road");
    const rails = items.find(i => i.id.includes("authored-depot-lead") && i.classId === "road");
    const incoming = items.find(i => i.source === "Works-tram" && i.params?.tramOnly !== true &&
      i.classId === "road" && railHeads(i, origin).length === 4);
    const tee = items.find(i => i.classId === "junction" && distance(i.at, junction) < .001);
    assert(depot && branch && rails && incoming && tee);
    assert.equal(depot.context?.landUse, "industrial");
    assert.equal(depot.params?.serviceSide, 1);
    assert.equal(depot.params?.serviceSpan, 40);
    assert.equal(depot.params?.fenceStock, "precast");
    assert.equal(depot.meshes.some(m => m.surfaces?.some(s => s.part.includes(".relief."))), lod < 2);
    assert(depot.meshes.some(m => m.surfaces?.some(s => s.part.startsWith("campus.laydown.base."))));
    assert.equal(depot.params?.gateStation, -10.5);
    assert.equal(tee.params?.exits, 3);
    assert(distance(depot.at, hall) < .001 && pointInPolygon(depot.at, city.points));
    assert(!items.some(i => i.classId === "apartment" && distance(i.at, hall) < 38));
    assert.equal(rails.params?.tramOnly, true);
    assert.equal(rails.params?.tramStops, 0);
    assert(rails.meshes.every(m => m.material !== "routes:road"));
    assertGauge(incoming, origin); assertGauge(rails, origin); assertGauge(rails, railDoor);
    assertGauge(depot, railDoor, true);
    const ids = [depot.id, branch.id, rails.id, tee.id];
    if (canonical.length) assert.deepEqual(ids, canonical);
    else canonical.push(...ids);

    const grid = new SurfaceGrid(pageBounds(owner(gate)));
    for (const item of items) if (["road", "junction"].includes(item.classId))
      for (const m of item.meshes) for (const _ of grid.add(item, m)) { /* collect native contact faces */ }
    // The driveway is useful from both wheel tracks; the public carriageway
    // remains continuous through the new T and across the adjacent owner.
    let checked = 0;
    for (const dx of [-2.35, -1.25, 0, 1.25, 2.35]) for (let j = 0; j < 165; j++) {
      const z = junction.z - 23.1 + j * 0.19;
      const q = grid.sample(junction.x + dx, z, 5.08);
      assert(q?.kind === "road" && Math.abs(q.y - 5.08) < .002, JSON.stringify({ dx, z, q }));
      checked++;
    }
    for (const dz of [-2.5, 0, 2.5]) for (let j = 0; j < 54; j++) {
      const x = gate.x + 0.01 + j * 0.18;
      const q = grid.sample(x, gate.z + dz, 5.08);
      assert(q?.kind === "road" && Math.abs(q.y - 5.08) < .002, JSON.stringify({ dz, x, q }));
      checked++;
    }
    assert.equal(checked, 987);
  }
}, 45000);

it("fits the opposite working flank and a smaller workshop parcel in a second native district", async () => {
  // Move the entire design relative to the signed page grid and pull the
  // public frontage closer: a 40 m site would leave no room for its T.
  const features = map.features.map(f => f.kind === "point" ? f : {
    ...f, ...(f.id === "Service-zone" ? { context: { landUse: "service" as const, density: .58, centrality: .24 } } : {}), points: f.points.map(({ x, z }) => ({ x: -74 - x + (f.id === "Plant-road" ? 6 : 0), z: z - 240 })),
  });
  const at = { x: -37, z: -73 };
  const bounds = { min: { x: -112, z: -122 }, max: { x: 14, z: -48 } };
  const world = openVectorGeneration({ ...map, seed: 162, features });
  const actual = await world.page({ page: owner(at), lod: 1, crop: bounds });
  assert.deepEqual(actual.issues, []);
  const depot = campus(actual.instances), newDoor = { x: -37, z: -90 };
  const lead = actual.instances.find(i => i.id.includes("authored-depot-lead") && i.classId === "road");
  const drive = actual.instances.find(i => i.id.includes("motor-gate") && i.classId === "road");
  assert(depot && lead && drive);
  assert(distance(depot.at, at) < .001 && drive.at.x < depot.at.x);
  assert.equal(depot.params?.serviceSide, -1);
  assert.equal(depot.params?.serviceSpan, 32);
  assert.equal(depot.params?.fenceStock, "steel");
  assert(!depot.meshes.some(m => m.surfaces?.some(s => s.part.includes(".relief."))));
  assert(depot.meshes.some(m => m.surfaces?.some(s => s.part.startsWith("campus.laydown.base."))));
  assert.equal(drive.params?.width, 6.4);
  assertGauge(lead, newDoor); assertGauge(depot, newDoor, true);
}, 15000);

it("does not assign a guarded campus across a residential notch or to an isolated access road", async () => {
  const notch: VectorMap = { ...map, features: [...map.features, {
    kind: "area", role: "context", id: "Keep-residential-notch", priority: 30,
    context: { landUse: "residential" },
    points: [{ x: -19, z: 159 }, { x: -16, z: 159 }, { x: -16, z: 162 }, { x: -19, z: 162 }],
  }] };
  const isolated: VectorMap = { ...map, features: map.features.filter(f => f.id !== "City-collector") };
  for (const source of [notch, isolated]) {
    const world = openVectorGeneration(source);
    for (const page of [owner(hall), owner(gate)]) {
      const actual = await world.page({ page, lod: 1, crop });
      assert.deepEqual(actual.issues, []);
      assert(!campus(actual.instances));
      assert(actual.instances.every(i => !i.id.includes("motor-gate")));
    }
  }
}, 30000);
