import { expect, it } from "vitest";
import type { Bounds, Instance, Lod, Page } from "../../../asset-packs/generation/contracts";
import { LIMITS } from "../../../asset-packs/generation/core/geometry";
import { openVectorGeneration } from "../../../asset-packs/generation/core/page";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";

interface Witness {
  readonly seed: number;
  readonly key: readonly [number, number, string, number];
  readonly pages: readonly Page[];
  readonly crop: Bounds;
  readonly grid: Bounds;
  readonly lod: Lod;
  readonly doors: number;
  readonly play: boolean;
}
const witnesses: readonly Witness[] = [
  {
    seed: 23042, key: [1, 2, "w", 1], lod: 1, doors: 2, play: true,
    pages: [{ x: -1, z: 1 }, { x: 0, z: 2 }, { x: -1, z: 2 }, { x: 0, z: 1 }],
    crop: { min: { x: -46, z: 209 }, max: { x: 17, z: 271 } },
    grid: { min: { x: -48, z: 208 }, max: { x: 24, z: 280 } },
  },
  {
    seed: 23044, key: [0, -3, "s", 1], lod: 2, doors: 1, play: false,
    pages: [{ x: 0, z: -1 }, { x: 0, z: -2 }, { x: 1, z: -1 }, { x: 1, z: -2 }],
    crop: { min: { x: 91, z: -155 }, max: { x: 147, z: -97 } },
    grid: { min: { x: 88, z: -160 }, max: { x: 152, z: -96 } },
  },
];

for (const w of witnesses) {
  it("installs a complete private entrance and rear garden in River Town " + w.seed, async () => {
    const fixture = russiaWorldExamples.find(f => f.name.endsWith("River town"));
    if (!fixture) throw Error("Missing the authored River Town fixture");
    const generator = openVectorGeneration({ ...fixture.map, seed: w.seed });
    const result = new Map<string, Instance>();
    const id = JSON.stringify(["streets", "River-town", "parcel", ...w.key]);
    for (const page of w.pages) {
      const stamp = { page, lod: w.lod, revision: 1, epoch: 1 };
      const packet = await generator.page({ page, crop: w.crop, lod: w.lod });
      expect(packet.issues).toEqual([]);
      expect(packetBytes(readPacket({ stamp, result: packet, elapsedMs: 0 }, stamp))).toBeLessThan(LIMITS.pageBytes);
      for (const row of packet.instances) {
        if (row.id === id || row.id.startsWith(id + ":dual-front:")) expect(result.has(row.id)).toBe(false);
        result.set(row.id, row);
      }
    }
    const house = result.get(id);
    if (!house) throw Error("Missing the occupied walk-up and its physical entrance");
    const parts = house.meshes.flatMap(m => m.surfaces ?? []);
    const leaves = parts.filter(f => f.part.endsWith(".core.entrance.door") && f.indexCount);
    expect(leaves).toHaveLength(w.doors);
    expect(leaves.every(f => f.part.startsWith("rear."))).toBe(true);
    expect(parts.some(f => f.part.includes(".grocery."))).toBe(false);
    const iteration = walkUpContact(house);
    let event = iteration.next();
    while (!event.done) event = iteration.next();
    if (event.value?.mode !== "strips") throw Error("Native rear steps could not be walked");
    expect(event.value.strips).toHaveLength(w.doors);
    expect(event.value.strips.every(s => s.outward === -1)).toBe(true);
    const court = [...result.values()].filter(p => p.id.startsWith(id + ":dual-front:"));
    expect(court.filter(p => p.classId === "bench")).toHaveLength(2);
    expect(court.filter(p => p.classId === "planter")).toHaveLength(w.play ? 0 : 2);
    expect(court.filter(p => p.classId === "sandpit")).toHaveLength(w.play ? 1 : 0);
    const gable = court.find(p => p.id.endsWith(":side-return"));
    const footing = court.find(p => p.id.endsWith(":footing"));
    if (!gable || !footing) throw Error("Missing gable path or supported base");
    const grid = new SurfaceGrid(w.grid);
    const street = new SurfaceGrid(w.grid);
    for (const actor of [...court, ...[...result.values()].filter(p => p.classId === "road")]) {
      if (!["road", "public-paving"].includes(actor.classId)) continue;
      for (const m of actor.meshes) {
        for (const _ of grid.add(actor, m)) { /* Indexed native height and footprint. */ }
        if (actor.classId === "road") for (const _ of street.add(actor, m)) { /* Receiving sidewalk only. */ }
      }
    }
    for (const x of [-.62, 0, .62]) {
      const edge = Number(gable.params?.depth) / 2;
      const mouth = offset(gable.at, gable.yaw, x, edge + .22);
      expect(street.sample(mouth.x, mouth.z, 5.27)?.kind).toBe("walk");
      for (let mm = -15; mm < 12; mm++) {
        const q = offset(gable.at, gable.yaw, x, edge + mm / 1000);
        expect(grid.sample(q.x, q.z, 5.27)?.y).toBeCloseTo(house.at.y, 3);
      }
    }
    for (const p of court.filter(a => a.classId === "bench" || a.classId === "sandpit"))
      expect(grid.sample(p.at.x, p.at.z, p.at.y + .002)?.y).toBeCloseTo(p.at.y, 3);
    expect(grid.sample(footing.at.x, footing.at.z, house.at.y + .002)?.y).toBeCloseTo(house.at.y, 3);
    expect(court.some(p => p.parking !== undefined)).toBe(false);
  }, 30_000);
}
