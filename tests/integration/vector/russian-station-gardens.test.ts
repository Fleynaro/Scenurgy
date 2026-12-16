import { it, expect } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
/* eslint-disable no-restricted-imports -- Compare against original unsurveyed bearing geometry. */
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
/* eslint-enable no-restricted-imports */

const key = JSON.stringify(["streets", "Border-towns", "parcel", -4, 0, "w", 1]);
const map = russiaWorldExamples.find(e => e.map.seed === 30691 &&
  e.map.features.some(f => f.id === "Border-towns"))?.map;
if (!map) throw Error("Missing native mixed city");

/** Reconstruct physical bounds from every emitted leaf; a stem on safe
 * ground by itself does not prove that an inclined fan clears the drive. */
function checkGrowth(row: Instance, strip: Instance, station: Instance) {
  expect(row.classId).toBe("grass");
  expect(row.at).toEqual(strip.at);
  expect(row.yaw).toBe(strip.yaw);
  expect(Array.from(obstacles(row, new WeakMap()))).toEqual([]);
  const grid = new SurfaceGrid({ min: { x: -384, z: 128 }, max: { x: -128, z: 256 } });
  let lowest = Infinity, highest = 0;
  for (const mesh of row.meshes) {
    expect(Array.from(grid.add(row, mesh))).toEqual([]);
    for (let j = 0; j < mesh.positions.length; j += 3) {
      const x = Number(mesh.positions[j]), z = Number(mesh.positions[j + 2]);
      const y = Number(mesh.positions[j + 1]);
      lowest = Math.min(lowest, y);
      highest = Math.max(highest, y);
      if (Math.abs(x) >= Number(strip.params?.width) / 2 - 0.1 ||
          Math.abs(z) >= Number(strip.params?.depth) / 2 - 0.1) throw Error("Outside raised lawn");
      const q = relative(station.at, station.yaw, offset(row.at, row.yaw, x, z));
      if (strip.id.endsWith(":rear")) {
        if (q.z > -11.1 || Math.abs(Math.abs(q.x) - 9.275) < 2.6)
          throw Error("Over a kiosk base or planted rear socket");
      } else if (Math.abs(q.x) < 12.6 || q.z >= 0.04) {
        throw Error("Over a hedge, a pump lane or the approach");
      }
    }
  }
  expect(lowest).toBeCloseTo(Number(strip.params?.rise) - 0.008, 5);
  expect(highest - lowest).toBeGreaterThan(0.25);
}

it("fits the Mixed 30691 station on both owners without replacing any slab or touching the drive", async () => {
  const world = openVectorGeneration(map);
  const signatures: unknown[] = [];
  for (const lod of [1, 0, 2] as const) {
    const rows: Instance[] = [], sizes: number[] = [];
    for (const page of [{ x: -3, z: 1 }, { x: -2, z: 1 }]) {
      const result = await world.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, epoch: 1, revision: 1 };
      const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
      expect(bytes).toBeLessThan(LIMITS.pageBytes);
      sizes.push(bytes);
      for (const row of result.instances) if (row.id === key || row.id.startsWith(key + ":")) {
        expect(owner(row.at)).toEqual(page);
        rows.push(row);
      }
    }
    const station = rows.find(i => i.id === key);
    if (!station || station.classId !== "filling-station") throw Error("No native station");
    expect(station.at.x).toBeCloseTo(-265.802, 2);
    expect(rows.find(i => i.id === key + ":paving")?.params?.layout).toBe("fuel-crossing");
    const strips = rows.filter(i => i.params?.layout === "verge");
    const growth = rows.filter(i => i.providerId === "generation:station-garden");
    console.log("Mixed station", lod, sizes, growth.map(i => i.params));
    expect(strips).toHaveLength(3);
    expect(growth).toHaveLength(lod === 2 ? 0 : 3);
    for (const strip of strips) {
      if (!strip.params) throw Error("No bearing dimensions");
      const native = await pavingProvider.build({ id: strip.id, seed: 30691, classId: strip.classId,
        params: strip.params, ...(strip.context && { context: strip.context }), lod });
      const mesh = strip.meshes[0], stock = native.asset?.meshes[0];
      if (!stock || !mesh || !mesh.colors) throw Error("No surveyed station soil");
      expect(mesh.positions).toEqual(stock.positions);
      expect(mesh.indices).toEqual(stock.indices);
      expect(mesh.normals).toEqual(stock.normals);
      expect(mesh.surfaces).toEqual(stock.surfaces);
      expect(mesh.groundProfile).toBe(lod === 2 ? undefined : "sod");
      expect(new Set(mesh.colors).size).toBeGreaterThan(4);
      const garden = growth.find(i => i.id === strip.id + "-beds");
      if (garden) checkGrowth(garden, strip, station);
    }
    if (lod !== 2) signatures.push(growth.map(i => [i.id, i.at, i.params?.shrubs]));
  }
  expect(signatures[1]).toEqual(signatures[0]);
}, 35000);

it("keeps snow-covered station margins clear of green drift geometry", async () => {
  const world = openVectorGeneration({ ...map, context: { ...map.context, snow: 1, winter: 1 } });
  for (const x of [-3, -2]) {
    const out = await world.page({ page: { x, z: 1 }, lod: 1 });
    expect(out.issues).toEqual([]);
    expect(out.instances.some(i => i.id.startsWith(key + ":lawn:"))).toBe(true);
    expect(out.instances.some(i => i.providerId === "generation:station-garden")).toBe(false);
  }
}, 18000);
