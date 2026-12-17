import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  owner,
  type Instance,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { grovePocketLayout } from "../../../asset-packs/generation/urban/grove-pocket";

const findWalk = (rows: readonly Instance[]) =>
  rows.filter((i) => i.params?.layout === grovePocketLayout);
const paved = (rows: readonly Instance[]) =>
  rows.filter((i) => i.classId === "road" || i.classId === "junction");
const trees = (rows: readonly Instance[]) =>
  rows.filter((i) => i.classId === "tree" || i.classId === "shrub");
const inventory = (rows: readonly Instance[]) => {
  const hash = createHash("sha256");
  for (const i of rows) {
    hash.update(JSON.stringify([i.id, i.at, i.yaw, i.classId, i.providerId, i.params]));
    for (const mesh of i.meshes) {
      hash.update(JSON.stringify([mesh.part, mesh.material, mesh.color, mesh.surfaces]));
      for (const stream of [mesh.positions, mesh.indices, mesh.normals])
        if (stream) hash.update(Buffer.from(stream.buffer, stream.byteOffset, stream.byteLength));
    }
  }
  return hash.digest("hex");
};
const at = (x: number, z: number) => ({ x, z });
const square = (x: number, z: number, u: number, v: number) => [
  at(x, z),
  at(u, z),
  at(u, v),
  at(x, v),
];
const riverTown = russiaWorldExamples.find(
  (e) => e.map.seed === 23041 && !e.map.context?.winter,
)?.map;
if (!riverTown) throw new Error("Missing the authored River Town editor map");
const rotatedCrescent: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 273,
  context: {
    era: "modern",
    region: "russia",
    density: 0.28,
    urbanDetail: 0.82,
    urbanSpread: 0,
    cost: 0.37,
  },
  features: [
    { id: "Workshop-town", kind: "area", role: "city", points: square(-139, -280, 272, 155) },
    {
      id: "Orchard-district",
      kind: "area",
      role: "district",
      points: square(8, 4, 126, 126),
      context: { density: 0.27, cost: 0.42, centrality: 0.12 },
    },
    {
      id: "Creek-bank",
      kind: "line",
      role: "road",
      width: 12.4,
      points: [at(-44, 28), at(21, 27), at(113, 28), at(270, 30)],
    },
    {
      id: "Side-arc",
      kind: "line",
      role: "road",
      width: 6.7,
      points: [at(21, 27), at(26, 68), at(54, 91), at(97, 73), at(113, 28)],
    },
  ],
};

function only<T>(contents: readonly T[], name: string) {
  expect(contents).toHaveLength(1);
  const item = contents[0];
  if (item === undefined) throw new Error(name);
  return item;
}

it.each([
  ["River Town", riverTown, { x: -2, z: -2 }, "South-service", 16.5],
  ["Rotated crescent", rotatedCrescent, { x: 0, z: 0 }, "Side-arc", 13],
] as const)(
  "connects the original recorded grove on %s without moving a tree, road or access",
  async (_name, map, page, source, span) => {
    const withPath = openVectorGeneration(map, { streetGrovePockets: true }),
      original = openVectorGeneration(map);
    let previous: Instance | undefined;
    for (const lod of [1, 2, 0] as const) {
      const before = await original.page({ page, lod });
      const after = await withPath.page({ page, lod });
      expect(before.issues).toEqual([]);
      expect(after.issues).toEqual([]);
      expect(findWalk(before.instances)).toHaveLength(0);
      expect(inventory(paved(after.instances))).toBe(inventory(paved(before.instances)));
      expect(inventory(trees(after.instances))).toBe(inventory(trees(before.instances)));
      const trail = only(findWalk(after.instances), "Expected a single signed connected park path");
      expect(trail.source).toBe(source);
      expect(owner(trail.at)).toEqual(page);
      expect(trail.classId).toBe("public-paving");
      expect(trail.params?.width).toBeGreaterThan(1.7);
      if (previous) expect(trail).toEqual(previous);
      previous = trail;
      const receiver = before.instances.find((i) => i.id === trail.params?.receiver);
      if (!receiver) throw new Error("Missing the real receiving road");
      const mesh = only(trail.meshes, "Expected an indexed gravel walk, not a decaled terrain");
      expect(mesh.material).toBe("grove-gravel");
      const base = new SurfaceGrid(after.bounds),
        composed = new SurfaceGrid(after.bounds);
      for (const m of receiver.meshes) {
        Array.from(base.add(receiver, m));
        Array.from(composed.add(receiver, m));
      }
      Array.from(composed.add(trail, mesh));
      expect(composed.lanes).toEqual(base.lanes);
      const rows = [];
      for (let i = 0; i < mesh.positions.length; i += 18) {
        const f = mesh.positions;
        for (const ratio of [0.05, 0.5, 0.95]) {
          const x = trail.at.x + f[i]! * (1 - ratio) + f[i + 3]! * ratio;
          const z = trail.at.z + f[i + 2]! * (1 - ratio) + f[i + 5]! * ratio;
          const y = trail.at.y + f[i + 1]!;
          const installed = composed.sample(x, z, y);
          expect(installed?.kind).toBe("walk");
          expect(Math.abs((installed?.y ?? 0) - y)).toBeLessThan(0.002);
          if (i === 0 || i === mesh.positions.length - 18) {
            const existing = base.sample(x, z, y);
            expect(existing?.kind).toBe("walk");
            expect(Math.abs((existing?.y ?? 0) - y)).toBeLessThan(0.002);
            if (ratio === 0.5) rows.push({ x, z });
          }
          if (i === 13 * 18) expect(base.sample(x, z, y)).toBeUndefined();
        }
      }
      expect(Math.hypot(rows[1]!.x - rows[0]!.x, rows[1]!.z - rows[0]!.z)).toBeCloseTo(span, 4);
      const stamp = { page, lod, epoch: 1, revision: 1 };
      const bytes = packetBytes(readPacket({ result: after, stamp, elapsedMs: 0 }, stamp));
      const baseline = packetBytes(readPacket({ result: before, stamp, elapsedMs: 0 }, stamp));
      expect(bytes).toBeLessThan(LIMITS.pageBytes);
      expect(bytes - baseline).toBeLessThan(9_000);
    }
  },
  30_000,
);

it.each([
  ["explicit zero", { parkPaths: 0 }],
  ["private residential zoning", { landUse: "residential" }],
  ["industrial zoning", { landUse: "industrial" }],
  ["foreign district", { region: "american" }],
] as const)(
  "doesn't convert the grove under %s",
  async (_name, context) => {
    const map: VectorMap = {
      ...riverTown,
      features: riverTown.features.map((f) =>
        f.id === "South-lanes" ? { ...f, context: { ...f.context, ...context } } : f,
      ),
    };
    const scene = await openVectorGeneration(map, { streetGrovePockets: true }).page({ page: { x: -2, z: -2 }, lod: 1 });
    expect(scene.issues).toEqual([]);
    expect(findWalk(scene.instances)).toHaveLength(0);
    expect(scene.instances.some((i) => i.source === "Station-street" && i.classId === "road")).toBe(
      true,
    );
  },
  20_000,
);

it("doesn't build from a virtual sketch or duplicate at a nearby signed owner", async () => {
  const shifted: VectorMap = {
    ...rotatedCrescent,
    features: rotatedCrescent.features.map((f) =>
      f.role === "road" && f.id === "Side-arc" ? { ...f, points: f.points.slice(0, -1) } : f,
    ),
  };
  for (const [map, page] of [
    [shifted, { x: 0, z: 0 }],
    [riverTown, { x: -2, z: -1 }],
  ] as const) {
    const data = await openVectorGeneration(map, { streetGrovePockets: true }).page({ page, lod: 1 });
    expect(data.issues).toEqual([]);
    expect(findWalk(data.instances)).toHaveLength(0);
  }
}, 20_000);
