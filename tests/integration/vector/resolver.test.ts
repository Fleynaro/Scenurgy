import { describe, expect, it } from "vitest";
import furniture from "@scenurgy/furniture-pack/gallery";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import type { Asset, Provider, ResolveRequest } from "@scenurgy/generation-pack";

// Alternate providers build two genuinely different native sofa designs.
// Neither the editor recipe nor the placement code knows about these IDs.
async function upholstery(model: "sofa" | "sectional"): Promise<Asset> {
  const card = furniture.find((entry) => entry.id === model);
  const defaults = card?.presets[0]?.values;
  if (!card || !defaults) throw Error("Missing furniture stock");
  const params = { ...defaults, lod: "far", seats: 4 };
  const { meshes } = await card.build(params);
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const { positions } of meshes) {
    for (let i = 0; i < positions.length; i += 3) {
      min.x = Math.min(min.x, Number(positions[i]));
      max.x = Math.max(max.x, Number(positions[i]));
      min.y = Math.min(min.y, Number(positions[i + 1]));
      max.y = Math.max(max.y, Number(positions[i + 1]));
      min.z = Math.min(min.z, Number(positions[i + 2]));
      max.z = Math.max(max.z, Number(positions[i + 2]));
    }
  }
  return { classId: "sofa", providerId: "upholstery." + model, min, max, params, meshes };
}

function producer(asset: Asset, requests: ResolveRequest[] = []): Provider {
  return {
    id: asset.providerId,
    classes: [asset.classId],
    build(request) {
      requests.push(request);
      return Promise.resolve({ asset });
    },
  };
}

// A feature on the lower edge of page (-1,0) has geometry on both sides.
// Ask the non-owner first, then the owner. The global context deliberately
// differs from the child and the orientation crosses both local axes.
const pin = {
  kind: "point",
  role: "object",
  id: "reading-seat",
  at: { x: -128, z: 74 },
  yaw: -0.63,
  need: { classId: "sofa", params: { seats: 4 }, context: { royal: 0 } },
};
const map = {
  version: 1,
  mode: "exterior",
  seed: 82547,
  features: [pin],
  context: { gothic: 0.5, royal: 0.9, scifi: 0.7, era: "modern" },
};
const home = { x: -1, z: 0 };
const job = { page: home, lod: 2 } as const;
const west = { page: { x: -2, z: 0 }, lod: 1 } as const;

describe("Public Vector World registry holdouts", () => {
  it("keeps independent stock swappable without changing a single point in the map", async () => {
    const first = await upholstery("sofa");
    const second = await upholstery("sectional");
    expect(first.max.z - first.min.z).not.toBeCloseTo(second.max.z - second.min.z);
    for (const asset of [first, second]) {
      const requests: ResolveRequest[] = [];
      const session = openVectorGeneration(map, { providers: [producer(asset, requests)] });
      const neighbour = await session.page(west);
      expect(neighbour.issues).toEqual([]);
      expect(neighbour.dependencies).toContainEqual(home);
      expect(neighbour.instances.some((i) => i.source === pin.id)).toBe(false);
      const resident = await session.page(job);
      expect(resident.issues).toEqual([]);
      const instances = resident.instances.filter((i) => i.source === pin.id);
      expect(instances).toHaveLength(1);
      const instance = instances[0];
      if (!instance) throw Error("No native instance");
      expect(instance.providerId).toBe(asset.providerId);
      expect(instance.meshes.length).toBe(asset.meshes.length);
      expect(requests[0]?.context).toMatchObject({ ...map.context, royal: 0 });
      const dx = (asset.min.x + asset.max.x) / 2;
      const dz = (asset.min.z + asset.max.z) / 2;
      const c = Math.cos(pin.yaw),
        s = Math.sin(pin.yaw);
      expect(instance.at.x + dx * c + dz * s).toBeCloseTo(pin.at.x, 6);
      expect(instance.at.z + dz * c - dx * s).toBeCloseTo(pin.at.z, 6);
      expect(instance.yaw).toBeCloseTo(pin.yaw, 6);
      const revisit = await session.page({ ...job, lod: 0 });
      expect(revisit.issues).toEqual([]);
      expect(revisit.instances.find((i) => i.source === pin.id)).toMatchObject({
        id: instance.id,
        at: instance.at,
        providerId: asset.providerId,
      });
    }
  });

  it("rejects an undersized declared envelope instead of placing overhanging geometry", async () => {
    const asset = await upholstery("sectional");
    const wrong = producer({ ...asset, max: { ...asset.max, x: asset.min.x + 0.1 } });
    const result = await openVectorGeneration(map, { providers: [wrong] }).page(job);
    expect(result.instances.some((i) => i.source === pin.id)).toBe(false);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ source: pin.id, code: "failed" }),
    );
  });

  it("does not substitute for a provider pinned by the director", async () => {
    const alternative = producer(await upholstery("sectional"));
    const explicit = {
      ...map,
      features: [{ ...pin, need: { ...pin.need, providerId: "upholstery.sofa" } }],
    };
    const result = await openVectorGeneration(explicit, { providers: [alternative] }).page(job);
    expect(result.instances.some((i) => i.source === pin.id)).toBe(false);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ source: pin.id, code: "unsupported" }),
    );
  });
});
