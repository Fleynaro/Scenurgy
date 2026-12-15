import { LIMITS, openVectorGeneration, owner, type Context, type Instance, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { expect, it } from "vitest";

function fixture() {
  const scene = russiaWorldExamples.find((i) => i.map.seed === 23041)?.map;
  if (!scene) throw Error("Missing representative River town drawing");
  return scene;
}
const scene = fixture();

/** @returns A small native packet, with no renderer or mesh mock. */
async function cells(map: VectorMap, pages: readonly Page[]) {
  const solver = openVectorGeneration(map);
  const records = new Map<string, Instance>();
  for (const page of pages) {
    const lod = 1;
    const result = await solver.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, revision: 1, epoch: 1 } as const;
    expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
    for (const r of result.instances) {
      expect(records.has(r.id)).toBe(false);
      records.set(r.id, r);
      if (hasHead(r)) expect(owner(r.at)).toEqual(page);
    }
  }
  return records;
}

function hasHead(i: Instance) {
  return i.meshes.some((m) => m.surfaces?.some((p) => p.part.includes(".turn-head.")));
}

function local(at: XZ, yaw: number, x: number, z: number) {
  const a = Math.cos(yaw), b = Math.sin(yaw);
  return { x: at.x + a * x + b * z, z: at.z - b * x + a * z };
}

it("closes the actual dry quay terminal while preserving the approach's tyre and pedestrian heights", async () => {
  const rows = await cells(scene, [{ x: 2, z: 1 }]);
  const hub = [...rows.values()].find((i) => i.source === "West-quay-road" &&
    i.at.z > 158 && hasHead(i));
  if (!hub) throw Error("Native turn head should close the terminal in the published River town drawing");
  const grid = new SurfaceGrid({ min: { x: 312, z: 192 }, max: { x: 360, z: 240 } });
  for (const m of hub.meshes) Array.from(grid.add(hub, m));
  const tip = { x: 337, z: 216 };
  const sampled = (x: number, z: number, kind: "road" | "walk", y: number) => {
    const p = local(tip, hub.yaw, x, z);
    const hit = grid.sample(p.x, p.z);
    expect(hit?.kind).toBe(kind);
    expect(hit?.y).toBeCloseTo(y, 4);
  };
  for (let z = -0.8; z < 11.8; z += 0.0625) sampled(0, z, "road", 5.08);
  for (const side of [-1, 1])
    for (let z = -0.7; z < 0.5; z += 0.05) sampled(side * 3.85, z, "walk", 5.23);
  // An open turning bay, not a hidden vehicle spawn or a one-way feeder.
  expect(grid.lanes.every((p) =>
    Math.cos(hub.yaw) * (p.z - tip.z) + Math.sin(hub.yaw) * (p.x - tip.x) <= 0.0001)).toBe(true);
  const kerb = hub.meshes.filter((m) => m.material === "routes:walk")
    .flatMap((m) => [...(m.surfaces ?? [])]).filter((s) => s.part.includes("turn-head"));
  expect(kerb.reduce((n, patch) => n + patch.indexCount, 0)).toBeGreaterThanOrEqual(12 * 6);
}, 22_000);

it("keeps the same original stretch when local finishing is explicitly vetoed", async () => {
  const patch: Context = { ...scene.context, urbanDetail: 0 };
  const rows = await cells({ ...scene, context: patch }, [{ x: 2, z: 1 }]);
  expect([...rows.values()].some((i) => i.source === "West-quay-road" && i.at.z > 158))
    .toBe(true);
  expect([...rows.values()].some(hasHead)).toBe(false);
}, 18_000);
