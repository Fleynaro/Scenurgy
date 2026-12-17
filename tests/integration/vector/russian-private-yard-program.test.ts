import { expect, it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

const suffix = ":private-yard-use:";
const key = (...address: Array<string | number>) => JSON.stringify(["streets", "Ural", "parcel", ...address]);
const fixtures = [
  { seed: 138, snow: 0, house: key(0, -1, "n", 0), compact: key(-2, -2, "s", 1),
    width: 1.5327383983926848, end: 12.4, rise: 0.23, role: "crop", stock: "greenhouse" },
  { seed: 909, snow: 0.72, house: key(-1, 0, "w", 1), compact: key(0, 0, "w", 1),
    width: 1.4759114262647925, end: 13.4, rise: 0.08, role: "work", stock: "wheelbarrow" },
] as const;

function ural(seed: number, snow: number): VectorMap {
  return { version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: 0.47, urbanDetail: 0.91, cost: 0.36, ...(snow ? { snow } : {}) },
    features: [{ id: "Ural", kind: "area", role: "settlement", points: [
      { x: -174, z: -166 }, { x: 310, z: -166 }, { x: 310, z: 306 }, { x: -174, z: 306 },
    ] }] };
}

/** These packets run the normal native stock and terrain paths, not planner
 * rectangles. Test the host's original path and its two distinct destinations. */
it("joins two useful banks to real fenced timber gates, but preserves shallow yards", async () => {
  for (const f of fixtures) {
    const world = openVectorGeneration(ural(f.seed, f.snow));
    const page = await world.page({ page: { x: 0, z: 0 }, lod: 1 });
    const small = f.seed === 138 ? await world.page({ page: { x: -1, z: 0 }, lod: 1 }) : page;
    expect(page.issues).toEqual([]);
    expect(small.issues).toEqual([]);
    const rows = new Map(page.instances.map(i => [i.id,i]));
    const gate = rows.get(f.house + ":gate-path");
    if (!gate?.params) throw new Error("Original receiving gate absent");
    expect(rows.get(f.house)?.providerId).toBe("russia.izba");
    expect(gate.params).toMatchObject({ width: f.width, end: f.end, rise: f.rise });
    expect(page.instances.some(i => i.id.startsWith(f.house + ":private-boundary:"))).toBe(true);
    expect(small.instances.some(i => i.id === f.compact + ":gate-path")).toBe(true);
    expect(small.instances.some(i => i.id.startsWith(f.compact + suffix))).toBe(false);

    const stock = page.instances.filter(i => i.id.startsWith(f.house + suffix));
    expect(new Set(stock.map(i => i.id.slice((f.house + suffix).length).split(":")[0]))).toEqual(new Set([f.role, "rest"]));
    expect(stock.some(i => i.classId === f.stock && i.meshes.some(m => m.indices.length > 0))).toBe(true);
    expect(stock.some(i => i.classId === "bench" && i.meshes.some(m => m.indices.length > 0))).toBe(true);
    expect(stock.some(i => /^(automobile|vehicle|animal|character)$/.test(i.classId))).toBe(false);

    const grid = new SurfaceGrid(pageBounds(owner(gate.at)));
    const cache = new WeakMap();
    const solids = page.instances.flatMap(i => Array.from(obstacles(i, cache)))
      .filter((b): b is NonNullable<typeof b> => b !== undefined && b.yMin < 6.9 && b.yMax > 5.19);
    for (const i of page.instances)
      if (["public-paving", "road", "junction", "terrain"].includes(i.classId))
        for (const m of i.meshes) Array.from(grid.add(i, m));

    let contacts = 0;
    for (const role of [f.role, "rest"]) {
      const find = (part: string): Instance | undefined => rows.get(f.house + suffix + role + ":" + part);
      const spur = find("spur"), stem = find("stem"), pad = find("landing");
      if (!spur || !stem || !pad) throw new Error("Orphan yard branch");
      const s = relative(gate.at, gate.yaw, spur.at), t = relative(gate.at, gate.yaw, stem.at);
      const p = relative(gate.at, gate.yaw, pad.at), sign = Math.sign(s.x);
      const edge = sign * f.width / 2, top = spur.at.y + Number(spur.params?.rise);
      const contact = (x: number, z: number) => {
        const w = offset(gate.at, gate.yaw, x, z), touch = grid.sample(w.x, w.z, top + 0.06);
        expect(touch?.kind).toBe("walk");
        expect(Math.abs(Number(touch?.y) - top)).toBeLessThan(0.019);
        expect(solids.some(o => {
          const q = relative(o, o.yaw, w);
          return Math.abs(q.x) < o.halfWidth + 0.012 && Math.abs(q.z) < o.halfLength + 0.012;
        })).toBe(false);
        contacts++;
      };
      for (const dz of [-0.48, 0, 0.48])
        for (let x = -0.17; x < Math.abs(t.x - edge) + 0.38; x += 0.10) contact(edge + sign * x, s.z + dz);
      for (const dx of [-0.48, 0, 0.48])
        for (let z = s.z - 0.1; z > p.z + Number(pad.params?.depth) / 2 - 0.52; z -= 0.10) contact(t.x + dx, z);
    }
    expect(contacts).toBeGreaterThan(450);
  }
}, 26000);

it("leaves ordinary garage and carport approaches intact", async () => {
  const map = urbanExamples.find(x => x.name === "Hillside homes")?.map;
  if (!map) throw new Error("Garage scenario absent");
  const page = await openVectorGeneration(map).page({ page: { x: 0, z: 0 }, lod: 1 });
  expect(page.issues).toEqual([]);
  const garages = page.instances.filter(i => i.classId === "house" && ["garage", "carport"].includes(String(i.params?.annex)));
  expect(garages.length).toBeGreaterThan(0);
  for (const h of garages) {
    const apron = page.instances.find(i => i.id === h.id + ":paving");
    expect(apron?.params?.layout).toBe("garden-home");
    expect(Math.abs(Number(apron?.params?.drive))).toBeGreaterThan(1.6);
    expect(apron?.meshes.some(m => m.part.startsWith("drive") && m.indices.length > 0)).toBe(true);
    expect(page.instances.some(i => i.id.startsWith(h.id + suffix))).toBe(false);
  }
}, 12000);
