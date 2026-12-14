import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  openVectorGeneration,
  generatePage,
  type Area,
  type Pin,
  type Page,
  type Instance,
} from "@scenurgy/generation-pack";
const p = (x: number, z: number) => ({ x, z });
const rect = (x: number, z: number, u: number, v: number) => [p(x, z), p(u, z), p(u, v), p(x, v)];

// Two pages 800km from origin. The upper middle is deliberately a notch,
// where a bounding rectangle would admit a rotated house over its edge.
const signed = (x: number, z: number) => p(-480_000 + x, 640_000 + z);
const district: Area = {
  kind: "area",
  role: "district",
  id: "bend",
  points: [
    signed(8, 8),
    signed(248, 8),
    signed(248, 120),
    signed(145, 120),
    signed(145, 49),
    signed(99, 49),
    signed(99, 120),
    signed(8, 120),
  ],
  required: [
    {
      id: "shelters",
      classId: "house",
      count: 7,
      yaw: 0.357,
      params: { width: 12, depth: 13, floors: 2 },
    },
  ],
};
const field: Area = {
  kind: "area",
  role: "field",
  id: "winter",
  points: [signed(-12, -12), signed(268, -12), signed(268, 136), signed(-12, 136)],
};

function inspect(item: Instance) {
  const hash = createHash("sha256");
  const s = Math.sin(item.yaw),
    c = Math.cos(item.yaw);
  for (const mesh of item.meshes) {
    hash
      .update(mesh.material)
      .update(new Uint8Array(mesh.indices.buffer, mesh.indices.byteOffset, mesh.indices.byteLength))
      .update(
        new Uint8Array(mesh.positions.buffer, mesh.positions.byteOffset, mesh.positions.byteLength),
      );
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const a = Number(mesh.positions[i]),
        b = Number(mesh.positions[i + 2]);
      const x = item.at.x + 480_000 + c * a + s * b;
      const z = item.at.z - 640_000 - s * a + c * b;
      if (!(x >= 8 && x <= 248 && z >= 8 && z <= 120 && (z <= 49 || x <= 99 || x >= 145)))
        throw Error("Native vertex outside concave district: " + item.id);
    }
  }
  return { id: item.id, at: item.at, yaw: item.yaw, geometry: hash.digest("hex") };
}

async function observed(features: readonly Area[], order: readonly Page[]) {
  const session = openVectorGeneration({
    version: 1,
    mode: "exterior",
    seed: 302731,
    features,
    context: { density: 0, era: "modern" },
  });
  const found = [];
  for (const page of order) {
    const output = await session.page({ page, lod: 2 });
    expect(output.issues).toEqual([]);
    const houses = output.instances.filter(
      (i) => i.source === district.id && i.classId === "house",
    );
    expect(houses.length).toBeGreaterThan(0);
    found.push(...houses.map(inspect));
  }
  return found.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

describe("Measured source obligations", () => {
  it("allocates the exact global quota once, preserving all vertices across re-demand", async () => {
    const a = p(-3750, 5000),
      b = p(-3749, 5000);
    const first = await observed([district, field], [b, a]);
    expect(first).toHaveLength(7);
    expect(new Set(first.map((i) => i.id)).size).toBe(7);
    expect(await observed([field, district], [a, b])).toEqual(first);
  }, 20_000);
  it("refuses water wholly within a building footprint away from its pin and diagonals", async () => {
    const plot: Area = {
      id: "zoning",
      kind: "area",
      role: "district",
      points: rect(6, 6, 122, 122),
    };
    const pin: Pin = {
      id: "building",
      kind: "point",
      role: "object",
      at: p(56, 56),
      need: {
        classId: "commercial",
        params: { width: 40, depth: 36, floors: 5, footprint: "rectangle", setbacks: 0 },
      },
    };
    const draw = (x: number, z = 56, yaw = 0) =>
      generatePage({
        map: {
          version: 1,
          seed: 48325,
          mode: "exterior",
          features: [
            plot,
            { ...pin, yaw },
            { id: "basin", kind: "area", role: "lake", points: rect(x - 2, z - 2, x + 2, z + 2) },
          ],
        },
        page: p(0, 0),
        lod: 2,
      });
    // The second water patch lies inside the 45° tower's AABB, but the
    // bearing rectangle clears it. Rejecting every broad-phase contact
    // would conceal this regression by declining a legitimate placement.
    for (const dry of [await draw(92), await draw(80, 80, Math.PI / 4)]) {
      expect(dry.issues).toEqual([]);
      expect(dry.instances.some((i) => i.source === pin.id)).toBe(true);
      expect(dry.instances.some((i) => i.classId === "water")).toBe(true);
    }
    const wet = await draw(68);
    expect(wet.issues).toContainEqual(
      expect.objectContaining({ code: "conflict", source: pin.id }),
    );
    expect(wet.instances.some((i) => i.source === pin.id)).toBe(false);
  }, 15_000);
});
