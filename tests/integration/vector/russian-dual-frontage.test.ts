import { expect, it } from "vitest";
import type { Bounds, Instance, Lod, Page, VectorMap } from "../../../asset-packs/generation/contracts";
import { LIMITS } from "../../../asset-packs/generation/core/geometry";
import { openVectorGeneration } from "../../../asset-packs/generation/core/page";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

type Witness = {
  /** Existing authored Editor specimen; the algorithm does not branch on this name. */
  readonly name: string;
  /** Resolved parcel identity in the untouched street graph. */
  readonly id: string;
  readonly pages: readonly Page[];
  readonly crop: Bounds;
};
const district: Witness = {
  name: "Staggered market junctions",
  id: JSON.stringify(["streets", "Staggered-market", "parcel", 0, 1, "w", 0]),
  pages: [{ x: -1, z: 1 }, { x: -1, z: 0 }],
  crop: { min: { x: -70, z: 116 }, max: { x: -14, z: 170 } },
};
function example(name: string): VectorMap {
  const match = russiaWorldExamples.find(x => x.name.endsWith(name));
  if (!match) throw Error("Missing Editor fixture " + name);
  return match.map;
}
async function packet(witness: Witness, lod: Lod, map = example(witness.name)) {
  const resolved = new Map<string, Instance>();
  const generator = openVectorGeneration(map);
  for (const page of witness.pages) {
    const stamp = { page, lod, revision: 1, epoch: 1 };
    const result = await generator.page({ page, crop: witness.crop, lod });
    const data = readPacket({ stamp, result, elapsedMs: 0 }, stamp);
    expect(result.issues).toEqual([]);
    expect(packetBytes(data)).toBeLessThan(LIMITS.pageBytes);
    for (const item of result.instances) resolved.set(item.id, item);
  }
  return resolved;
}

for (const lod of [1, 2] as const) {
  it("installs an independent storefront and a rear stair across the signed boundary at LOD " + lod, async () => {
    const rows = await packet(district, lod);
    const home = rows.get(district.id);
    expect(home?.providerId).toBe("russia.khrushchyovka");
    if (!home) throw Error("Missing occupied mixed-use walk-up");
    const keys = [":shop-spur", ":side-return", ":court-walk", ":stair-0", ":footing"] as const;
    const [shop, passage, yard, stair, bedding] = keys.map(k => rows.get(district.id + ":dual-front" + k));
    if (!shop || !passage || !yard || !stair || !bedding) throw Error("Missing physical walk-up entrance surfaces");
    const faces = home.meshes.flatMap(m => m.surfaces ?? []).filter(f => f.indexCount > 0);
    expect(faces.filter(f => f.part.endsWith(".core.entrance.door")).map(f => f.part))
      .toEqual(["rear.s0.f1.core.entrance.door"]);
    expect(faces.some(f => f.part.startsWith("front.") && f.part.endsWith(".grocery.door.pane"))).toBe(true);
    const checks = walkUpContact(home);
    let next = checks.next();
    while (!next.done) next = checks.next();
    if (next.value?.mode !== "strips") throw Error("Missing both physical stair contacts");
    expect(next.value.strips.map(s => s.outward ?? 1).sort()).toEqual([-1, 1]);

    const square = { min: { x: -72, z: 112 }, max: { x: -8, z: 176 } };
    const grid = new SurfaceGrid(square), street = new SurfaceGrid(square), walks = new SurfaceGrid(square);
    for (const i of rows.values()) {
      if (i.classId !== "road" && i.classId !== "public-paving" && i !== home) continue;
      for (const m of i.meshes) {
        for (const _ of grid.add(i, m)) { /* Indexed native body, not the planner envelope. */ }
        if (i !== home) for (const _ of walks.add(i, m)) { /* Support under the exterior stairs. */ }
        if (i.classId === "road") for (const _ of street.add(i, m)) { /* Only genuine road sidewalks. */ }
      }
    }
    const sample = (p: { x: number; z: number }, g = grid) => {
      const t = g.sample(p.x, p.z, 5.27);
      expect(t?.kind).toBe("walk");
      expect(t?.y).toBeCloseTo(5.23, 3);
    };
    for (const p of [shop, passage, yard, stair]) {
      const alongX = Number(p.params?.width) > Number(p.params?.depth);
      const length = Number(alongX ? p.params?.width : p.params?.depth);
      for (const bank of [-.65, 0, .65]) for (let s = -length / 2 + .07; s < length / 2 - .055; s += .13)
        sample(offset(p.at, p.yaw, alongX ? s : bank, alongX ? bank : s), walks);
    }
    // Probe BOTH approaches at the physically emitted outer edge of the
    // first step. This catches a paved run that stops against bare soil.
    const flights = [...next.value.byMesh.values()].flat();
    for (const sign of [-1, 1]) {
      const treads = flights.filter(t => (t.min[2] + t.max[2]) * sign > 0);
      const toe = treads.reduce((a, b) => sign * (sign < 0 ? b.min[2] : b.max[2]) >
        sign * (sign < 0 ? a.min[2] : a.max[2]) ? b : a);
      const z = sign < 0 ? toe.min[2] : toe.max[2];
      const x = (toe.min[0] + toe.max[0]) / 2;
      for (const bank of [-.5, 0, .5]) {
        sample(offset(home.at, home.yaw, x + bank, z + sign * .02));
        const first = offset(home.at, home.yaw, x + bank, z - sign * .02);
        const tread = grid.sample(first.x, first.z, 5.43);
        expect(tread?.kind).toBe("walk");
        expect(tread?.y).toBeCloseTo(5.38, 3);
      }
    }
    for (const mouth of [shop, passage]) {
      const edge = Number(mouth.params?.depth) / 2;
      for (const w of [-.6, 0, .6]) {
        sample(offset(mouth.at, mouth.yaw, w, edge + .3), street);
        for (let mm = -20; mm <= 15; mm++)
          sample(offset(mouth.at, mouth.yaw, w, edge + mm / 1000));
      }
    }
    // The resident courtyard tees into the passage without a soil/kerb step.
    const side = relative(yard.at, yard.yaw, passage.at).x < 0 ? -1 : 1;
    const end = side * Number(yard.params?.width) / 2;
    for (const x of [-.04, .04]) for (const z of [-.75, 0, .75])
      sample(offset(yard.at, yard.yaw, end + x, z));
    expect(bedding.params?.layout).toBe("residential-footing");
    const bearing = new SurfaceGrid(square);
    for (const mesh of bedding.meshes) for (const _ of bearing.add(bedding, mesh)) { /* Only building support. */ }
    const base = home.meshes.flatMap(m => (m.surfaces ?? []).filter(f => f.part === "base").map(f => ({ m, f })));
    expect(base.length).toBeGreaterThan(0);
    for (const { m, f } of base) {
      for (let n = f.firstIndex; n < f.firstIndex + f.indexCount; n++) {
        const i = Number(m.indices[n]) * 3;
        if (Math.abs(Number(m.positions[i + 1])) > .0001) continue;
        const at = offset(home.at, home.yaw, Number(m.positions[i]), Number(m.positions[i + 2]));
        expect(bearing.sample(at.x, at.z, home.at.y + .002)?.y).toBeCloseTo(home.at.y, 3);
      }
    }
    expect(rows.get(district.id + ":dual-front:seat-1")?.classId).toBe("bench");
    expect(rows.get(district.id + ":paving")).toBeUndefined();
  }, 30_000);
}

it("leaves a constrained walk-up and its existing frontage grocery on the original entrance bank", async () => {
  const tooTight = {
    name: "Capital avenue", id: JSON.stringify(["streets", "Editor-Witness", "parcel", 2, 1, "w", 1]),
    pages: [{ x: 1, z: 0 }], crop: { min: { x: 220, z: 11 }, max: { x: 252, z: 42 } },
  };
  const rows = await packet(tooTight, 2);
  const old = rows.get(tooTight.id);
  expect(old?.params?.groundShop).toBe("left");
  expect(old?.meshes.flatMap(m => m.surfaces ?? []).some(f => f.part === "front.s0.f1.core.entrance.door")).toBe(true);
  expect([...rows.keys()].some(id => id.startsWith(tooTight.id + ":dual-front:"))).toBe(false);
}, 30_000);

it("keeps the existing signed 75-home estate and eight stalls before admitting optional dual-front leases", async () => {
  const close = {
    name: "Seeded panel estates",
    id: JSON.stringify(["streets", "~auto:0:0:region", "parcel", 1, -3, "n", 0]),
    pages: [{ x: 1, z: -2 }], crop: { min: { x: 157, z: -181 }, max: { x: 218, z: -139 } },
  };
  for (const lod of [1, 2] as const) {
    const rows = await packet(close, lod);
    const parking = [...rows.values()].find(i => i.id.includes("shared-court") &&
      i.params?.layout === "long-estate-parking" && i.parking?.placed === 8 &&
      i.parking.estimatedDwellings === 75);
    if (!parking) throw Error("Lost the established shared court");
    const prefix = parking.id.slice(0, -"parking".length);
    expect([...rows.values()].filter(i => i.id.startsWith(prefix) && i.classId === "apartment"))
      .toHaveLength(2);
    expect(rows.get(close.id)).toBeUndefined();
    expect([...rows.keys()].some(id => id.startsWith(close.id + ":dual-front:"))).toBe(false);
  }
}, 30_000);
