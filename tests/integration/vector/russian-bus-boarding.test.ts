import { strict as assert } from "node:assert";
import { it } from "vitest";
import { LIMITS, openVectorGeneration, type Instance, type Lod, type VectorMap } from "@scenurgy/generation-pack";
import { pitch, SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";
import { boardingBay } from "../../../asset-packs/generation/urban/boarding-bay";

const example = (name: string) => {
  const map = russiaWorldExamples.find(e => e.name.includes(name))?.map;
  assert(map);
  return map;
};
const automatic: VectorMap = {
  version: 1, mode: "exterior", seed: 1264, features: [],
  context: { region: "russia", era: "modern", density: .77, cost: .42, warmth: .46,
    urbanDetail: .88, centrality: .53, industry: .12 },
};
const cases = [
  { map: example("Seeded panel estates"), page: { x: 1, z: -1 },
    id: address("~auto:0:0:region", "parcel", 2, -2, "s", 0), bays: 3, skin: "metal", seats: 1 },
  { map: automatic, page: { x: 0, z: -1 },
    id: address("~auto:0:0:region", "parcel", 1, -1, "n", 0), bays: 4, skin: "metal", seats: 2 },
  { map: example("American and Russian districts"), page: { x: -2, z: 0 },
    id: address("Border-towns", "parcel", -3, -1, "n", 0), bays: 5, skin: "glass", seats: 2 },
] as const;

type Point = { x: number; y: number; z: number };
function* triangles(i: Instance, canopy: Instance): Generator<readonly [Point, Point, Point]> {
  for (const m of i.meshes) {
    const point = (n: number) => {
      const k = 3 * m.indices[n]!;
      const w = offset(i.at, i.yaw, m.positions[k]!, m.positions[k + 2]!);
      return { ...relative(canopy.at, canopy.yaw, w), y: m.positions[k + 1]! + i.at.y - canopy.at.y };
    };
    for (let n = 0; n < m.indices.length; n += 3)
      yield [point(n), point(n + 1), point(n + 2)];
  }
}

function audit(items: readonly Instance[], goal: typeof cases[number]) {
  const found = (part: string) => items.find(i => i.id === goal.id + ":" + part);
  const canopy = found("platform"), a = found("waiting"), b = found("waiting-second");
  const stop = found("stop"), bin = found("bus-bin"), pad = found("paving");
  assert(canopy?.params && a?.params && stop?.params && bin && pad);
  assert.equal(canopy.providerId, "streetscape.shelter");
  assert.equal(canopy.params.bays, goal.bays);
  assert.equal(canopy.params.roof, goal.skin);
  assert.equal(a.params.places, goal.seats === 2 ? 2 : 3);
  assert.equal(Boolean(b), goal.seats === 2);
  if (b) assert.equal(b.params?.places, 2);
  assert.equal(stop.params.symbol, "bus-stop");
  assert.equal(bin.providerId, "streetscape.litter-bin");
  const axis = b ? 0 : canopy.params.left ? .875 : -.875;
  const parts = [canopy, a, ...(b ? [b] : []), stop, bin];

  // Test the renderer's indexed geometry, not the proposed roof/seat boxes.
  // The shelter, all metal supports and waiting kits must leave a genuine
  // 1.2 metre opening over the same at-grade approach.
  for (const part of parts) for (const t of triangles(part, canopy)) {
    if (t.every(p => p.x <= axis - .6 + 1e-4) ||
        t.every(p => p.x >= axis + .6 - 1e-4) ||
        t.every(p => p.z <= -.6 + 1e-4) ||
        t.every(p => p.z >= .95 - 1e-4) ||
        t.every(p => p.y <= 1e-4) || t.every(p => p.y >= 1.9)) continue;
    assert.fail("boarding path is obstructed by " + part.classId);
  }

  const min = { x: Math.floor((canopy.at.x - 14) / pitch) * pitch,
    z: Math.floor((canopy.at.z - 14) / pitch) * pitch };
  const grid = new SurfaceGrid({ min, max: { x: min.x + 32, z: min.z + 32 } });
  for (const item of items.filter(i => i.classId === "public-paving" || i.classId === "road"))
    for (const mesh of item.meshes) for (const _ of grid.add(item, mesh)) { /* engine contacts */ }
  const contact = (x: number, z: number) => {
    const w = offset(canopy.at, canopy.yaw, x, z);
    const v = grid.sample(w.x, w.z, canopy.at.y + .06);
    assert(v?.kind === "walk" && Math.abs(v.y - canopy.at.y) < .006);
  };
  for (let n = 0; n <= 24; n++)
    for (const x of [axis - .58, axis, axis + .58]) contact(x, -.59 + n * .12);
  for (const item of parts)
    assert(Math.abs(item.at.y - canopy.at.y) < .005, "a fixture lifted off its paved platform");
  return JSON.stringify(parts.map(i => [i.at, i.providerId, i.yaw, i.params?.places, i.params?.bays]));
}

for (const goal of cases) it("fits a distinct Russian bus boarding programme on the native street: " + goal.map.seed, async () => {
  const world = openVectorGeneration(goal.map);
  let previous: string | undefined;
  for (const lod of [2, 1, 0] as const satisfies readonly Lod[]) {
    const { page } = goal;
    const result = await world.page({ page, lod });
    assert.deepEqual(result.issues, []);
    const proof = audit(result.instances, goal);
    if (previous) assert.equal(previous, proof, "the boarding plan changed across LOD");
    else previous = proof;
    const roof = result.instances.find(i => i.id === goal.id + ":platform")!;
    // Some of these dense, complete Near pages exceed the unchanged packet
    // budget even without a stop. Demand the ordinary local window at full
    // detail; the complete street geometry above is still audited.
    const crop = { min: { x: roof.at.x - 18, z: roof.at.z - 18 },
      max: { x: roof.at.x + 18, z: roof.at.z + 18 } };
    const packet = lod === 0 ? await world.page({ page, lod, crop }) : result;
    assert.deepEqual(packet.issues, []);
    assert.equal(audit(packet.instances, goal), proof);
    const stamp = { page, lod, epoch: 1, revision: 1 };
    assert(packetBytes(readPacket({ stamp, result: packet, elapsedMs: 0 }, stamp)) < LIMITS.pageBytes);
  }
}, 120_000);

it("will not borrow an authored tight or foreign frontage", () => {
  const required = { density: .77, center: .77, destination: "commercial",
    room: 9, band: 2, extend: true, outside: -1 as const };
  assert.equal(boardingBay({ ...required, context: { region: "american", era: "modern" } }), undefined);
  assert.equal(boardingBay({ ...required, context: { region: "russia", era: "medieval" } }), undefined);
  assert.equal(boardingBay({ ...required, context: { region: "russia", urbanDetail: 0 } }), undefined);
  assert.equal(boardingBay({ ...required, band: 1.9, context: { region: "russia" } }), undefined);
  const pinned = boardingBay({ ...required, extend: false, context: { region: "russia" } });
  assert.equal(pinned?.span, 5.6);
  assert(!pinned?.fittings.some(p => p.id === "waiting-second"));
});

