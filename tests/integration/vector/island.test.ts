import { describe, expect, it } from "vitest";
import type { Feature, VectorMap } from "@scenurgy/generation-pack/authoring";
import { openVectorGeneration, pageBounds } from "@scenurgy/generation-pack";
import { buildTerrain, surfaceFor } from "@scenurgy/generation-pack/terrain";

type Region = Extract<Feature, { kind: "area" }>;

function ring(
  id: string,
  role: Region["role"],
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): Region {
  return {
    kind: "area",
    role,
    id,
    points: [
      { x: x0, z: z0 },
      { x: x1, z: z0 },
      { x: x1, z: z1 },
      { x: x0, z: z1 },
    ],
  };
}
const world = (...features: Feature[]): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed: 32789,
  features,
});
const gulf = ring("gulf", "sea", -1024, -960, 1090, 871);
const island = ring("headland", "land", -215, -192, 104, 328);
const ridge = ring("spine", "mountain", -110, 20, 73, 110);
const lake = ring("crater", "lake", 14, 44, 36, 100);

describe("Marine land | dry relief independent of urban fill", () => {
  it("keeps mountain relief and a nested lake under both authoring orders", () => {
    for (const features of [
      [gulf, island, ridge, lake],
      [lake, ridge, island, gulf],
    ]) {
      const field = surfaceFor(world(...features));
      for (const [x, wet] of [
        [-64, false],
        [20, true],
        [62, false],
        [100, false],
        [114, true],
      ] as const) {
        const p = { x, z: 64 };
        expect(field.waterAt(p) === 0).toBe(wet);
        expect(field.wetDistance(p) < 0).toBe(wet);
        expect(field.groundAt(p) < 0).toBe(wet);
        expect(field.urbanityAt(p)).toBe(0);
      }
      expect(field.seaDistance({ x: 20, z: 64 })).toBe(84);
      expect(field.groundAt({ x: -64, z: 64 })).toBeGreaterThan(12);
    }
    const inland = { x: 64, z: 95 };
    expect(surfaceFor(world(island, ridge)).groundAt(inland)).toBe(
      surfaceFor(world(ridge)).groundAt(inland),
    );
  });

  it("renders sea, dry land, freshwater, dry land in the same signed page, without roads or beach equipment", async () => {
    const map = { ...world(gulf, island, ridge, lake), context: { density: 0, warmth: 0.88 } };
    const result = await openVectorGeneration(map).page({ page: { x: 0, z: 0 }, lod: 1 });
    expect(result.issues).toEqual([]);
    expect(result.instances.map((i) => i.classId).sort()).toEqual(["terrain", "water"]);
    // Compare against real vertex buffers, not just the source polygon.
    const row = (kind: string): Map<number, number> => {
      const h = new Map<number, number>();
      for (const i of result.instances) {
        if (i.classId !== kind) continue;
        for (const m of i.meshes) {
          const v = m.positions;
          for (let k = 0; k < v.length; k += 3) {
            if (v[k + 2] === 64) h.set(Number(v[k]), Number(v[k + 1]));
          }
        }
      }
      return h;
    };
    const soil = row("terrain"),
      surface = row("water");
    for (const x of [120, 20]) {
      expect(surface.get(x)).toBe(0);
      expect(soil.get(x)).toBeLessThan(0);
    }
    for (const x of [100, 60, 4]) {
      expect(surface.has(x)).toBe(false);
      expect(soil.get(x)).toBeGreaterThan(0);
    }
  });

  it("reports a missing islet only where a sea is asking for physical fill", async () => {
    const tiny = ring("islet", "land", 65, 65, 67, 67);
    const request = (...features: Feature[]) =>
      openVectorGeneration({ ...world(...features), context: { density: 0 } }).page({
        page: { x: 0, z: 0 },
        lod: 2,
      });
    const result = await request(gulf, tiny);
    expect(result.issues).toMatchObject([{ source: "islet", code: "unsupported" }]);
    expect((await request(tiny)).issues).toEqual([]);
  });

  it("pins facilities to the actual coast beside a setback settlement, not the inland town outline", async () => {
    const smallTown = ring("quay", "settlement", -240, -115, 82, 156);
    // Explicit source polygons alone must not turn the whole island into a resort.
    const probe = async (...features: Feature[]) => {
      const map = world(gulf, island, ...features);
      const z = { x: 0, y: 0, z: 0 },
        page = { x: 0, z: 0 };
      const result = await buildTerrain(
        {
          map,
          page,
          lod: 2,
          bounds: pageBounds(page),
          reservations: [],
          contextAt: () => ({ density: 0.8, warmth: 0.81 }),
          resolve: ({ classId, params }) =>
            Promise.resolve({
              asset: {
                classId,
                params: params ?? {},
                providerId: "survey",
                min: z,
                max: z,
                meshes: [],
              },
            }),
        },
        surfaceFor(map),
      );
      expect(result.issues).toEqual([]);
      return result.instances.filter((i) => i.classId === "beach");
    };
    const populated = await probe(smallTown);
    expect(populated.length).toBeGreaterThan(2);
    for (const item of populated) {
      expect(item.at.x).toBeGreaterThan(87);
      expect(item.at.x).toBeLessThan(97);
    }
    expect(await probe()).toHaveLength(0);
  });
});
