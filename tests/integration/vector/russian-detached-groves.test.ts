import { describe, expect, it, vi } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Context, type Instance } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
/* eslint-disable no-restricted-imports -- Observe real signed reservations at the terrain handoff. */
import * as terrain from "../../../asset-packs/generation/terrain";
import { groveCover } from "../../../asset-packs/generation/terrain/meadow";
import { touches } from "../../../asset-packs/generation/core/spatial";
/* eslint-enable no-restricted-imports */

/** @param plant - Installed stock in world metres.
 * @returns Measured footprint of the actual rotated triangles, not a radius
 * derived from their acceptance formula. The canopy overhang counts too. */
function footprint(plant: Instance) {
  const c = Math.cos(plant.yaw), s = Math.sin(plant.yaw);
  const min = { x: Infinity, z: Infinity }, max = { x: -Infinity, z: -Infinity };
  for (const mesh of plant.meshes) {
    const p = mesh.positions;
    for (let k = 0; k < p.length; k += 3) {
      const x = plant.at.x + c * Number(p[k]) + s * Number(p[k + 2]);
      const z = plant.at.z - s * Number(p[k]) + c * Number(p[k + 2]);
      min.x = Math.min(min.x, x);
      min.z = Math.min(min.z, z);
      max.x = Math.max(max.x, x);
      max.z = Math.max(max.z, z);
    }
  }
  return { min, max };
}

const site = { x: 0, z: 0, urban: -75, urbanity: 1, settlement: 60,
  road: 22, major: 51, sea: 80, wet: 41, field: 28 };
const detached: Context = { region: "russia", era: "modern", density: 0.27, cost: 0.34 };

it("leaves breaks between thickets, preserves vetoes and thins the same crowns instead of moving them", () => {
  function field(seed: number, patch: Context = {}) {
    return Array.from({ length: 128 }, (_, i) => {
      const p = { ...site, x: 5 * i - 323, z: 0.3 * i };
      return groveCover(seed, p, { ...detached, ...patch }, "canopy");
    });
  }
  const belt = field(43);
  expect(belt).toEqual(field(43));
  expect(belt).not.toEqual(field(1207));
  expect(belt).toEqual(field(43, { winter: 1, snow: 1, wetness: 1 }));
  expect(Math.max(...belt)).toBeGreaterThan(0.1);
  expect(Math.min(...belt)).toBe(0);
  expect(field(43, { density: 0.13 }).every((v, i) => v <= Number(belt[i]))).toBe(true);
  const fading = field(43, { density: 0.31999 });
  expect(Math.max(...fading)).toBeLessThan(0.000001);
  for (const patch of [
    { density: 0 }, { density: 0.32 }, { plantCover: 0 }, { urbanDetail: 0 },
    { centrality: 1 }, { industry: 0.8 }, { region: "american" }, { era: "medieval" },
  ] as const) expect(field(43, patch).every(v => !v)).toBe(true);
  const x = 5 * belt.indexOf(Math.max(...belt)) - 323;
  const z = 0.3 * belt.indexOf(Math.max(...belt));
  expect(groveCover(43, { ...site, x, z }, detached)).toBeGreaterThan(0.1);
  for (const mask of [{ urbanity: 0.2 }, { wet: 1 }, { road: 5 }, { major: 9 }, { field: 1 }, { settlement: 1 }])
    expect(groveCover(43, { ...site, x, z, ...mask }, detached)).toBe(0);
});

describe.each([[-2, 0.27], [1, 0.26]] as const)("River town detached district on signed page %i", (index, density) => {
  it("adds real crowns and a low and high understorey without occupying either street or private plot", async () => {
    const page = { x: index, z: index };
    const spy = vi.spyOn(terrain, "buildTerrain");
    try {
      const map = russiaWorldExamples.find(e => e.map.seed === 23041 && !e.map.context?.winter)?.map;
      if (!map) throw Error("Missing River town drawing");
      const world = openVectorGeneration(map);
      const stems: unknown[] = [], herbs: unknown[] = [];
      for (const lod of [1, 0, 2] as const) {
        const result = await world.page({ page, lod });
        expect(result.issues).toEqual([]);
        const stamp = { page, lod, epoch: 1, revision: 1 };
        const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
        expect(bytes).toBeLessThan(LIMITS.pageBytes);
        const call = spy.mock.lastCall;
        if (!call) throw Error("Missing terrain handoff");
        const [input, surface] = call;
        const local = result.instances.filter(i => input.contextAt(i.at).density === density);
        const trees = local.filter(i => i.classId === "tree" && i.id.startsWith('["plant",5,'));
        const plants = local.filter(i => i.params?.habitat === "grove");
        const rows = [...trees, ...plants];
        const signature = (i: Instance) => [i.id, i.at, i.yaw];
        stems.push(trees.map(signature));
        expect(trees.length).toBeGreaterThan(0);
        if (lod !== 2) {
          herbs.push(plants.map(signature));
          expect(plants.some(i => i.params?.brush === true)).toBe(true);
          expect(plants.some(i => i.params?.shoots)).toBe(true);
          expect(new Set(plants.map(i => i.meshes[0])).size).toBeLessThan(plants.length);
        } else expect(plants).toHaveLength(0);
        let triangles = 0;
        for (const item of rows) {
          expect(owner(item.at)).toEqual(page);
          expect(item.at.y).toBeCloseTo(surface.groundAt(item.at), 5);
          const box = footprint(item);
          expect(input.reservations.find(r => touches(r.bounds, box)), item.id).toBeUndefined();
          triangles += item.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
        }
        console.log("Sparse grove", JSON.stringify({ page, lod, trees: trees.length, plants: plants.length,
          shrubs: plants.filter(i => i.params?.brush).length, triangles, bytes }));
      }
      expect(stems[0]).toEqual(stems[1]);
      expect(stems[0]).toEqual(stems[2]);
      expect(herbs[0]).toEqual(herbs[1]);
    } finally {
      spy.mockRestore();
    }
  }, 25000);
});

