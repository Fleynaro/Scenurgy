import { expect, it } from "vitest";
import { openVectorGeneration, type PageResult } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { LIMITS, PAGE_SIZE } from "@scenurgy/generation-pack/authoring";
import { readPacket, packetBytes } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

const growth = (p: PageResult) =>
  p.instances.filter((i) => i.providerId === "generation:edge-flora");

it("keeps last homes, wild grass and brush in one signed precinct without replacing the street", async () => {
  const map = urbanExamples.find((i) => i.name === "Hillside homes")?.map;
  if (!map) throw Error("Missing hillside precinct");
  const surface = surfaceFor(map);
  const run = openVectorGeneration(map);
  const page = { x: -4, z: 0 };
  const near = await run.page({ page, lod: 0 });
  const plants = growth(near);
  expect(near.issues).toEqual([]);
  expect(near.instances.some((i) => i.classId === "house")).toBe(true);
  expect(near.instances.some((i) => i.classId === "road")).toBe(true);
  expect(plants.length).toBeGreaterThan(22);
  const brush = plants.filter((i) => i.params?.brush);
  expect(brush.length).toBeGreaterThan(6);
  expect(brush.length).toBeLessThan(plants.length);
  // Sharing one swatch and geometry per slope band is the basis for
  // thin-instanced rendering. Equal bytes in distinct arrays are not enough.
  const stock = new Set(plants.map((i) => i.meshes[0]));
  expect(stock.size).toBeLessThanOrEqual(15);
  const atlas = new Set<Uint8Array>();
  let triangles = 0;
  let valid = true;
  for (const i of plants) {
    const mesh = i.meshes[0];
    if (!mesh?.surfaceMap?.alpha || !mesh.surfaceMap.alphaCutoff) throw Error("No meadow alpha");
    atlas.add(mesh.surfaceMap.rgba);
    const { x, z } = i.at;
    expect(i.classId).toBe("grass");
    expect(i.contact).toBeUndefined();
    expect(i.at.y).toBeCloseTo(surface.groundAt(i.at), 4);
    expect(surface.waterAt(i.at)).toBeUndefined();
    expect(surface.landscape.survey(i.at).road).toBeGreaterThan(2.6);
    const c = Math.cos(i.yaw),
      s = Math.sin(i.yaw);
    triangles += mesh.indices.length / 3;
    for (let k = 0; k < mesh.positions.length; k += 3) {
      const a = Number(mesh.positions[k]),
        b = Number(mesh.positions[k + 2]);
      if (
        Math.floor((x + c * a + s * b) / PAGE_SIZE) !== page.x ||
        Math.floor((z - s * a + c * b) / PAGE_SIZE) !== page.z
      )
        valid = false;
    }
  }
  expect(valid).toBe(true);
  expect(atlas.size).toBe(1);
  const stamp = { page, lod: 0 as const, epoch: 1, revision: 1 };
  expect(packetBytes(readPacket({ stamp, result: near, elapsedMs: 0 }, stamp))).toBeLessThan(
    LIMITS.pageBytes,
  );
  const mid = growth(await run.page({ page, lod: 1 }));
  expect(mid.map((i) => i.id)).toEqual(plants.map((i) => i.id));
  expect(mid.reduce((n, i) => n + Number(i.meshes[0]?.indices.length) / 3, 0)).toBeLessThan(
    triangles * 0.56,
  );
  expect(growth(await run.page({ page, lod: 2 }))).toHaveLength(0);
  for (const change of [{ urbanDetail: 0 }, { snow: 1 }]) {
    const quiet = openVectorGeneration({ ...map, context: { ...map.context, ...change } });
    expect(growth(await quiet.page({ page, lod: 1 }))).toHaveLength(0);
  }
}, 45000);
