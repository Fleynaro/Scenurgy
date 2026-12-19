import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  openVectorGeneration,
  type Area,
  type PageResult,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";

const home = urbanExamples.find((e) => e.name === "Hillside homes")?.map;
if (!home) throw Error("Missing authoritative hillside example");
const source: VectorMap = home;
const p = (x: number, z: number) => ({ x, z });
const zeroArea = (
  id: string,
  left: number,
  bottom: number,
  right: number,
  top: number,
  priority = 9,
  urbanRelief = 0,
): Area => ({
  id,
  kind: "area",
  role: "context",
  priority,
  points: [p(left, bottom), p(right, bottom), p(right, top), p(left, top)],
  context: { urbanRelief },
});
const withAreas = (...areas: Area[]): VectorMap => ({
  ...source,
  features: [...source.features, ...areas],
});

function read(page: PageResult) {
  expect(page.issues).toEqual([]);
  const grid = new SurfaceGrid(page.bounds),
    heights = new Map<string, number>(),
    hard = createHash("sha256");
  let supports = 0;
  for (const instance of page.instances)
    for (const m of instance.meshes) {
      if (m.part === "terrain") {
        for (const _ of grid.add(instance, m)) void _;
        for (let i = 0; i < m.positions.length; i += 3)
          heights.set(
            instance.at.x + m.positions[i]! + "," + (instance.at.z + m.positions[i + 2]!),
            instance.at.y + m.positions[i + 1]!,
          );
      } else if (
        instance.providerId !== "generation:edge-flora" &&
        !instance.id.startsWith('["plant",')
      ) {
        supports++;
        hard.update(
          JSON.stringify([
            instance.id,
            instance.at,
            instance.yaw,
            instance.providerId,
            instance.contact,
            m.part,
            m.material,
          ]),
        );
        for (const blob of [m.positions, m.indices, m.normals, m.colors])
          if (blob) hard.update(Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength));
      }
    }
  expect(heights.size).toBeGreaterThan(1000);
  return { grid, heights, supports, hard: hard.digest("hex") };
}

it("keeps off-grid terrain interpolation and unchanged support across two native owners", async () => {
  // Crosses the signed z=256 seam and is deliberately smaller than the
  // blending radius. Part of the source also lies outside South-hub.
  const claim = zeroArea("Diagonal-host-hold", -215.23, 211.45, -162.12, 269.81);
  const map = withAreas(claim),
    before = openVectorGeneration(map, { inlandShoulder: false }),
    after = openVectorGeneration(map),
    noVeto = openVectorGeneration(source);
  const owners = [
    { x: -2, z: 1, lod: 0 as const },
    { x: -2, z: 2, lod: 2 as const },
  ];
  const checked = [];
  let activeWitness = 0,
    unchangedOutside = 0,
    supports = 0,
    interior = 0;
  for (const o of owners) {
    const stamp = { page: { x: o.x, z: o.z }, lod: o.lod };
    const old = read(await before.page(stamp)),
      next = read(await after.page(stamp));
    const visible = read(await noVeto.page(stamp));
    expect(next.supports).toBe(old.supports);
    expect(next.hard).toBe(old.hard);
    supports += old.supports;
    const minZ = o.z * 128,
      maxZ = minZ + 128;
    for (let x = -215; x < -162.12; x += 1.07)
      for (let z = Math.max(211.46, minZ + 0.017); z < Math.min(269.8, maxZ); z += 1.83) {
        expect(next.grid.sample(x, z)).toEqual(old.grid.sample(x, z));
        const extra = (visible.grid.sample(x, z)?.y ?? 0) - (old.grid.sample(x, z)?.y ?? 0);
        if (extra > 0.2) activeWitness++;
        interior++;
      }
    for (const [key, y] of next.heights) if (y - old.heights.get(key)! > 0.1) unchangedOutside++;
    checked.push(next);
  }
  for (let x = -256; x <= -128; x += 4)
    expect(checked[0]!.heights.get(x + ",256")).toBe(checked[1]!.heights.get(x + ",256"));
  console.info("Massif fill veto", { activeWitness, unchangedOutside, supports, interior });
  expect(interior).toBeGreaterThan(1300);
  expect(activeWitness).toBeGreaterThan(80);
  expect(unchangedOutside).toBeGreaterThan(5);
  expect(supports).toBeGreaterThan(30);
}, 30000);

it("does not grant physical height at a spill, and reopens only a certified interior", () => {
  const outer = zeroArea("Zero-on-slanted-host", -249, 190, -169, 250);
  const layer = zeroArea("Narrower-higher-priority", -223, 201, -184, 224, 10, 1);
  const got = (x: number, z: number, ...areas: Area[]) =>
    surfaceFor(withAreas(...areas)).landscape.inlandHint(p(x, z));
  expect(got(-208, 216)).toBeGreaterThan(1);
  expect(got(-208, 216, outer)).toBe(0);
  expect(got(-208, 216, outer, layer)).toBeGreaterThan(0.5);
  // x=-222 is one metre across the inner edge. An adjacent triangle
  // still intersects the outer hold, so the positive grant cannot lift it.
  expect(got(-222, 216, outer, layer)).toBe(0);
  // The portion spilling out of the literal city cannot create new relief.
  const outerPoint = p(-245, 249);
  const old = surfaceFor(source),
    held = surfaceFor(withAreas(outer));
  expect(held.groundAt(outerPoint)).toBe(old.groundAt(outerPoint));
});
