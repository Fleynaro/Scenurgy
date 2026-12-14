import { describe, expect, it } from "vitest";
import {
  generatePage,
  openVectorGeneration,
  type VectorMap,
  type PageResult,
  type Provider,
  type XZ,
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

it("reads diagonal crown edges crossing a corner even when no vertex lies inside", async () => {
  const donor = { x: -1, z: -1 };
  const sample = { ...forest, context: { density: 1 } };
  const residents = await generatePage({ map: sample, page: donor, lod: 2 });
  const tree = residents.instances.find((i) => i.classId === "tree" && i.at.x > -8 && i.at.z > -8);
  if (!tree) throw Error("Expected a neighbouring canopy");
  const c = Math.cos(tree.yaw),
    s = Math.sin(tree.yaw);
  const project = (p: XZ) => {
    const x = p.x - tree.at.x,
      z = p.z - tree.at.z;
    return [c * x - s * z, 2, s * x + c * z];
  };
  for (const scale of [0.5, 2]) {
    // Both have overlapping projected AABBs. Only the second edge passes
    // through (0.5,0.5); no vertex of either mesh projects into this page.
    const v = [
      { x: -1, z: scale },
      { x: scale, z: -1 },
      { x: -1, z: -1 },
    ];
    const leaves: Provider = {
      id: "test.offset-crown",
      classes: ["tree"],
      build: (r) =>
        Promise.resolve({
          asset: {
            classId: "tree",
            providerId: "test.offset-crown",
            params: {},
            min: { x: -11, y: 0, z: -11 },
            max: { x: 11, y: 3, z: 11 },
            anchor: { x: 0, y: 0, z: 0 },
            meshes: [
              {
                part: "leaf",
                material: "leaf",
                color: [1, 1, 1],
                indices: new Uint16Array([0, 1, 2]),
                positions: new Float32Array(
                  r.id === tree.id ? v.flatMap(project) : [0, 0, 0, 0, 1, 0.1, 0.1, 1, 0],
                ),
              },
            ],
          },
        }),
    };
    const g = openVectorGeneration(sample, { providers: [leaves] });
    const visible = await g.page({ page, lod: 2 });
    expect(visible.issues).toEqual([]);
    expect(visible.dependencies.some((p) => p.x === donor.x && p.z === donor.z)).toBe(scale > 1);
  }
});
