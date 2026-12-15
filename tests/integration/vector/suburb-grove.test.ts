import { expect, it } from "vitest";
import {
  createResolver,
  openVectorGeneration,
  pageBounds,
  type Instance,
} from "@scenurgy/generation-pack";
import { frontages, streets, relative } from "@scenurgy/generation-pack/urban";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { packetBytes, readPacket, type Stamp } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

it("keeps unbuilt garden streets planted on real soil without borrowing another address", async () => {
  const map = urbanExamples.find((x) => x.name === "Hillside homes")?.map;
  if (!map) throw Error("Missing residential drawing");
  const page = { x: 1, z: -1 };
  const bounds = pageBounds(page);
  const field = surfaceFor(map);
  const stamp: Stamp = { page, lod: 0, epoch: 1, revision: 1 };
  const input = {
    map,
    bounds,
    page,
    contextAt: () => map.context ?? {},
    lod: stamp.lod,
    resolve: createResolver(),
    reservations: [],
  };
  const roads = streets(input, field);
  const lots = frontages(roads, input, field);
  const world = openVectorGeneration(map);
  const near = await world.page({ page, lod: 0 });
  expect(near.issues).toEqual([]);
  expect(packetBytes(readPacket({ stamp, result: near, elapsedMs: 0 }, stamp))).toBeLessThan(
    LIMITS.pageBytes,
  );
  const green = lots.find(
    (p) => p.green && near.instances.some((i) => i.id === p.id + ":green:rough"),
  );
  if (!green) throw Error("No unbuilt garden address");
  const mine = (i: Instance) => i.id.startsWith(green.id + ":green:");
  const patch = near.instances.filter(mine);
  expect(patch.some((i) => i.classId === "tree")).toBe(true);
  expect(patch.filter((i) => i.classId === "public-paving")).toHaveLength(1);
  expect(near.instances.some((i) => i.id === green.id)).toBe(false);
  for (const i of patch) {
    const p = relative(green.at, green.yaw, i.at);
    if (i.classId === "public-paving") {
      expect(i.meshes).toHaveLength(1);
      expect(p.z - Number(i.params?.depth) / 2).toBeCloseTo(green.depth / 2);
    } else if (i.classId === "grass") {
      expect(i.contact).toBeUndefined();
      expect(i.meshes).toHaveLength(1);
      expect(Number(i.params?.bunches)).toBeGreaterThan(65);
      let error = 0,
        reaches = false;
      for (const m of i.meshes)
        for (let k = 0; k < m.positions.length; k += 6) {
          const x = Number(m.positions[k]),
            z = Number(m.positions[k + 2]);
          const y = i.at.y + Number(m.positions[k + 1]);
          const g = field.groundAt({
            x: i.at.x + Math.cos(i.yaw) * x + Math.sin(i.yaw) * z,
            z: i.at.z - Math.sin(i.yaw) * x + Math.cos(i.yaw) * z,
          });
          error = Math.max(error, Math.abs(g - y));
          reaches ||=
            Math.abs(x) > green.width / 2 || Math.abs(z) > green.depth / 2 || Math.abs(x) < 0.8;
        }
      expect(error).toBeLessThan(0.05);
      expect(reaches).toBe(false);
    } else {
      expect(Math.abs(p.z)).toBeLessThan(green.depth / 2);
      expect(Math.abs(p.x)).toBeGreaterThan(1.6);
      expect(Math.abs(p.x)).toBeLessThan(green.width / 2);
    }
  }
  const keys = (list: readonly Instance[]) =>
    list.filter((i) => mine(i) && i.classId !== "grass").map((i) => [i.id, i.classId, i.at, i.yaw]);
  const far = await world.page({ page, lod: 2 });
  expect(far.issues).toEqual([]);
  expect(keys(far.instances)).toEqual(keys(near.instances));
  expect(far.instances.some((i) => mine(i) && i.classId === "grass")).toBe(false);
  // A tiny pin in the interior has priority over this otherwise legal
  // garden, as it would over a house. No independent shoreline of grass
  // appears when development is forbidden.
  const area = {
    min: { x: green.at.x - 0.15, z: green.at.z - 0.15 },
    max: { x: green.at.x + 0.15, z: green.at.z + 0.15 },
  };
  const held = { ...input, reservations: [{ id: "protected", bounds: area }] };
  expect(
    frontages(streets(held, field), held, field).some(
      (p) =>
        p.green &&
        p.id === green.id &&
        p.bounds.min.x < area.max.x &&
        p.bounds.max.x > area.min.x &&
        p.bounds.min.z < area.max.z &&
        p.bounds.max.z > area.min.z,
    ),
  ).toBe(false);
  const quiet = { ...input, contextAt: () => ({ ...map.context, density: 0 }) };
  expect(frontages(roads, quiet, field).some((p) => p.green)).toBe(false);
}, 60000);
