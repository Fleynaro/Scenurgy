import { expect, it } from "vitest";
import {
  createResolver,
  openVectorGeneration,
  owner,
  pageBounds,
  type Instance,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { frontages, relative, streets } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { riverCases } from "./river-scenarios";

const local = (o: XZ, a: number, x: number, z: number) => ({
  x: o.x + x * Math.cos(a) + z * Math.sin(a),
  z: o.z - x * Math.sin(a) + z * Math.cos(a),
});

function survey(map: VectorMap, x: number, z: number) {
  const page = { x, z };
  const input = {
    page,
    map,
    lod: 1 as const,
    bounds: pageBounds(page),
    contextAt: () => map.context ?? {},
    reservations: [],
    resolve: createResolver(),
  };
  const s = surfaceFor(map),
    plan = streets(input, s);
  const plots = frontages(plan, input, s);
  return { s, plan, plots, walks: plots.filter((p) => p.bank) };
}

it("fits upper-bank walks to a real sidewalk on both banks without displacing an accepted plot", () => {
  const { river, narrow } = riverCases();
  for (const map of [river, narrow]) {
    const docks = new Map<string, XZ>();
    for (const x of [-1, 0])
      for (const z of [-1, 0]) {
        const { s, plan, plots, walks } = survey(map, x, z);
        for (const lot of walks) {
          const { bank, at, yaw, width, depth, bounds } = lot;
          if (!bank) throw Error("No landing");
          const deck = plan.pieces.find((p) => p.id === bank.deck),
            approach = plan.pieces.find((p) => p.id === lot.corridor);
          if (!approach || !deck) throw Error("Lost public approach");
          expect(deck.classId).toBe("bridge");
          expect(approach.classId).toBe("road");
          expect(approach.route.links[0]?.deck).toBeUndefined();
          expect(approach.route.tram).toBeUndefined();
          for (const side of [-1, 1]) {
            const q = local(at, yaw, (side * width) / 2, depth / 2),
              r = relative(approach.at, approach.yaw, q);
            expect(Math.abs(r.x)).toBeCloseTo(lot.roadWidth / 2, 7);
            const lengths = approach.route.nodes.map((p) => p.z);
            expect(r.z).toBeGreaterThan(Math.min(...lengths) + 1.4);
            expect(r.z).toBeLessThan(Math.max(...lengths) - 1.4);
            expect(s.groundAt(q)).toBeCloseTo(5, 3);
            expect(s.groundAt(q) + 0.23).toBeCloseTo(approach.at.y + 0.15, 5);
          }
          const inner = local(at, yaw, (-bank.face * width) / 2, 0),
            outer = local(at, yaw, (bank.face * width) / 2, 0);
          expect(s.wetDistance(inner)).toBeLessThan(s.wetDistance(outer));
          for (const p of plots) {
            if (lot === p) continue;
            expect(
              p.bounds.min.x >= bounds.max.x ||
                p.bounds.max.x <= bounds.min.x ||
                p.bounds.min.z >= bounds.max.z ||
                p.bounds.max.z <= bounds.min.z,
            ).toBe(true);
          }
          if (docks.has(lot.id)) expect(at).toEqual(docks.get(lot.id));
          docks.set(lot.id, at);
        }
      }
    expect([...docks.values()].some((p) => p.x < 0)).toBe(true);
    expect([...docks.values()].some((p) => p.x > 0)).toBe(true);
  }
  for (const context of [{ urbanDetail: 0 }, { density: 0 }, { era: "medieval" as const }]) {
    expect(survey({ ...river, context: { ...river.context, ...context } }, 0, 0).walks).toEqual([]);
  }
}, 30000);

it("keeps the river edge open and grounds the furniture across real page and LOD changes", async () => {
  const { river } = riverCases();
  const docks = new Map<string, ReturnType<typeof survey>["walks"][number]>();
  const pages = [
    { x: -1, z: 0 },
    { x: 0, z: -1 },
    { x: 0, z: 0 },
    { x: -1, z: -1 },
  ];
  for (const { x, z } of pages) for (const lot of survey(river, x, z).walks) docks.set(lot.id, lot);
  const capture = async (lod: 0 | 2) => {
    const world = openVectorGeneration(river),
      out = new Map<string, Instance>();
    for (const page of lod === 0 ? pages : [...pages].reverse()) {
      const r = await world.page({ page, lod });
      expect(r.issues).toEqual([]);
      for (const item of r.instances) {
        if (![...docks.keys()].some((id) => item.id.startsWith(id + ":"))) continue;
        expect(out.has(item.id)).toBe(false);
        expect(owner(item.at)).toEqual(page);
        out.set(item.id, item);
      }
    }
    return out;
  };
  const near = await capture(0),
    far = await capture(2);
  let seats = 0,
    shade = 0,
    straddles = 0;
  for (const dock of docks.values()) {
    const walk = near.get(dock.id + ":walk");
    if (!walk) throw Error("No public paving for " + dock.id);
    expect(walk.classId).toBe("public-paving");
    expect(walk.params?.width).toBe(3.2);
    expect(walk.params?.depth).toBe(dock.depth);
    const top = walk.at.y + Number(walk.params?.rise);
    expect(top).toBeCloseTo(5.23, 5);
    const land = new Set<string>();
    for (const [id, p] of near) {
      if (!id.startsWith(dock.id + ":")) continue;
      land.add(JSON.stringify(owner(p.at)));
      expect(far.get(id)?.at).toEqual(p.at);
      expect(far.get(id)?.yaw).toBe(p.yaw);
      expect(far.get(id)?.classId).toBe(p.classId);
      if (p.classId === "tree") expect(p.params?.radius).toBe(1.6);
      if (p.classId === "public-paving") continue;
      expect(p.at.y).toBeCloseTo(top, 3);
      if (p.classId === "bench") seats++;
      if (p.classId === "tree") shade++;
      const axis = relative(walk.at, walk.yaw, p.at);
      expect(Math.abs(axis.x)).toBeGreaterThan(1.6);
      for (const mesh of p.meshes) {
        const delta = p.yaw - walk.yaw;
        for (let i = 0; i < mesh.positions.length; i += 3) {
          const x =
            axis.x +
            Number(mesh.positions[i]) * Math.cos(delta) +
            Number(mesh.positions[i + 2]) * Math.sin(delta);
          if (Math.abs(x) < 1.599) throw Error(id + " intrudes into the walking line");
        }
      }
    }
    if (land.size > 1) straddles++;
  }
  expect(straddles).toBeGreaterThan(0);
  expect(seats).toBeGreaterThan(0);
  expect(shade).toBeGreaterThan(0);
}, 90000);

it("resolves a planted landing in the grouped negative horizon without invalid native dimensions", async () => {
  // Native admission can try a smaller shrub when no tree fits. The
  // silhouette owner sees the raw recipe too; a wrong growth step is not
  // a legitimate reason for replacing all of a nursery with shrubs.
  const world = openVectorGeneration(riverCases().narrow);
  const batch = await world.page({ page: { x: -4, z: -6 }, lod: 2, horizon: true });
  expect(batch.issues).toEqual([]);
  expect(batch.instances.length).toBeGreaterThan(0);
}, 30000);
