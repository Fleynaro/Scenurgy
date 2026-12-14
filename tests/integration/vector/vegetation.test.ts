import { describe, expect, it } from "vitest";
import {
  generatePage,
  openVectorGeneration,
  type VectorMap,
  type PageResult,
} from "@scenurgy/generation-pack";
import { readPacket, packetBytes, buffers } from "../../../apps/client/generation/packet";

const forest: VectorMap = {
  version: 1,
  seed: 49812,
  mode: "exterior",
  context: { density: 0.8 },
  features: [
    {
      kind: "area",
      role: "forest",
      id: "crown",
      points: [
        { x: -330, z: -200 },
        { x: 370, z: -210 },
        { x: 300, z: 330 },
        { x: -260, z: 200 },
      ],
    },
  ],
};
const page = { x: 0, z: 0 };
function cover(result: PageResult) {
  return result.instances.filter((i) =>
    ["tree", "shrub", "grass", "flower", "rock"].includes(i.classId),
  );
}
function nominal(result: PageResult) {
  return cover(result).map((i) => [i.id, i.providerId, i.at, i.yaw]);
}

describe("Vector World | native vegetation and page ownership", () => {
  it("preserves the same dense stand across tiers, transfer and re-demand with bounded cohorts", async () => {
    const generator = openVectorGeneration(forest);
    const counts: number[] = [];
    const far = await generator.page({ page, lod: 2 });
    for (const lod of [0, 1, 2] as const) {
      const result = await generator.page({ page, lod });
      expect(result.issues).toEqual([]);
      expect(nominal(result)).toEqual(nominal(far));
      const shrubs = cover(result);
      expect(new Set(shrubs.map((i) => i.classId)).size).toBe(5);
      const canopy = shrubs.filter((i) => i.classId === "tree");
      expect(canopy.length).toBeGreaterThan(90);
      expect(canopy.every((i) => i.meshes[0]?.surfaceMap?.alpha === true)).toBe(true);
      expect(new Set(canopy.map((i) => i.params?.height)).size).toBeGreaterThan(1);
      expect(new Set(canopy.map((i) => i.meshes[0]?.positions.buffer)).size).toBeLessThanOrEqual(4);
      expect(new Set(shrubs.map((i) => i.meshes[0]?.positions.buffer)).size).toBeLessThanOrEqual(
        12,
      );
      counts.push(
        shrubs.reduce((n, i) => n + i.meshes.reduce((s, g) => s + g.indices.length / 3, 0), 0),
      );
      const stamp = { epoch: 7, revision: 19, page, lod };
      const outgoing = readPacket({ stamp, result, elapsedMs: 1 }, stamp);
      expect(packetBytes(outgoing)).toBeLessThan(4 * 1024 * 1024);
      // The next job must not surface an atlas detached by this exact transfer.
      const clone = structuredClone(outgoing, { transfer: buffers(outgoing) });
      expect(readPacket(clone, stamp, "frame").result.instances).toHaveLength(
        result.instances.length,
      );
    }
    expect(counts[0]).toBeGreaterThan(Number(counts[1]));
    expect(counts[1]).toBeGreaterThan(Number(counts[2]));
    expect(nominal(await generator.page({ page, lod: 2 }))).toEqual(nominal(far));
  });
  it("excludes the wet channel, honours zero local density and keeps cross-page tree ids unique", async () => {
    const split: VectorMap = {
      ...forest,
      features: [
        ...forest.features,
        {
          kind: "line",
          role: "river",
          id: "reach",
          width: 16,
          points: [
            { x: -220, z: 54 },
            { x: 236, z: 54 },
          ],
        },
        {
          kind: "area",
          role: "context",
          id: "clear",
          context: { density: 0 },
          points: [
            { x: 55, z: -8 },
            { x: 180, z: 0 },
            { x: 180, z: 160 },
            { x: 55, z: 160 },
          ],
        },
      ],
    };
    const west = await generatePage({ map: split, page: { x: -1, z: 0 }, lod: 1 });
    const east = await generatePage({ map: split, page, lod: 1 });
    expect([...west.issues, ...east.issues]).toEqual([]);
    const all = [...cover(west), ...cover(east)];
    expect(all.length).toBeGreaterThan(100);
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
    expect(all.every((i) => Math.abs(i.at.z - 54) > 8 && i.at.x < 55 && i.at.y > 0)).toBe(true);
    expect(east.dependencies).toContainEqual({ x: -1, z: 0 });
    const sparse = await generatePage({
      map: { ...forest, context: { density: 0 } },
      page,
      lod: 1,
    });
    expect(cover(sparse)).toHaveLength(0);
  });
});
