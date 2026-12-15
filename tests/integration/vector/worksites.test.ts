import { describe, it, expect } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import {
  siteUse,
  relative,
  gardenStock,
  pockets,
  routeProviders,
} from "@scenurgy/generation-pack/urban";
import { examples } from "../../../apps/client/generation/examples";

const lot: Parameters<typeof siteUse>[0] = {
  id: "front",
  source: "avenue",
  context: { urbanDetail: 1 },
  at: { x: -128.7, z: 254.3 },
  yaw: 0.543,
  roadWidth: 18,
  width: 30,
  depth: 30,
  verge: 4.75,
  pavingWidth: 31,
  kerbReach: 0.3,
  density: 0.8,
  station: 0,
  count: 1,
  block: -9,
  corridor: "commercial",
  centerScore: 0.77,
  urbanity: 1,
  returns: [],
  bounds: pageBounds({ x: -2, z: 1 }),
  village: false,
  exposed: false,
  court: false,
};
const target = (seed: number, home: boolean) =>
  siteUse({ ...lot, ...(home && { roadWidth: 6 }) }, home ? "apartment" : "commercial", seed, 0.23);

describe("Occupied work pads and civic furniture", () => {
  it("keeps a real gate on a rotated site, the crane off the shell and no seats in the drive", () => {
    let cranes = 0,
      fuel = 0;
    for (let seed = 0; seed < 128; seed++) {
      const shop = target(seed, false);
      if (shop) {
        fuel++;
        expect(shop[0]?.options[0]?.classId).toBe("filling-station");
        const slab = shop.find((s) => s.id.endsWith(":court"));
        if (!slab) throw Error("No forecourt foundation");
        expect(slab.width).toBeLessThan(lot.width);
        expect(shop.filter((s) => s.id.includes(":verge:")).length).toBeGreaterThanOrEqual(2);
        for (const plant of shop.filter(
          (s) => s.id.includes(":verge:") || s.id.includes(":hedge:"),
        )) {
          const point = relative(lot.at, lot.yaw, plant.at);
          expect(Math.abs(point.x) - plant.width / 2).toBeGreaterThanOrEqual(
            slab.width / 2 - 0.0001,
          );
        }
        expect(shop.some((s) => s.id.includes("bench"))).toBe(false);
      }
      const slots = target(seed, true);
      if (!slots) continue;
      const home = slots[0],
        rig = slots.find((s) => s.id.endsWith(":crane"));
      if (!home || !rig) throw Error("Missing lifting stage");
      cranes++;
      expect(home.options[0]?.params?.interior).toBe(false);
      expect(Number(home.options[0]?.params?.unfinished)).toBeGreaterThan(0);
      const face = relative(lot.at, lot.yaw, home.at).z + home.depth / 2;
      expect(relative(lot.at, lot.yaw, rig.at).z - rig.depth / 2).toBeGreaterThan(face);
      const left = slots.find((s) => s.id.includes(":front-left:")),
        right = slots.find((s) => s.id.includes(":front-right:"));
      if (!left || !right) throw Error("No gate");
      const gap =
        relative(lot.at, lot.yaw, right.at).x -
        right.width / 2 -
        (relative(lot.at, lot.yaw, left.at).x + left.width / 2);
      expect(gap).toBeCloseTo(4.4, 6);
      // These are sealed sheet panels. A picket fence behind the sheet would
      // waste thousands of vertices without adding anything to the silhouette.
      for (const s of slots.filter((s) => s.id.includes(":hoarding:"))) {
        const panel = s.options[0];
        expect(panel?.classId).toBe("fence");
        expect(panel?.params?.pickets).toBe(1);
        expect(panel?.params?.fill).toBe(1);
      }
      expect(
        siteUse({ ...lot, context: { urbanDetail: 0 } }, "apartment", seed, 0.23),
      ).toBeUndefined();
      expect(siteUse({ ...lot, exposed: true }, "apartment", seed, 0.23)).toBeUndefined();
      expect(
        siteUse({ ...lot, context: { era: "medieval" } }, "apartment", seed, 0.23),
      ).toBeUndefined();
    }
    expect(cranes).toBeGreaterThan(2);
    expect(fuel).toBeGreaterThan(3);
  });
  it("retains city services but suppresses optional tables and posters at zero detail", async () => {
    const zero = { ...lot, context: { urbanDetail: 0 } };
    const make = createResolver(routeProviders);
    const seen = new Set<string>();
    for (let seed = 0; seed < 48; seed++) {
      const stock = (input: typeof lot) => [
        ...pockets(input, seed, "commercial", 0.23),
        ...gardenStock(input, "square", seed, 0.23),
      ];
      const low = stock(zero),
        full = stock(lot);
      expect(low.some((s) => s.options[0]?.classId === "street-light")).toBe(true);
      expect(
        low.some((s) => ["advertising-board", "park-table"].includes(s.options[0]?.classId ?? "")),
      ).toBe(false);
      expect(full.length).toBeGreaterThan(low.length);
      for (const s of full) {
        const opt = s.options[0];
        if (!opt || !["park-table", "advertising-board"].includes(opt.classId)) continue;
        const key = String(opt.params?.artwork ?? opt.classId);
        if (seen.has(key)) continue;
        seen.add(key);
        for (const lod of [0, 1, 2] as const) {
          const result = await make({ ...opt, id: s.id, seed, lod, streetside: "square" });
          if (result.issue) throw Error(result.issue.message);
          const { min, max } = result.asset;
          expect(2 * Math.max(Math.abs(min.x), Math.abs(max.x))).toBeLessThanOrEqual(
            s.width + 0.0001,
          );
          expect(2 * Math.max(Math.abs(min.z), Math.abs(max.z))).toBeLessThanOrEqual(
            s.depth + 0.0001,
          );
        }
      }
    }
    expect(seen).toContain("park-table");
    expect(seen.size).toBeGreaterThan(3);
  });
  it("resolves the same signed site in native and sector massing", async () => {
    const map = examples[0]?.map;
    if (!map) throw Error("Missing exterior survey");
    const g = openVectorGeneration({ ...map, context: { ...map.context, urbanDetail: 1 } });
    // Measure just the gate, crane and frame below the sector survey.
    // District bends now put eastern frontages on block (-3,3), not the
    // former northern work pad. Probe the working eastern pad in the same
    // native page and retain the original test's seed and sector anchor.
    const page = { x: -2, z: 2 },
      crop = { min: { x: -198, z: 363 }, max: { x: -172, z: 380 } },
      native = await g.page({ page, lod: 1, crop });
    expect(native.issues).toEqual([]);
    const tower = native.instances.find(
      (i) =>
        Number(i.params?.unfinished) > 0 && native.instances.some((j) => j.id === i.id + ":crane"),
    );
    if (!tower) throw Error("Expected at least one active pad");
    expect(tower.id).toBe(JSON.stringify(["streets", "Core", "parcel", -2, 4, "e", 0]));
    expect(tower.at.x).toBeCloseTo(-189.883, 2);
    expect(tower.at.z).toBeCloseTo(369.404, 2);
    const crane = native.instances.find((j) => j.id === tower.id + ":crane");
    expect(crane?.at.x).toBeCloseTo(-176.165, 2);
    expect(crane?.at.z).toBeCloseTo(373.28, 2);
    expect(crane?.yaw).toBeCloseTo(tower.yaw, 6);
    const sector = await g.page({ page, lod: 2, horizon: true });
    expect(sector.issues).toEqual([]);
    const batches = sector.instances.filter((i) =>
      i.meshes.some((m) => m.surfaces?.some((s) => s.part === tower.id)),
    );
    expect(batches).toHaveLength(1);
    expect(batches[0]?.at.x).toBe(pageBounds(page).min.x);
    expect(batches[0]?.at.z).toBe(pageBounds(page).min.z);
  }, 30_000);
});
