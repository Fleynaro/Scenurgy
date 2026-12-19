import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { buildGrievousFittings, grievousFittingInventory } from "./fittings";
type Lod = 0 | 1 | 2;
const need = <T>(v: T | undefined): T => {
  if (v === undefined) throw Error("Missing fitting geometry");
  return v;
};
type Bounds = [number, number, number, number, number, number];
const extent = (): Bounds => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
const get = (m: GalleryMesh, n: number): Vec3 => [
  need(m.positions[n * 3]),
  need(m.positions[n * 3 + 1]),
  need(m.positions[n * 3 + 2]),
];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const tiers = [0, 1, 2] as const;
const rendered = new Map<Lod, readonly GalleryMesh[]>();
const lod = (n: Lod) => {
  let mesh = rendered.get(n);
  if (!mesh) {
    mesh = buildGrievousFittings(n);
    rendered.set(n, mesh);
  }
  return mesh;
};
const nTris = (meshes: readonly GalleryMesh[]) =>
  meshes.reduce((n, m) => n + m.indices.length / 3, 0);
function bounds(meshes: readonly GalleryMesh[]) {
  const map = new Map<number, Bounds>();
  for (const m of meshes)
    for (const r of need(m.surfaces)) {
      const id = Number(need(r.part.match(/\.n(\d+)\./u)?.[1]));
      const v = map.get(id) ?? extent();
      map.set(id, v);
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const p = get(m, need(m.indices[i]));
        for (const j of [0, 1, 2] as const) {
          v[j] = Math.min(v[j], p[j]);
          v[j + 3] = Math.max(need(v[j + 3]), p[j]);
        }
      }
    }
  return map;
}
function sampledSurface(meshes: readonly GalleryMesh[], source: number, suffix: string) {
  let x = 0,
    y = 0,
    z = 0,
    area = 0;
  for (const m of meshes)
    for (const r of need(m.surfaces)) {
      if (!r.part.endsWith(".n" + String(source) + "." + suffix)) continue;
      for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j += 3) {
        const p = get(m, need(m.indices[j]));
        const v = cross(
          sub(get(m, need(m.indices[j + 1])), p),
          sub(get(m, need(m.indices[j + 2])), p),
        );
        x += v[0];
        y += v[1];
        z += v[2];
        area += Math.hypot(...v) / 2;
      }
    }
  const len = Math.hypot(x, y, z);
  return { area, normal: [x / len, y / len, z / len] as Vec3 };
}
// Independent world-space measurements of the original's swept supports, opposite
// slopes, tier transitions and fore instrument mounts. Units are room metres,
// rounded to 0.1 mm, NOT extents recomputed from the new recipes.
const reference: readonly (readonly [number, Bounds])[] = [
  [64, [-5.5817, -0.5, -2.7344, -5.2187, 0.2946, -1.8906]],
  [66, [1.8118, 0, -2.1882, 2.5188, 0.7946, -1.4968]],
  [79, [-3.1719, 1.6875, -3.5, -2.4531, 3, -2.25]],
  [80, [-3.1719, 1.6875, -4.875, -2.4531, 3, -3.625]],
  [81, [2.4531, 1.6875, -3.5, 3.1719, 3, -2.25]],
  [83, [-1.87, 0.1634, 5.6154, -1.0661, 2.3281, 7.0156]],
  [84, [-0.4404, -0.0866, 5.9259, 0.4404, 2.3281, 7.0156]],
  [86, [-0.7542, -0.7344, 6.2201, -0.4164, -0.3783, 6.4489]],
  [87, [-1.1562, -0.9063, 5.7854, -0.8438, -0.3929, 6.0313]],
  [90, [-0.5312, 0.5312, -3.9453, -0.3235, 0.8616, -3.6172]],
  [93, [-1.25, -1, 4.3437, -0.75, 0.0625, 5.2187]],
  [94, [-0.25, -1.5, 4.7187, 0.25, -0.4375, 5.5937]],
  [96, [2.4612, -0.5, -0.4138, 3.2926, 0.5625, 0.4176]],
  [98, [-3.2926, -0.5, -0.4138, -2.4612, 0.5625, 0.4176]],
  [100, [-0.9375, 0, -6.0625, 0.9375, 1.5625, -2.6875]],
];
describe("Grievous reference furniture", () => {
  it("installs all 35 source objects exactly once, in the intended independent categories", () => {
    const counts = new Map<string, number>();
    for (const item of grievousFittingInventory)
      counts.set(item.family, (counts.get(item.family) ?? 0) + 1);
    expect(Object.fromEntries(counts)).toEqual({
      console: 14,
      radar: 4,
      "front-array": 3,
      "small-display": 6,
      seat: 7,
      throne: 1,
    });
    expect(new Set(grievousFittingInventory.map((p) => p.part)).size).toBe(35);
    expect(new Set(grievousFittingInventory.map((p) => p.pattern)).size).toBe(11);
  });
  it.each(tiers)(
    "LOD %i preserves the measured structural and mounted datum extents, and gives every original object hits",
    (tier) => {
      const seen = bounds(lod(tier));
      expect(seen.size).toBe(35);
      for (const [id, limits] of reference) {
        const got = need(seen.get(id));
        expect(
          Math.max(...limits.map((v, j) => Math.abs(v - need(got[j])))),
          String(id),
        ).toBeLessThan(0.0016);
      }
    },
  );
  it("faces the four suspended radars inward and downward while opposing fore screens look aft at the three operators", () => {
    for (const [id, part, n] of [
      [64, "centre-screen", [0.866, 0.5, 0]],
      [66, "centre-screen", [-0.6124, 0.5, -0.6124]],
      [69, "centre-screen", [0.6124, 0.5, -0.6124]],
      [79, "scope-face", [0.8944, -0.4472, 0]],
      [81, "scope-face", [-0.8944, -0.4472, 0]],
      [83, "centre-screen", [0.3971, -0.342, -0.8516]],
      [84, "centre-screen", [0, -0.342, -0.9397]],
      [85, "centre-screen", [-0.3971, -0.342, -0.8516]],
      [90, "upper-screen", [0.866, 0.5, 0]],
    ] as const) {
      const f = sampledSurface(lod(0), id, part);
      expect(f.area).toBeGreaterThan(0.015);
      expect(dot(f.normal, n)).toBeGreaterThan(0.9998);
    }
  });
  it.each(tiers)(
    "LOD %i has finite unit normals, matching windings, complete per-face owners, and fits 16-bit indices",
    (tier) => {
      let minCos = 1,
        maxDeviation = 0,
        minArea = Infinity;
      for (const mesh of lod(tier)) {
        let offset = 0;
        for (const r of need(mesh.surfaces)) {
          expect(r.firstIndex).toBe(offset);
          expect(r.indexCount % 3).toBe(0);
          expect(r.partType).toBeTruthy();
          expect(r.substance).toBeTruthy();
          expect(r.slot).toMatch(/^grievous\.fitting\./u);
          offset += r.indexCount;
        }
        expect(offset).toBe(mesh.indices.length);
        expect(mesh.indices).toBeInstanceOf(Uint16Array);
        for (let j = 0; j < mesh.indices.length; j += 3) {
          const i = need(mesh.indices[j]),
            a = get(mesh, i),
            b = get(mesh, need(mesh.indices[j + 1])),
            c = get(mesh, need(mesh.indices[j + 2])),
            v = cross(sub(b, a), sub(c, a));
          const l = Math.hypot(...v);
          minArea = Math.min(minArea, l);
          const ns = need(mesh.normals);
          const normal: Vec3 = [need(ns[3 * i]), need(ns[3 * i + 1]), need(ns[3 * i + 2])];
          maxDeviation = Math.max(maxDeviation, Math.abs(1 - Math.hypot(...normal)));
          minCos = Math.min(minCos, dot(normal, v) / l);
        }
      }
      expect(maxDeviation).toBeLessThan(1e-5);
      expect(minArea).toBeGreaterThan(0);
      expect(minCos).toBeGreaterThan(0.97);
    },
  );
  it("reduces complexity and screens at real distance, preserving painted stock instead of fully emissive cabinets", () => {
    const counts = tiers.map((t) => nTris(lod(t)));
    expect(need(counts[0])).toBeGreaterThan(need(counts[1]) * 1.15);
    expect(need(counts[1])).toBeGreaterThan(need(counts[2]) * 1.05);
    expect(need(counts[0])).toBeLessThan(12500);
    expect(lod(2).length).toBeLessThan(lod(0).length);
    const well = sampledSurface(lod(0), 64, "indicator-wells").area,
      light = sampledSurface(lod(0), 64, "indicator-wells.diffuser").area;
    expect(light).toBeGreaterThan(0);
    expect(light / well).toBeLessThan(0.2);
  });
  it("finish changes do not replace fitted objects, alter geometry, or feed light into the metal", () => {
    const a = lod(2),
      b = buildGrievousFittings(2, { alloy: 0x123456, emission: 0, displayTrace: 0x771144 });
    expect(nTris(a)).toBe(nTris(b));
    expect(b.every((m) => (m.emission ?? 0) === 0)).toBe(true);
    const coloured = need(b.find((m) => m.material.endsWith(".alloy")));
    expect(coloured.color).toEqual([0x12 / 255, 0x34 / 255, 0x56 / 255]);
    for (const [i, m] of b.entries()) {
      const other = need(a[i]);
      expect(
        Buffer.compare(Buffer.from(m.positions.buffer), Buffer.from(other.positions.buffer)),
      ).toBe(0);
      expect(Buffer.compare(Buffer.from(m.indices.buffer), Buffer.from(other.indices.buffer))).toBe(
        0,
      );
    }
  });
});
