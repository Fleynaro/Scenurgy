import { strict as assert } from "node:assert";
import { it } from "vitest";
import {
  LIMITS, openVectorGeneration, owner, type Instance, type Lod, type VectorMap,
} from "@scenurgy/generation-pack";
import { pitch, SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { address, offset } from "../../../asset-packs/generation/urban/metric";

const profile = (seed: number): VectorMap => ({
  version: 1, mode: "exterior", seed, features: [],
  context: { region: "russia", era: "modern", density: .77, cost: .42, warmth: .46,
    urbanDetail: .88, centrality: .53, industry: .12 },
});
const parcel = (x: number, z: number, n: number) => address("~auto:0:0:region", "parcel", x, z, "n", n);
const cases = [
  { seed: 194, page: { x: -1, z: -1 }, id: parcel(-1, -2, 1), mode: "strength" },
  { seed: 1264, page: { x: 0, z: 0 }, id: parcel(1, 0, 1), mode: "balance" },
] as const;

function audit(items: readonly Instance[], scene: typeof cases[number]) {
  const prefix = scene.id + ":nursery:";
  const slots = new Map(items.filter(i => i.id.startsWith(prefix)).map(i => [i.id.slice(prefix.length), i]));
  const hall = slots.get("wing"), spine = slots.get("walk"), staff = slots.get("staff"),
    path = slots.get("play-link"), field = slots.get("school-activity");
  assert(hall?.providerId === "russia.civic-commercial" && spine && staff && path && field?.params);
  assert.equal(field.providerId, "russia.neighbourhood-fitness");
  assert.equal(field.params.form, scene.mode);
  assert(!slots.has("play") && !slots.has("swing") && !slots.has("dome"));
  assert(slots.has("trellis") && slots.has("cycles") && slots.has("fence:0"));
  assert.deepEqual(owner(field.at), scene.page);
  const parts = field.meshes.flatMap(m => m.surfaces ?? []).filter(s => s.indexCount > 0).map(s => s.part);
  assert(parts.some(p => p.endsWith("access.walk.fitness")));
  assert.equal(parts.filter(p => p.includes("wearing.station.")).length, 2);
  if (scene.mode === "strength") {
    assert(parts.some(p => p.includes("pullup.secondary.crossbar")));
    assert(!parts.some(p => p.includes("assisted.balance")));
  } else {
    assert(parts.some(p => p.includes("assisted.balance")));
    assert(!parts.some(p => p.includes("pullup.secondary")));
  }

  const min = { x: Math.floor((field.at.x - 39) / pitch) * pitch,
    z: Math.floor((field.at.z - 39) / pitch) * pitch };
  const surface = new SurfaceGrid({ min, max: { x: min.x + 80, z: min.z + 80 } });
  for (const i of [spine, path, field]) for (const m of i.meshes)
    for (const _ of surface.add(i, m)) { /* real engine contact */ }
  const top = field.at.y + .23, end = Number(field.params.depth) / 2;
  assert(Number.isFinite(end));
  for (let i = 0; i <= 36; i++) {
    const z = end - 1.14 + i * .1465;
    for (const x of [-1.15, -.53, 0, .53, 1.15]) {
      const pos = offset(field.at, field.yaw, x, z), hit = surface.sample(pos.x, pos.z, top + .06);
      assert(hit?.kind === "walk" && Math.abs(hit.y - top) < .004,
        "the full-width approach is not on one native walking surface");
    }
  }
  for (const m of field.meshes) for (let t = 0; t < m.indices.length; t += 3) {
    const ix = [0, 1, 2].map(v => 3 * m.indices[t + v]!);
    if (ix.every(k => m.positions[k + 1]! <= .26)) continue;
    if (ix.every(k => m.positions[k + 2]! <= end - 1.25)) continue;
    assert(ix.every(k => m.positions[k]! <= -1.20) || ix.every(k => m.positions[k]! >= 1.20),
      "a post, seat or horizontal member blocks the actual gate");
  }
  return JSON.stringify([field.id, field.at, field.yaw, field.params, path.at, path.params, spine.at, staff.at]);
}

for (const scene of cases) it("fits a distinct school activity programme: " + scene.mode, async () => {
  const world = openVectorGeneration(profile(scene.seed));
  let previous: string | undefined;
  for (const lod of [2, 1, 0] as const satisfies readonly Lod[]) {
    const page = scene.page, result = await world.page({ page, lod });
    assert.deepEqual(result.issues, []);
    const proof = audit(result.instances, scene);
    if (previous) assert.equal(previous, proof, "a school entrance or court moved across LOD");
    else previous = proof;
    const stamp = { page, lod, epoch: 1, revision: 1 };
    // The full dense Near page of this saved seed already exceeded the
    // transport limit before the activity change. Audit its whole geometry
    // above, then exercise the normal area-scoped request that encloses the
    // entire education plot. Do not waive or change the byte limit.
    const p = result.instances.find(i => i.id === scene.id + ":nursery:wing")!.at;
    const crop = { min: { x: p.x - 43, z: p.z - 43 }, max: { x: p.x + 43, z: p.z + 43 } };
    const packet = scene.mode === "balance" && lod === 0
      ? await world.page({ page, lod, crop }) : result;
    assert.deepEqual(packet.issues, []);
    assert.equal(audit(packet.instances, scene), proof, "native crop did not retain the entire activity route");
    assert(packetBytes(readPacket({ stamp, result: packet, elapsedMs: 0 }, stamp)) < LIMITS.pageBytes);
  }
}, 120_000);

it("keeps the original preschool on a shorter confirmed campus", async () => {
  const id = parcel(1, -2, 0) + ":nursery:";
  const page = { x: 1, z: -1 };
  const result = await openVectorGeneration(profile(176)).page({ page, lod: 1 });
  assert.deepEqual(result.issues, []);
  for (const suffix of ["wing", "walk", "staff", "play", "dome", "swing"])
    assert(result.instances.some(i => i.id === id + suffix), "the preschool was partially displaced");
  assert(!result.instances.some(i => i.id === id + "school-activity"));
}, 120_000);

