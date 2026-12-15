import { describe, expect, it } from "vitest";
import {
  openVectorGeneration,
  LIMITS,
  type Instance,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { relative } from "@scenurgy/generation-pack/urban";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { survey } from "@scenurgy/buildings-pack/commercial/survey";
import { marketPlan } from "@scenurgy/buildings-pack/commercial/passage";
import { construction } from "@scenurgy/buildings-pack/commercial/construction";
import { ResidentGround } from "../../apps/client/games/drive/ground";
import { urbanExamples } from "../../apps/client/generation/urban-examples";
import { packetBytes } from "../../apps/client/generation/packet";

/** @param name - An independently editable city, not a builder preset.
 * @returns Actual generator input. A renamed example should fail the probe. */
function drawing(name: string): VectorMap {
  const value = urbanExamples.find((row) => row.name === name);
  if (!value) throw Error("Missing drawing " + name);
  return value.map;
}

/** @param items - Native foreground, including fences and all bus stops.
 * @param market - Oriented commercial building placed in this foreground.
 * Probe the WALKING height at 25 cm intervals, not just an overhead plan.
 * A 0.32 m radius capsule must reach both arcades and turn behind the hall.
 */
function checkWalk(items: readonly Instance[], market: Instance) {
  const plan = market.params && marketPlan(market.params);
  if (!plan) throw Error("No trading hall");
  const ground = new ResidentGround({
    center: { x: Math.floor(market.at.x / 128), z: Math.floor(market.at.z / 128) },
    radius: 1,
    instances: items,
  });
  const { yaw, at } = market,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  const probe = (u: number, v: number) => {
    const x = at.x + c * u + s * v,
      z = at.z - s * u + c * v;
    const floor = ground.sample(x, z, at.y);
    if (!floor || floor.kind !== "walk" || Math.abs(floor.y - at.y) > 0.025)
      throw Error("Unsupported crossing " + JSON.stringify({ x, z, u, v, floor, at }));
    ground.nearby(x, z, 0.32, (b) => {
      if (b.yMin >= at.y + 2.1 || b.yMax <= at.y + 0.01) return;
      const d = relative(b, b.yaw, { x, z });
      if (Math.abs(d.x) < b.halfWidth + 0.32 && Math.abs(d.z) < b.halfLength + 0.32)
        throw Error("Blocked market " + JSON.stringify({ u, v, b }));
    });
  };
  const x = plan.width / 2 + 1.5,
    z = plan.depth / 2 + 1.5;
  for (const side of [-1, 0, 1]) {
    for (let u = -x; u <= x; u += 0.25) probe(u, side * z);
    for (let v = -z; v <= z; v += 0.25) probe(side * x, v);
  }
  // Also charge the interior of every row; an "open" building without
  // stalls colliding would pass a clear-route test by deleting all blocks.
  for (const r of plan.rows) {
    let occupied = false;
    const x = at.x + c * r.x + s * r.z,
      z = at.z - s * r.x + c * r.z;
    ground.nearby(x, z, 0.1, (b) => {
      if (b.yMin <= at.y + 0.002 && b.yMax > at.y + 1.6) occupied = true;
    });
    expect(occupied).toBe(true);
  }
  ground.dispose();
}

describe("open commercial passages", () => {
  it("retains the four entry contracts, the roof section and trading banks without crossing solids", () => {
    for (const marketRoof of ["monitor", "butterfly"])
      for (const marketAisle of [3.2, 6]) {
        const p = decodeCommercial({
          purpose: "market",
          floors: 1,
          marketRoof,
          marketAisle,
          marketBays: 5,
          interior: true,
          width: 22,
          depth: 18,
          storeyHeight: 3.2,
          marketRise: 0.9,
          signage: 1,
          marketLoad: 1,
          awnings: 1,
        });
        expect(construction(p, 145).attachments).toHaveLength(4);
        const shapes = [];
        for (const level of [0, 1, 2]) {
          const { d, entries } = survey(p, 145, level);
          expect(entries).toHaveLength(4);
          expect(d.shapes.filter((s) => s.type === "MarketCanopy")).toHaveLength(
            marketRoof === "monitor" ? 4 : 2,
          );
          expect(
            new Set(d.shapes.filter((s) => s.type === "MarketAwning").map((s) => s.finish)).size,
          ).toBeGreaterThan(2);
          for (const s of d.shapes) {
            if (
              !s.options.solid ||
              s.center[1] + s.size[1] / 2 <= 0.01 ||
              s.center[1] - s.size[1] / 2 >= 2.25
            )
              continue;
            // Vertical and horizontal clearance are independent: a box too
            // far from the centre axis still cannot obstruct the side passage.
            expect(Math.abs(s.center[0]) - s.size[0] / 2).toBeGreaterThanOrEqual(
              marketAisle / 2 - 1e-6,
            );
            expect(Math.abs(s.center[2]) - s.size[2] / 2).toBeGreaterThanOrEqual(1.6 - 1e-6);
          }
          shapes.push(d.shapes.length);
        }
        expect(shapes).toEqual([...new Set(shapes)].sort((a, b) => b - a));
        expect(marketPlan({ ...p, floors: 3 })).toBeUndefined();
        expect(marketPlan({ ...p, purpose: "office" })).toBeUndefined();
      }
  });
  it("hangs both end nameboards outside the folded cladding at each distance", () => {
    for (const marketRoof of ["monitor", "butterfly"])
      for (const marketRise of [0.9, 4.2])
        for (const level of [0, 1, 2]) {
          const p = decodeCommercial({
            purpose: "market",
            floors: 1,
            width: 22,
            depth: 18,
            marketRoof,
            marketRise,
            signage: 1,
          });
          const { d } = survey(p, 223, level);
          const signs = d.shapes.filter((s) => s.type === "Sign");
          expect(signs).toHaveLength(2);
          const shell = d.shapes.filter((s) =>
            ["MarketCanopy", "MarketRoofLight", "RidgeCap", "RoofSeam"].includes(s.type),
          );
          const edge = Math.max(...shell.map((s) => Math.abs(s.center[2]) + s.size[2] / 2));
          for (const sign of signs)
            expect(Math.abs(sign.center[2]) - sign.size[2] / 2 - edge).toBeGreaterThan(0.04);
        }
  });
  it.each([
    ["Tram boulevard", 0, 0, "monitor", 273],
    ["Market tram ring", -1, 1, "butterfly", 418],
    ["Mixed-use metro", -1, -1, "butterfly", 1807],
    ["Market tram ring", 0, 1, "butterfly", 2927],
  ] as const)(
    "keeps the same sheltered routes and packet ceiling for %s (%i,%i)",
    async (name, x, z, profile, seed) => {
      const map = { ...drawing(name), seed },
        page = { x, z };
      const g = openVectorGeneration(map);
      const projections = [];
      for (const lod of [0, 2] as const) {
        const result = await g.page({ page, lod });
        expect(result.issues).toEqual([]);
        expect(
          packetBytes({ stamp: { page, lod, epoch: 1, revision: 1 }, result, elapsedMs: 0 }),
        ).toBeLessThanOrEqual(LIMITS.pageBytes);
        const halls = result.instances.filter((a) => a.params?.marketRoof === profile);
        expect(halls).toHaveLength(1);
        const row = halls[0];
        if (!row) throw Error("Opening not placed");
        const board = result.instances.find((i) => i.id === row.id + ":billboard");
        if (seed === 273 || seed === 2927) {
          if (!board) throw Error("No poster in the kerb pocket");
          const pos = relative(row.at, row.yaw, board.at);
          expect(Math.abs(pos.x) - Number(board.params?.width) / 2).toBeGreaterThan(7);
          expect(board.yaw).toBeCloseTo(row.yaw);
          const tree = result.instances.find((i) => i.id === row.id + ":tree");
          if (tree) {
            const trunk = relative(row.at, row.yaw, tree.at);
            expect(Math.abs(trunk.x) - Number(tree.params?.radius)).toBeGreaterThan(3);
          }
        }
        projections.push({ id: row.id, at: row.at, params: row.params, yaw: row.yaw });
        // On the metro crossing the market centre belongs to one page but
        // its passages cross both seams. Load the actual neighbouring owners,
        // including signs/planting charged to a different page from the hall.
        const items = [...result.instances];
        if (name === "Mixed-use metro") {
          for (const [nx, nz] of [
            [0, -1],
            [0, -2],
            [-1, -2],
          ] as const) {
            const other = await g.page({ page: { x: nx, z: nz }, lod });
            expect(other.issues).toEqual([]);
            items.push(...other.instances);
          }
        }
        checkWalk(items, row);
      }
      expect(projections[0]).toEqual(projections[1]);
      // Distant pages are aligned to 2×2 sectors, including negative owners.
      const sector = { x: 2 * Math.floor(x / 2), z: 2 * Math.floor(z / 2) };
      const distant = await g.page({ page: sector, lod: 2, horizon: true });
      expect(distant.issues).toEqual([]);
      const item = projections[0];
      if (!item) throw Error("No native building");
      const range = distant.instances
        .flatMap((i) => i.meshes.flatMap((m) => m.surfaces ?? []))
        .filter((r) => r.part === item.id);
      expect(range).toHaveLength(1);
      // Four banks and four bearings. Only the folded top has two faces.
      expect(range[0]?.indexCount).toBe(8 * 30 + (profile === "monitor" ? 6 : 2) * 12);
    },
    65000,
  );
  it("keeps genuine stores in plain cities but never promotes sheltered stock on explicit zeros", async () => {
    const map = drawing("Tram boulevard"),
      page = { x: 0, z: 0 };
    for (const context of [{ urbanDetail: 0 }, { density: 0 }, {}]) {
      const g = openVectorGeneration({
        ...map,
        context,
        features: map.features.map((f) => ({ ...f, context })),
      });
      const result = await g.page({ page, lod: 2 });
      expect(result.issues).toEqual([]);
      const leased = result.instances.filter((a) => a.params && marketPlan(a.params));
      if ("urbanDetail" in context || "density" in context) expect(leased).toHaveLength(0);
      else expect(leased).toHaveLength(1);
    }
  }, 45000);
});
