import {
  LIMITS,
  openVectorGeneration,
  owner,
  type Instance,
  type Lod,
} from "@scenurgy/generation-pack";
import { garden, gardenStock, relative } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
/* eslint-disable no-restricted-imports -- Exercise the private grass generator without exporting it. */
import type { Parcel } from "../../../asset-packs/generation/urban/frontage";
import { gardenGrass } from "../../../asset-packs/generation/urban/sward";
/* eslint-enable no-restricted-imports */

function prove(layer: Instance, pad: Instance) {
  const p = pad.params;
  if (p?.layout !== "play" && p?.layout !== "square") throw Error("Missing legal garden host");
  const apron = Number(p.apron);
  const beds = garden(p.layout, Number(p.width), Number(p.depth) - apron).filter(
    (b) => b.use === "lawn",
  );
  const m = layer.meshes[0];
  if (!m?.surfaceMap || !m.normals || !m.colors) throw Error("No physical foliage");
  expect(layer.contact).toBeUndefined();
  expect(layer.at).toEqual(pad.at);
  expect(layer.yaw).toBe(pad.yaw);
  expect(layer.meshes).toHaveLength(1);
  expect(m.surfaceMap.alpha).toBe(true);
  expect(m.indices).toBeInstanceOf(Uint16Array);
  expect(
    m.positions.byteLength +
      m.indices.byteLength +
      m.colors.byteLength +
      m.normals.byteLength +
      m.surfaceMap.uv.byteLength,
  ).toBeLessThan(128 * 1024);
  const bedAt = (j: number) => {
    const x = Number(m.positions[j * 3]),
      z = Number(m.positions[j * 3 + 2]) + apron / 2;
    return beds.findIndex(
      (b) => Math.abs(x - b.x) < b.width / 2 - 0.09 && Math.abs(z - b.z) < b.depth / 2 - 0.09,
    );
  };
  const host = Array.from({ length: m.positions.length / 3 }, (_, i) => bedAt(i));
  expect(host.includes(-1)).toBe(false);
  // Even a triangle connecting two planted vertices can bridge a walkway.
  for (let i = 0; i < m.indices.length; i += 3) {
    const a = host[Number(m.indices[i])];
    if (
      a === undefined ||
      a !== host[Number(m.indices[i + 1])] ||
      a !== host[Number(m.indices[i + 2])]
    )
      throw Error("Growth on a walkway or outside its signed bed");
  }
  return m.positions;
}

it("fits clusters to planted courses in two full local worlds, not the play ring, way, fence or apron", async () => {
  for (const [seed, page] of [
    [138, { x: 0, z: 0 }],
    [23041, { x: -2, z: -1 }],
  ] as const) {
    const map = russiaWorldExamples.find((e) => e.map.seed === seed && !e.map.context?.winter)?.map;
    if (!map) throw Error("Missing editor example");
    const world = openVectorGeneration(map);
    const lod: Lod = 1;
    const result = await world.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, revision: 1, epoch: 1 } as const;
    const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    const layers = result.instances.filter((i) => i.providerId === "generation:court-planting");
    expect(layers.length).toBeGreaterThan(0);
    const shrubs = layers.reduce((n, i) => n + Number(i.params?.shrubs), 0);
    expect(shrubs).toBeGreaterThan(1);
    const actual = [];
    for (const layer of layers) {
      const id = layer.id.slice(0, -":court-planting".length);
      const pad = result.instances.find((i) => i.id === id + ":paving");
      if (!pad?.params || !pad.source || !pad.context) throw Error("No installed paving");
      const vertices = prove(layer, pad);
      expect(owner(layer.at)).toEqual(page);
      const { width, depth, apron, layout } = pad.params;
      if (layout !== "play" && layout !== "square") throw Error("Unexpected layout");
      const at = {
        x: pad.at.x - (Math.sin(pad.yaw) * Number(apron)) / 2,
        z: pad.at.z - (Math.cos(pad.yaw) * Number(apron)) / 2,
      };
      const lot: Parcel = {
        id,
        source: pad.source,
        context: pad.context,
        yaw: pad.yaw,
        at,
        width: Number(width),
        depth: Number(depth) - Number(apron),
        pavingWidth: Number(width),
        bounds: result.bounds,
        verge: Number(apron),
        kerbReach: 0,
        station: 0,
        count: 1,
        corridor: "test",
        roadWidth: 8.8,
        returns: [],
        block: 1,
        density: 0.72,
        centerScore: 0.48,
        urbanity: 1,
        court: false,
        village: false,
        exposed: false,
      };
      const near = gardenGrass(lot, pad, seed, 0),
        mid = gardenGrass(lot, pad, seed, 1);
      if (!near || !mid) throw Error("Missing canopy");
      const a = prove(near, pad),
        b = prove(mid, pad);
      expect(a.length).toBeGreaterThanOrEqual(b.length);
      expect(near.params?.shrubs).toBe(mid.params?.shrubs);
      expect(gardenGrass(lot, pad, seed, 1)?.meshes[0]?.positions).toEqual(b);
      expect(gardenGrass(lot, pad, seed + 1, 1)?.meshes[0]?.positions).not.toEqual(b);
      expect(gardenGrass(lot, pad, seed, 2)).toBeUndefined();
      for (const c of [
        { winter: 1 },
        { snow: 0.82 },
        { density: 0 },
        { urbanDetail: 0 },
        { region: "american" },
        { era: "medieval" },
      ] as const)
        expect(
          gardenGrass(lot, { ...pad, context: { ...pad.context, ...c } }, seed, 1),
        ).toBeUndefined();
      const stock = gardenStock(lot, layout, seed, 0.23);
      const trees = result.instances.filter(
        (i) => i.classId === "tree" && i.id.startsWith(id + ":garden:"),
      );
      for (const tree of trees) {
        const slot = stock.find((s) => s.id === tree.id);
        if (!slot) throw Error("Unplanned tree");
        const q = relative(slot.at, lot.yaw, tree.at);
        expect(Math.hypot(q.x, q.z)).toBeLessThan(0.001);
      }
      actual.push({ layout, trees: trees.length, vertices: vertices.length / 3, ...layer.params });
    }
    console.log("PlantedCourt", JSON.stringify({ seed, page, bytes, actual }));
  }
}, 35000);
