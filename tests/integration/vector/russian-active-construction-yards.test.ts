import { strict as assert } from "node:assert";
import { it } from "vitest";
import {
  LIMITS, openVectorGeneration, owner,
  type Instance, type Lod, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { pitch, SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

function city(seed: number): VectorMap {
  return {
    version: 1, mode: "exterior", seed, features: [],
    context: { region: "russia", era: "modern", density: .71, cost: .42, warmth: .46, urbanDetail: .88 },
  };
}
const site = (x: number, z: number, side: string, station: number) =>
  address("~auto:0:0:region", "parcel", x, z, side, station);
const cases = [
  { seed: 138, page: { x: 1, z: -1 }, id: site(2, -1, "w", 0), phase: .71,
    uses: ["bearing-stack", "crew-roof", "crew-walk", "forms-stack"] },
  { seed: 194, page: { x: 0, z: -1 }, id: site(1, -1, "s", 0), phase: .23,
    uses: ["crew-roof", "crew-walk", "finish-trolley", "site-electrics"] },
] as const;

function verify(items: readonly Instance[], fixture: typeof cases[number]) {
  const { id, page } = fixture;
  const actor = (suffix: string) => items.find(i => i.id === id + suffix);
  const shell = actor(""), crane = actor(":crane"), pad = actor(":paving"),
    sign = actor(":restriction"), crew = actor(":active-site:crew-walk");
  assert(shell?.params?.unfinished === fixture.phase && crane && sign && pad && crew?.params);
  const works = items.filter(i => i.id.startsWith(id + ":active-site:"));
  const fences = works.filter(i => i.classId === "fence");
  const sides = new Set(fences.map(i => i.id.split(":").at(-2)));
  assert.deepEqual([...sides].sort(), ["front-0", "front-1", "front-2", "left", "rear", "right"]);
  assert(!items.some(i => i.id.startsWith(id + ":hoarding:")));
  assert.deepEqual(works.filter(i => i.classId !== "fence").map(i => i.id.split(":").at(-1)).sort(), fixture.uses);
  for (const i of works) assert.deepEqual(owner(i.at), page);

  const pivot = fences[0]!;
  const local = (q: XZ) => relative(pivot.at, pivot.yaw, q);
  const front = local(crew.at).z + Number(crew.params.depth) / 2 - .115;
  const feet = local(crew.at).x;
  assert(Math.abs(feet - 4.1) > 4, "vehicle and staff mouths must not overlap");
  const sidesAtHeight = new Set<string>();
  for (const i of fences) {
    const face = i.id.split(":").at(-2)!;
    assert.deepEqual(i.at, pivot.at);
    for (const m of i.meshes) for (let t = 0; t < m.indices.length; t += 3) {
      const tri = [0, 1, 2].map(d => 3 * m.indices[t + d]!);
      if (Math.max(...tri.map(k => m.positions[k + 1]!)) > 1.9)
        sidesAtHeight.add(face);
      const points = tri.map(k => local(offset(i.at, i.yaw, m.positions[k]!, m.positions[k + 2]!)));
      // If actual fence indices reach the front line, their projection
      // must not obstruct either usable opening, including the piers.
      if (Math.min(...points.map(p => p.z)) > front + .22 ||
          Math.max(...points.map(p => p.z)) < front - .22) continue;
      const lo = Math.min(...points.map(p => p.x)), hi = Math.max(...points.map(p => p.x));
      assert(lo > feet + .80 || hi < feet - .80, "steel intersects pedestrian aperture");
      assert(lo > 6.19 || hi < 2.01, "steel closes the 4.18 m clear vehicle aperture");
    }
  }
  assert.equal(sidesAtHeight.size, sides.size, "every course is a genuine safety screen");

  const min = { x: Math.floor((pivot.at.x - 36) / pitch) * pitch,
    z: Math.floor((pivot.at.z - 36) / pitch) * pitch };
  const ground = new SurfaceGrid({ min, max: { x: min.x + 80, z: min.z + 80 } });
  for (const i of [pad, crew]) for (const m of i.meshes)
    for (const _ of ground.add(i, m)) { /* native contact indices */ }
  const top = crew.at.y + Number(crew.params.rise), padTop = pad.at.y + Number(pad.params?.rise);
  for (const dx of [-.59, 0, .59]) for (let z = front - 2.35; z <= front; z += .13) {
    const p = offset(pivot.at, pivot.yaw, feet + dx, z);
    const hit = ground.sample(p.x, p.z, top + .05);
    assert(hit && Math.abs(hit.y - top) < .005, "staff threshold is floating or broken");
  }
  for (const x of [2.24, 4.10, 5.96]) for (const z of [front - 1, front, front + .22]) {
    const p = offset(pivot.at, pivot.yaw, x, z);
    const hit = ground.sample(p.x, p.z, padTop + .04);
    assert(hit && Math.abs(hit.y - padTop) < .005, "original cargo threshold is not supported");
  }
  return works.map(i => [i.id, i.classId, i.at, i.yaw, Object.entries(i.params ?? {}).filter(([k]) => k !== "lod")]);
}

for (const fixture of cases) it("fits a complete native construction compound at stage " + fixture.phase, async () => {
  const { page, seed } = fixture;
  const world = openVectorGeneration(city(seed));
  let geometry: ReturnType<typeof verify> | undefined;
  for (const lod of [2, 1, 0] as const satisfies readonly Lod[]) {
    const result = await world.page({ page, lod });
    assert.deepEqual(result.issues, []);
    const proof = verify(result.instances, fixture);
    if (geometry) assert.deepEqual(proof, geometry);
    else geometry = proof;
    const stamp = { page, lod, epoch: 1, revision: 1 };
    assert(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp)) < LIMITS.pageBytes);
  }
}, 120_000);

it("keeps a tight, ineligible construction yard and its existing plan", async () => {
  const id = site(-3, 0, "n", 0);
  const result = await openVectorGeneration(city(194)).page({ page: { x: -2, z: 1 }, lod: 1 });
  assert.deepEqual(result.issues, []);
  assert(result.instances.find(i => i.id === id)?.params?.unfinished === .51);
  assert(result.instances.some(i => i.id === id + ":restriction"));
  assert(result.instances.some(i => i.id.startsWith(id + ":hoarding:")));
  assert(!result.instances.some(i => i.id.startsWith(id + ":active-site:")));
}, 120_000);

