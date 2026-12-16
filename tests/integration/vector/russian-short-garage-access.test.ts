import { LIMITS, openVectorGeneration } from "@scenurgy/generation-pack";
import { decodeGarage, garagePlan } from "@scenurgy/russia-pack/urban/parameters";
import { expect, it, vi } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import * as frontage from "../../../asset-packs/generation/urban/frontage";
import { garageCourt } from "../../../asset-packs/generation/urban/garage-court";
import { garageYard } from "../../../asset-packs/generation/urban/garage";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const sites = [
  { page: { x: 0, z: 1 }, address: [-2, 2, "s", 1], x: 40.54783597, z: 184.22173338,
    door: "concrete", walk: 1.65, cutSide: -1, number: 12 },
  { page: { x: 1, z: 0 }, address: [1, 1, "w", 0], x: 174.35522003, z: 56.26261883,
    door: "brick", walk: 1.4, cutSide: 1, number: 44 },
] as const;

for (const site of sites) it("preserves an odd Russian row and gives it a straight real drive " + site.door, async () => {
  const sample = russiaWorldExamples.find(e => e.map.seed === 101);
  if (!sample) throw Error("Missing Russian short garage fixture");
  const map = sample.map;
  const world = openVectorGeneration(map);
  const spy = vi.spyOn(frontage, "frontages");
  const id = JSON.stringify(["streets", "~auto:0:0:region", "parcel", ...site.address]);
  let pins: unknown;
  try {
    for (const lod of [1, 0, 2] as const) {
      const result = await world.page({ page: site.page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page: site.page, lod, epoch: 1, revision: 1 };
      const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
      expect(bytes).toBeLessThan(LIMITS.pageBytes);
      const row = result.instances.find(i => i.id === id);
      const slab = result.instances.find(i => i.id === id + ":paving");
      if (!row?.params || !slab?.params) throw Error("Missing licensed stock");
      expect(slab.params.layout).toBe("garage-row-apron");
      expect(row.params).toMatchObject({ bays: 5, shell: site.door, number: site.number });
      expect(row.at.x).toBeCloseTo(site.x, 7);
      expect(row.at.z).toBeCloseTo(site.z, 7);
      expect(row.at.y).toBeCloseTo(5.23, 6);
      const signature = [row.at, row.yaw, row.params, slab.at, slab.yaw, slab.params];
      if (pins) expect(signature).toEqual(pins);
      pins = signature;

      const call = spy.mock.lastCall;
      const lots: ReturnType<typeof frontage.frontages> | undefined = spy.mock.results.at(-1)?.value;
      if (!call || !lots) throw Error("Missing native terrain reservation handoff");
      const [plan, input, surface] = call;
      const lot = lots.find(p => p.id === id);
      if (!lot) throw Error("Missing original parcel");
      const generic = garageYard(lot, map.seed, 0.23);
      if (!generic) throw Error("Row no longer admitted to the original quota");
      const survey = { plan, surface, lots };
      const proposed = garageCourt(lot, input, generic, survey);
      const cut = proposed?.[1]?.gate;
      expect(cut?.side).toBe(site.cutSide);
      expect(cut?.cut.side).toBe(site.cutSide);
      if (!cut) throw Error("Expected genuine crossing");
      if (lod === 1) {
        const box = { ...lot, width: 13 };
        expect(garageCourt(box, input, generic, survey)).toBeUndefined();
        expect(garageCourt(lot, input, generic, { ...survey, surface: { ...surface, groundAt: () => 5.18 } })).toBeUndefined();
        expect(garageCourt(lot, input, generic, { ...survey, surface: { ...surface, waterAt: () => 5.02 } })).toBeUndefined();
        expect(garageCourt({ ...lot, context: { ...lot.context, era: "medieval" } }, input, generic, survey)).toBeUndefined();
        expect(garageCourt({ ...lot, context: { ...lot.context, region: "american" } }, input, generic, survey)).toBeUndefined();
      }
      const road = result.instances.find(i => i.id === cut.road);
      if (!road) throw Error("Cannot inherit road from another owner");
      const grid = new SurfaceGrid(input.bounds);
      for (const i of [slab, road]) for (const m of i.meshes) Array.from(grid.add(i, m));
      expect(road.meshes.some(m => m.surfaces?.some(s => s.part.includes("drive-ramp")))).toBe(true);
      const halfDepth = Number(slab.params.depth) / 2;
      const apron = Number(slab.params.apron);
      const width = Number(slab.params.width);
      const table = halfDepth - apron;
      const local = (x: number, z: number) => {
        const p = offset(slab.at, slab.yaw, x, z);
        return grid.sample(p.x, p.z);
      };
      const grade = (x: number, z: number) => local(x, z)?.y;
      for (let x = -width / 2 + 0.04; x < width / 2; x += 0.19) {
        const landing = local(x, table + 0.95);
        expect(landing?.kind).toBe("walk");
        expect(landing?.y).toBeCloseTo(5.23, 5);
      }
      const bank = garagePlan(decodeGarage(row.params));
      for (const e of bank.entries) for (let d = 0; d <= e.pullout; d += 0.25) for (const x of [-1.3,0,1.3]) {
        const p = relative(slab.at, slab.yaw, offset(row.at, row.yaw, e.x + x, e.z + d));
        expect(local(p.x, p.z)?.kind).toBe("road");
        expect(grade(p.x, p.z)).toBeCloseTo(5.23, 5);
      }
      const pad = Number(slab.params.padWidth);
      expect(local(-pad / 2 - 0.4, table - 1.3)).toBeUndefined();
      expect(local(pad / 2 + 0.4, table - 1.3)).toBeUndefined();
      for (const x of [-1.85,0,1.85]) for (let d = -4; d < site.walk + 0.23; d += 0.08) {
        expect(grade(x, halfDepth + d)).toBeCloseTo(5.23 - 0.15 * Math.min(1, Math.max(0,d/site.walk)), 4);
      }
      // Outside the new cut, including the far sidewalk, keep the original
      // vertical road edge. No staircase across all five bay approaches.
      expect(grade(4.2, halfDepth + site.walk - 0.04)).toBeCloseTo(5.23, 5);
      const lanes = new WeakMap();
      const blocks = result.instances.flatMap(i => Array.from(obstacles(i, lanes)));
      for (const x of [-1.85,0,1.85]) for (let z = table - 1; z < halfDepth + site.walk + 0.2; z += 0.12) {
        const p = offset(slab.at, slab.yaw, x, z);
        expect(blocks.some(b => {
          if (!b || b.yMin > 7.5 || b.yMax < 5.08) return false;
          const q = relative(b, b.yaw, p);
          return Math.abs(q.x) < b.halfWidth && Math.abs(q.z) < b.halfLength;
        })).toBe(false);
      }
      console.log("SHORT GARAGE", site.door, lod, bytes, row.meshes.reduce((n,m)=>n+m.indices.length/3,0),
        slab.meshes.reduce((n,m)=>n+m.indices.length/3,0), cut.road);
    }
  } finally { spy.mockRestore(); }
}, 25_000);
