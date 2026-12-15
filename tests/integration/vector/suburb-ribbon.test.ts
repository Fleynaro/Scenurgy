import { expect, it } from "vitest";
import { openVectorGeneration, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { relative } from "@scenurgy/generation-pack/urban";

function district(density = 0.81): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed: 851,
    context: { era: "modern", density, urbanDetail: 1 },
    features: [
      {
        id: "city",
        kind: "area",
        role: "city",
        points: [
          { x: -420, z: -446 },
          { x: 488, z: -446 },
          { x: 488, z: 481 },
          { x: -420, z: 481 },
        ],
      },
      {
        id: "promenade",
        kind: "line",
        role: "tram",
        width: 14,
        points: [
          { x: -376, z: 114 },
          { x: 337, z: -132 },
        ],
      },
    ],
  };
}

it("opens both fronts onto real sidewalks and leaves adjacent signed leases intact", async () => {
  const map = district();
  const pages = [
    { x: 0, z: -1 },
    { x: 0, z: 0 },
  ];
  const leases = async (lod: 0 | 2) => {
    const world = openVectorGeneration(map);
    const instances: Instance[] = [];
    for (const page of lod === 0 ? pages : pages.slice().reverse()) {
      const result = await world.page({ page, lod });
      expect(result.issues).toEqual([]);
      instances.push(...result.instances);
    }
    const houses = instances.filter((i) => i.id.includes("ribbon") && i.classId === "apartment");
    const programmes = new Set(houses.map((h) => h.params?.groundUse));
    expect(programmes.has("private")).toBe(true);
    expect(programmes.has("retail") || programmes.has("hospitality")).toBe(true);
    const banks = new Set<number>();
    for (const h of houses) {
      const cross = ((h.at.x + 376) * 246 + (h.at.z - 114) * 713) / Math.hypot(246, 713);
      banks.add(Math.sign(cross));
      const paving = instances.find((i) => i.id === h.id + ":paving");
      if (!paving) throw Error("Missing kerb attachment");
      const local = relative(h.at, h.yaw, paving.at);
      expect(local.x).toBeCloseTo(0);
      expect(local.z + Number(paving.params?.depth) / 2).toBeCloseTo(Math.abs(cross) - 7);
      expect(Math.abs(cross) - Number(h.params?.depth) / 2).toBeGreaterThan(7 + 1.9);
      for (const mesh of h.meshes) {
        let nearest = Infinity;
        const p = mesh.positions;
        for (let i = 0; i < p.length; i += 3)
          nearest = Math.min(nearest, Math.abs(cross) - Number(p[i + 2]));
        expect(nearest).toBeGreaterThan(7 + 1.9);
      }
    }
    expect(banks.size).toBe(2);
    return houses.map((i) => i.id).sort();
  };
  expect(await leases(0)).toEqual(await leases(2));
}, 60000);

it("does not turn a line through fields or a sparse suburb into a shopping street", async () => {
  const pasture = district();
  for (const source of [
    district(0),
    district(0.24),
    {
      ...pasture,
      features: pasture.features.map((f) =>
        f.kind === "area" ? { ...f, role: "field" as const } : f,
      ),
    },
  ]) {
    const p = await openVectorGeneration(source).page({ page: { x: 0, z: -1 }, lod: 2 });
    expect(p.instances.some((i) => i.id.includes("ribbon"))).toBe(false);
    expect(p.instances.some((i) => i.source === "promenade")).toBe(true);
  }
}, 30000);
