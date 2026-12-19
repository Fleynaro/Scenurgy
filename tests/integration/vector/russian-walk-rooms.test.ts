import { expect, it } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
// eslint-disable-next-line no-restricted-imports -- sample actual transformed vertices, not scene counts.
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { strict as check } from "node:assert";
const p = (x: number, z: number) => ({ x, z });
const points = [p(-462, -440), p(470, -440), p(470, 455), p(-462, 455)];
const specs = [
  {
    seed: 39,
    page: p(-3, -3),
    id: '["streets","Signed-city","parcel",-5,-3,"e",0]',
    room: "social",
    kinds: ["bench", "bench", "planter"],
  },
  {
    seed: 138,
    page: p(-2, -1),
    id: '["streets","Signed-city","parcel",-3,-1,"n",0]',
    room: "sand",
    kinds: ["bench", "play-slide", "sandpit"],
  },
];
it.each(specs)(
  "installs a walked-in $room destination without losing the two paths or occupying a door: $seed",
  async (spec) => {
    const { seed, page, id, room, kinds } = spec;
    const map: VectorMap = {
      version: 1,
      mode: "exterior",
      seed,
      context: { era: "modern", region: "russia", density: 0.79, urbanRelief: 0, cost: 0.48 },
      features: [{ kind: "area", role: "city", id: "Signed-city", points }],
    };
    const data = await openVectorGeneration(map).page({ page, lod: 1 });
    expect(data.issues).toEqual([]);
    const get = (id: string) => {
      const a = data.instances.find((i) => i.id === id);
      check(a, id);
      return a;
    };
    const pad = get(id + ":paving");
    expect(pad.params?.walkRoom).toBe(room);
    const surface = pad.meshes.find((m) => m.part === "walk-room-floor");
    check(surface);
    const lawn = pad.meshes.find((m) => m.part === "lawn4"),
      cross = pad.meshes.find((m) => m.part === "path1");
    check(lawn && cross);
    const bounds = (m: typeof surface) => {
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (let i = 0; i < m.positions.length; i += 3) {
        const x = m.positions[i]!,
          z = m.positions[i + 2]!;
        x0 = Math.min(x, x0);
        x1 = Math.max(x, x1);
        z0 = Math.min(z, z0);
        z1 = Math.max(z, z1);
      }
      return { x0, x1, z0, z1 };
    };
    const r = bounds(surface),
      rest = bounds(lawn),
      walk = bounds(cross);
    expect(Math.abs(r.z1 - rest.z0)).toBeLessThan(0.015);
    expect(Math.abs(walk.z1 - r.z0)).toBeLessThan(0.015);
    expect(rest.z1 - rest.z0).toBeGreaterThan(10);
    const stock = data.instances.filter((i) => i.id.startsWith(id + ":walk-room:"));
    expect(stock.map((s) => s.classId).sort()).toEqual([...kinds].sort());
    // Both pieces of real estate stay disjoint: no furniture outside the new
    // floor and no part of its supplied geometry inside the 1.5 m clear aisle.
    const boxes: { x0: number; x1: number; z0: number; z1: number }[] = [];
    for (const s of stock) {
      let lo = Infinity,
        hi = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (const m of s.meshes)
        for (let i = 0; i < m.positions.length; i += 3) {
          const xy = relative(
            pad.at,
            pad.yaw,
            offset(s.at, s.yaw, m.positions[i]!, m.positions[i + 2]!),
          );
          expect(
            xy.x >= r.x0 - 0.015 &&
              xy.x <= r.x1 + 0.015 &&
              xy.z >= r.z0 - 0.015 &&
              xy.z <= r.z1 + 0.015,
          ).toBe(true);
          lo = Math.min(lo, xy.x);
          hi = Math.max(hi, xy.x);
          z0 = Math.min(z0, xy.z);
          z1 = Math.max(z1, xy.z);
        }
      expect(lo >= 0.75 || hi <= -0.75).toBe(true);
      if (s.classId === "play-slide") {
        expect(z0 - r.z0).toBeGreaterThan(1.0);
        expect(r.z1 - z1).toBeGreaterThan(1.0);
      }
      expect(
        boxes.every(
          (b) => hi + 0.1 < b.x0 || lo - 0.1 > b.x1 || z1 + 0.1 < b.z0 || z0 - 0.1 > b.z1,
        ),
      ).toBe(true);
      boxes.push({ x0: lo, x1: hi, z0, z1 });
    }
    const limits = {
      min: p(page.x * 128, page.z * 128),
      max: p((page.x + 1) * 128, (page.z + 1) * 128),
    };
    const grid = new SurfaceGrid(limits);
    for (const m of pad.meshes) Array.from(grid.add(pad, m));
    const y = pad.at.y + Number(pad.params?.rise);
    for (const x of [-0.65, 0, 0.65])
      for (let z = r.z0 - 0.5; z < r.z1 - 0.1; z += 0.1) {
        const q = offset(pad.at, pad.yaw, x, z);
        const sample = grid.sample(q.x, q.z, y);
        check(sample && Math.abs(sample.y - y) < 0.018, `missing support at ${x},${z}`);
      }
  },
  60000,
);
