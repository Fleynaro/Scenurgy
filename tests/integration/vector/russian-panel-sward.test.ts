import {
  createResolver, LIMITS, openVectorGeneration, owner, type Instance, type Lod,
} from "@scenurgy/generation-pack";
import { panelTiles, relative, routeProviders } from "@scenurgy/generation-pack/urban";
import { describe, expect, it } from "vitest";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
/* eslint-disable no-restricted-imports -- Compare native tuft geometry and lawn texture without publishing private rendering probes. */
import type { Parcel } from "../../../asset-packs/generation/urban/frontage";
import { panelBanks, panelBankU, panelSward } from "../../../asset-packs/generation/urban/panel-sward";
import { dice } from "../../../asset-packs/generation/core";
import { aggregate } from "../../../asset-packs/generation/terrain/aggregate";
import { lawnMap } from "../../../asset-packs/generation/urban/sward";
import { offset } from "../../../asset-packs/generation/urban/metric";
/* eslint-enable no-restricted-imports */

const context = { era: "modern", region: "russia", density: 0.71, cost: 0.42, urbanDetail: 0.85 } as const;
const at = { x: -25, y: 5, z: -64 };
const lot = {
  id: "measured-court", source: "estate", at, context, yaw: 0.74, width: 22, roadWidth: 8.8,
  depth: 23.5, verge: 4.1, kerbReach: 0.4, pavingWidth: 22, station: 0, count: 1,
  block: 1, corridor: "estate", returns: [], density: 0.71, centerScore: 0.5, urbanity: 1,
  bounds: { min: { x: -40, z: -79 }, max: { x: -10, z: -49 } },
  village: false, court: false, exposed: false,
} as const satisfies Parcel;
const params = { width: 22, depth: 28, apron: 4.5, garden: 6.9, axes: 0, rise: 0.23, layout: "slab-court" } as const;
const pad: Instance = {
  id: lot.id + ":paving", classId: "public-paving", providerId: "base.public-paving",
  at, yaw: lot.yaw, meshes: [], params, context,
};

function tiles(p: Instance) {
  const plan = panelTiles(Number(p.params?.width), Number(p.params?.depth), Number(p.params?.apron),
    Number(p.params?.garden), Number(p.params?.axes));
  if (!plan) throw Error("The installed pad must have valid native grass courses");
  return plan;
}

function proveSward(layer: Instance, p: Instance, max: number) {
  expect(layer.at).toEqual(p.at);
  expect(layer.yaw).toBe(p.yaw);
  expect(layer.classId).toBe("grass");
  expect(layer.contact).toBeUndefined();
  expect(layer.meshes).toHaveLength(1);
  const m = layer.meshes[0];
  if (!m) throw Error("Missing mesh");
  const cards = Number(layer.params?.cards);
  expect(cards).toBeGreaterThan(0);
  expect(cards).toBeLessThanOrEqual(max);
  expect(m.positions.length).toBe(cards * 12);
  expect(m.positions.byteLength + (m.normals?.byteLength ?? 0) + (m.colors?.byteLength ?? 0) +
    (m.surfaceMap?.uv.byteLength ?? 0) + m.indices.byteLength).toBeLessThanOrEqual(29 * 1024);
  const course = tiles(p).filter((t) => t.use === "grass");
  const rise = Number(p.params?.rise);
  for (let i = 0; i < m.positions.length; i += 3) {
    const x = m.positions[i], y = m.positions[i + 1], z = m.positions[i + 2];
    if (x === undefined || z === undefined || y === undefined) throw Error("Incomplete vertex");
    expect(course.some((t) => Math.abs(t.x - x) <= t.width / 2 - 0.055 &&
      Math.abs(t.z - z) <= t.depth / 2 - 0.055)).toBe(true);
    expect(y).toBeGreaterThanOrEqual(rise - 0.0041);
    expect(y).toBeLessThan(rise + 0.27);
  }
  return m;
}

describe("real planted courses of Russian panel courtyards", () => {
  it("clips every vertex at both near tiers and keeps the actual furniture bases clear", () => {
    const seat = { id: "seat", at: offset(pad.at, pad.yaw, -5.7, 5.2),
      width: 2.5, depth: 1.4, options: [{ classId: "bench" }] };
    const lamp: Instance = { ...pad, id: "lamp", at: { ...offset(pad.at, pad.yaw, 2.2, 4.4), y: 5.23 },
      classId: "entry-path-light" };
    for (const lod of [0, 1] as const) {
      const layer = panelSward(lot, pad, [seat], lamp, 176, lod);
      if (!layer) throw Error("Expected grass on a certified clear pad");
      const m = proveSward(layer, pad, lod === 0 ? 128 : 48);
      expect(panelSward(lot, pad, [seat], lamp, 176, lod)).toEqual(layer);
      const beds = tiles(pad).filter((t) => t.use === "grass");
      const used = new Set<string>();
      for (let i = 0; i < m.positions.length; i += 12) {
        const x = (Number(m.positions[i]) + Number(m.positions[i + 6])) / 2;
        const z = (Number(m.positions[i + 2]) + Number(m.positions[i + 8])) / 2;
        const bed = beds.find((b) => Math.abs(b.x - x) < b.width / 2 && Math.abs(b.z - z) < b.depth / 2);
        if (!bed) throw Error("Expected clump root in a certified lawn course");
        const u = (x - bed.x) / (bed.width - 0.58) + 0.5;
        const v = (z - bed.z) / (bed.depth - 0.58) + 0.5;
        const bank = panelBanks(bed.width).find((b) =>
          Math.abs(panelBankU(b.u, bed.x) - u) < 0.125);
        if (!bank) throw Error("Found a scattered tuft beyond planted drifts");
        expect(v).toBeLessThan(0.521);
        used.add(bed.id + ":" + String(bank.u));
      }
      expect(used.size).toBeGreaterThanOrEqual(3);
      const colours = m.colors ?? [];
      expect(Math.max(...colours.filter((_, k) => k % 4 === 0))).toBeLessThan(0.11);
      expect(Math.max(...colours.filter((_, k) => k % 4 === 1))).toBeLessThan(0.211);
      for (let i = 0; i < m.positions.length; i += 3) {
        const v = offset(pad.at, pad.yaw, Number(m.positions[i]), Number(m.positions[i + 2]));
        expect(Math.hypot(v.x - lamp.at.x, v.z - lamp.at.z)).toBeGreaterThan(0.42);
        const s = relative(seat.at, lot.yaw, v);
        expect(Math.abs(s.x) >= seat.width / 2 + 0.129 || Math.abs(s.z) >= seat.depth / 2 + 0.129).toBe(true);
      }
    }
  });

  it("adds no cards to Far, snow, explicit zero, other regions or private driveways", () => {
    expect(panelSward(lot, pad, [], undefined, 176, 2)).toBeUndefined();
    for (const c of [{ snow: 0.78 }, { winter: 1 }, { urbanDetail: 0 }, { density: 0 }, { region: "american" }] as const)
      expect(panelSward(lot, { ...pad, context: { ...context, ...c } }, [], undefined, 176, 1)).toBeUndefined();
    expect(panelSward(lot, { ...pad, params: { ...params, layout: "garden-home" } }, [],
      undefined, 176, 1)).toBeUndefined();
  });

  it("actually mounts the one new layer on unchanged native slabs in estate 176 and authored River Town", async () => {
    for (const seed of [176, 23041]) {
      const map = russiaWorldExamples.find((c) => c.map.seed === seed)?.map;
      if (!map) throw Error("Missing ordinary editor preset");
      const live = openVectorGeneration(map);
      const probe = createResolver(routeProviders, { domain: "exterior" });
      const page = { x: -1, z: -1 };
      const lod: Lod = 1;
      const result = await live.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, revision: 1, epoch: 1 } as const;
      expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
      const layers = result.instances.filter((i) => i.providerId === "generation:panel-sward");
      expect(layers.length).toBeGreaterThan(0);
      for (const layer of layers) {
        const id = layer.id.slice(0, -":panel-sward".length);
        const house = result.instances.find((i) => i.id === id);
        const pad = result.instances.find((i) => i.id === id + ":paving");
        if (!house || !pad) throw Error("A grass layer needs its own native host and finished slab");
        expect(["russia.khrushchyovka", "russia.brezhnevka"]).toContain(house.providerId);
        expect(pad.params?.layout).toBe("slab-court");
        if (!pad.source || !pad.params) throw Error("Missing installed forecourt provenance");
        // Public paving uses one stock cohort per source, independently of
        // its owner's native layer or the amount of street decoration.
        const seedKey = pad.source + ":public-paving:0";
        const original = await probe({
          id: pad.id, classId: pad.classId, providerId: pad.providerId,
          seed: Math.floor(dice(seed, seedKey) * 0x7fffffff), lod,
          ...(pad.context && { context: pad.context }), params: pad.params,
        });
        if (original.issue) throw Error(original.issue.message);
        expect(pad.meshes).toHaveLength(original.asset.meshes.length);
        for (const [index, mesh] of pad.meshes.entries()) {
          const stock = original.asset.meshes[index];
          if (!stock) throw Error("Missing native course");
          if (stock.material !== "garden-soil") {
            expect(mesh).toEqual(stock);
            continue;
          }
          // The provider's own swatch remains untouched. When installed
          // only the turf gets world coordinates and current soil colours.
          expect(stock.surfaceMap?.repeatV).toBe(true);
          expect(stock.surfaceMap?.grain).toBe(0.7);
          expect(stock.surfaceMap?.rgba).toEqual(lawnMap([]).rgba);
          const uv = mesh.surfaceMap?.uv;
          if (!uv) throw Error("Missing terrain coordinates");
          expect(uv.length).toBe(stock.positions.length / 3 * 2);
          expect(mesh.colors?.length).toBe(stock.positions.length / 3 * 4);
          expect(mesh).toEqual({
            ...stock, groundProfile: "sod", color: [1, 1, 1], colors: mesh.colors,
            roughness: 0.94, metallic: 0, surfaceMap: aggregate("soil", [...uv]),
          });
        }
        expect(owner(layer.at)).toEqual(page);
        proveSward(layer, pad, 48);
      }
    }
  }, 35_000);
});
