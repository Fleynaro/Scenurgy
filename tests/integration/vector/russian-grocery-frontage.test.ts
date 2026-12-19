import { expect, it } from "vitest";
import type { Bounds, Instance, Lod, Page, VectorMap } from "../../../asset-packs/generation/contracts";
import { LIMITS } from "../../../asset-packs/generation/core/geometry";
import { openVectorGeneration } from "../../../asset-packs/generation/core/page";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";
import { offset } from "../../../asset-packs/generation/urban/metric";

const host = (bay: number) => JSON.stringify(["streets", "Editor-Witness", "parcel", 2, 1, "w", bay]);
const page = { x: 1, z: 0 };
const streetWindow = { min: { x: 220, z: 11 }, max: { x: 252, z: 42 } };
const parts = (i: Instance) => i.meshes.flatMap(m => m.surfaces ?? []);
const editorMap = (name: string) => {
  const example = russiaWorldExamples.find(x => x.name.endsWith(name));
  if (!example) throw new Error("Missing Editor fixture " + name);
  return example.map;
};
async function packet(map: VectorMap, page: Page, crop: Bounds, lod: Lod) {
  const stamp = { page, lod, revision: 1, epoch: 1 };
  const result = await openVectorGeneration(map).page({ page, crop, lod });
  const decoded = readPacket({ stamp, result, elapsedMs: 0 }, stamp);
  expect(result.issues).toEqual([]);
  expect(packetBytes(decoded)).toBeLessThan(LIMITS.pageBytes);
  return result;
}
for (const lod of [2, 1] as const) it("fits a native street grocery and two independent flights at LOD " + lod, async () => {
  const { instances, bounds } = await packet(editorMap("Capital avenue"), page, streetWindow, lod);
  const house = instances.find(i => i.id === host(1));
  const other = instances.find(i => i.id === host(0));
  const paving = instances.find(i => i.id === host(1) + ":paving");
  if (!house || !other || !paving) throw new Error("Missing the two signed walk-ups");
  expect(house.providerId).toBe("russia.khrushchyovka");
  expect([house.params?.floors, house.params?.sections]).toEqual([5, 1]);
  expect(house.at.y).toBeCloseTo(5.23, 5);
  expect(house.at.x).toBeCloseTo(233.15635, 4);
  expect(house.yaw).toBeCloseTo(-0.9258159, 5);
  const draws = parts(house);
  expect(draws.some(d => d.part.endsWith(".core.entrance.door"))).toBe(true);
  for (const opening of ["west", "east", "door"]) {
    const pane = draws.find(d => d.part.endsWith(".grocery." + opening + ".pane"));
    expect(pane?.indexCount).toBeGreaterThan(0);
  }
  expect(draws.some(d => d.part.includes(".grocery.letters."))).toBe(true);
  expect(draws.filter(d => d.part.includes(".grocery.")).every(d => d.part.startsWith("front."))).toBe(true);
  expect(parts(other).some(d => d.part.includes(".grocery."))).toBe(false);
  expect(other.params?.groundShop).toBeUndefined();
  const proof = walkUpContact(house);
  let complete = proof.next();
  while (!complete.done) complete = proof.next();
  const contact = complete.value;
  if (contact?.mode !== "strips") throw new Error("Missing both certified stair flights");
  expect(contact.strips).toHaveLength(2);
  expect([...contact.byMesh.values()].flat()).toHaveLength(8);
  const axis = paving.params?.shopAxis;
  expect(paving.params?.layout).toBe("slab-court");
  if (typeof axis !== "number") throw new Error("No certified public walk at the shop door");
  expect(axis).toBeLessThan(-5);
  const full = new SurfaceGrid(bounds), road = new SurfaceGrid(bounds);
  for (const actor of instances.filter(i => i === house || i === paving || i.classId === "road")) {
    for (const m of actor.meshes) {
      for (const _ of full.add(actor, m)) { /* Native indexed surface. */ }
      if (actor.classId === "road") for (const _ of road.add(actor, m)) { /* Native sidewalk only. */ }
    }
  }
  for (const flank of [0, -.54, .54]) for (let z = 7.84; z < 19.18; z += .065) {
    const p = offset(house.at, house.yaw, axis + flank, z);
    const measured = full.sample(p.x, p.z, 6);
    expect(measured?.kind).toBe("walk");
    expect(measured?.y).toBeCloseTo(5.23, 4);
    if (z > 17.55) expect(road.sample(p.x, p.z, 6)?.kind).toBe("walk");
  }
  const first = offset(house.at, house.yaw, axis, 7.64);
  const entry = offset(house.at, house.yaw, axis, 6.3);
  expect(full.sample(first.x, first.z, 6)?.y).toBeCloseTo(5.38, 4);
  expect(full.sample(entry.x, entry.z, 6)?.y).toBeCloseTo(5.83, 4);
}, 30_000);

it("does not change the quiet 176 panel-court shops, apartment entries or parking programme", async () => {
  const quiet = await packet(editorMap("Seeded panel estates"), { x: 1, z: -2 },
    { min: { x: 157, z: -181 }, max: { x: 218, z: -139 } }, 2);
  expect(quiet.instances.some(i => parts(i).some(d => d.part.includes(".grocery.")))).toBe(false);
  const yard = quiet.instances.find(i => i.params?.layout === "long-estate-parking");
  expect(yard?.parking?.placed).toBe(8);
  expect(yard?.parking?.estimatedDwellings).toBe(75);
  expect(quiet.instances.some(i => i.classId === "apartment" && i.id.includes("shared-court") &&
    parts(i).filter(d => d.part.endsWith(".core.entrance.door")).length === 3)).toBe(true);
}, 30_000);
