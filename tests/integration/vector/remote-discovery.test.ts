import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { openVectorGeneration, type PageResult, type VectorMap } from "@scenurgy/generation-pack";

const seedOnly: VectorMap = { version: 1, mode: "exterior", seed: 93846, features: [] };
// The signed addresses are roughly 0.73 and 1.26 Mm from the origin. Their
// macro-cell centre samples are urban for this seed; no authored polygon,
// startup generation or search over the intervening pages is provided.
const addresses = [
  { x: 4544, z: 3504 },
  { x: -7400, z: 6480 },
] as const;

function fingerprint(result: PageResult) {
  return result.instances.map(({ id, providerId, at, yaw, meshes }) => ({
    id,
    providerId,
    at,
    yaw,
    layers: meshes.map(({ part, material, positions, normals, colors, indices }) => ({
      part,
      material,
      geometry: [positions, normals, colors, indices].map(
        (array) =>
          array &&
          createHash("sha256")
            .update(Buffer.from(array.buffer, array.byteOffset, array.byteLength))
            .digest("hex"),
      ),
    })),
  }));
}

it("discovers native streets and buildings far from the origin on a seed-only map", async () => {
  const request = (session: ReturnType<typeof openVectorGeneration>, index: 0 | 1) =>
    session.page({ page: addresses[index], lod: 2 });
  const concurrent = openVectorGeneration(seedOnly);
  const [first, second] = await Promise.all([request(concurrent, 0), request(concurrent, 1)]);
  for (const result of [first, second]) {
    expect(result.issues).toEqual([]);
    const classes = result.instances.map(({ classId }) => classId);
    expect(classes).toContain("terrain");
    const buildings = result.instances.filter((item) =>
      ["commercial", "apartment", "house", "industrial"].includes(item.classId),
    );
    const roads = result.instances.filter((item) => item.classId === "road");
    expect(buildings.length).toBeGreaterThanOrEqual(4);
    expect(roads.length).toBeGreaterThan(0);
    for (const item of [...buildings, ...roads]) {
      expect(item.meshes.some(({ indices }) => indices.length > 0)).toBe(true);
    }
  }
  const opposite = openVectorGeneration(seedOnly);
  const oppositeSecond = await request(opposite, 1);
  const oppositeFirst = await request(opposite, 0);
  expect(fingerprint(oppositeFirst)).toEqual(fingerprint(first));
  expect(fingerprint(oppositeSecond)).toEqual(fingerprint(second));
  expect(oppositeFirst.dependencies).toEqual(first.dependencies);
  expect(oppositeSecond.dependencies).toEqual(second.dependencies);
}, 45_000);
