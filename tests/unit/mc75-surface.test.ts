import { describe, expect, it } from "vitest";
import { mc75Gallery } from "../../asset-packs/star-wars/spacecraft/ships/mc75";
import { cruises } from "../../asset-packs/star-wars/spacecraft/ships/mc75/profiles";
import {
  monCalBay,
  monCalHull,
  type CruiseProfile,
  type Detail,
  type Surface,
} from "../../asset-packs/star-wars/spacecraft/ships/mc75/surface";
import type { Vec3 } from "@scenurgy/contracts";

const depthLevels: readonly Detail[] = [0, 1, 2];

/** Intersect a real partition: cast the outboard/inboard X axis and test the
 * projected [y,z] barycentrics, not whether metadata says "unobstructed". */
function hits(mesh: Surface, y: number, z: number): number[] {
  const det = (a: Vec3, b: Vec3) => a[1] * b[2] - a[2] * b[1];
  return mesh.triangles.flatMap(([ia, ib, ic]) => {
    const a = mesh.vertices[ia]!,
      b = mesh.vertices[ib]!,
      c = mesh.vertices[ic]!;
    const u: Vec3 = [0, b[1] - a[1], b[2] - a[2]];
    const v: Vec3 = [0, c[1] - a[1], c[2] - a[2]];
    const p: Vec3 = [0, y - a[1], z - a[2]];
    const area = det(u, v);
    if (Math.abs(area) < 1e-9) return [];
    const beta = det(p, v) / area,
      gamma = det(u, p) / area;
    if (beta < -1e-7 || gamma < -1e-7 || beta + gamma > 1 + 1e-7) return [];
    return [a[0] + (b[0] - a[0]) * beta + (c[0] - a[0]) * gamma];
  });
}

/** Sample in the actual ruled field chart. The wrapped face sweeps its
 * sill forward with respect to the lintel, so a raw station is not the
 * physical Z coordinate of a point on the opening. */
function crossing(field: Surface, u: number, v: number) {
  const [a, b, c, d] = field.vertices;
  if (!a || !b || !c || !d) throw Error("MC75 missing field survey");
  const coordinate = (i: 1 | 2) =>
    (1 - u) * ((1 - v) * a[i] + v * b[i]) + u * ((1 - v) * d[i] + v * c[i]);
  return { y: coordinate(1), z: coordinate(2) };
}

for (const [key, profile] of Object.entries(cruises)) {
  describe(key, () => {
    it("opens the marked port side all the way to its own bulkhead at each LOD", () => {
      const { field, chamber } = monCalBay(profile);
      for (const lod of depthLevels) {
        const shell = monCalHull(profile, lod);
        for (const u of [0.1, 0.3, 0.6, 0.9])
          for (const v of [0.1, 0.5, 0.9]) {
            const { y, z } = crossing(field, u, v);
            const inside = Math.min(...hits(chamber, y, z));
            const outside = Math.min(...hits(field, y, z));
            expect(inside).toBeLessThan(0);
            expect(outside).toBeLessThan(inside - 0.25);
            const opposite = hits(shell, y, z);
            expect(opposite.length).toBeGreaterThan(0);
            expect(Math.min(...opposite)).toBeGreaterThan(1);
            expect(Math.min(...hits(shell, y, profile.opening.aft - 1))).toBeLessThan(-1);
          }
      }
    });

    it("preserves the mirrored chart option and triangle budget", () => {
      const other: CruiseProfile = {
        ...profile,
        opening: { ...profile.opening, side: "starboard" },
      };
      const bay = monCalBay(other);
      expect(bay.mouth.outward).toEqual([1, 0, 0]);
      const { y, z } = crossing(bay.field, 0.51, 0.5);
      const opposite = hits(monCalHull(other, 0), y, z);
      expect(opposite.length).toBeGreaterThan(0);
      expect(Math.max(...opposite)).toBeLessThan(-1);
      const [near, mid, far] = depthLevels.map(
        (level) => monCalHull(other, level).triangles.length,
      );
      expect(near!).toBeGreaterThan(mid!);
      expect(mid!).toBeGreaterThan(far!);
      expect(far!).toBeLessThan(600);
    });
  });
}

it("places a single below-chine opening within the collar just behind its fan", () => {
  const profile = cruises.mc75;
  const { field, mouth } = monCalBay(profile);
  const { y, z } = crossing(field, 0.5, 0.5);
  expect(z).toBeGreaterThan(-3);
  expect(z).toBeLessThan(-1);
  expect(y).toBeLessThan(-4);
  expect(mouth.width).toBeLessThan(6);
  expect(mouth.outward).toEqual([-1, 0, 0]);
  const line = hits(monCalHull(profile, 0), y, z);
  expect(line.some((x) => x > 0)).toBe(true);
  expect(line.every((x) => x > 0)).toBe(true);
  // The former outboard location must be closed on *both* sides.
  for (const lod of depthLevels) {
    const old = hits(monCalHull(profile, lod), -3.12, -26.4);
    expect(Math.min(...old)).toBeLessThan(-1);
    expect(Math.max(...old)).toBeGreaterThan(1);
  }
});

it("keeps the actual assembled port room clear of trim and decorative stock", async () => {
  const profile = cruises.mc75;
  const { field, chamber } = monCalBay(profile);
  for (const lod of ["near", "mid", "far"]) {
    const model = await mc75Gallery.build({ ...mc75Gallery.presets[0]!.values, lod, field: false });
    const stock: Surface = { vertices: [], triangles: [] };
    // Convert genuine editor geometry back to drawing units. Test narrow
    // samples inside each half, not merely a central point of the empty loft.
    for (const draw of model.meshes) {
      const base = stock.vertices.length;
      for (let i = 0; i < draw.positions.length; i += 3)
        stock.vertices.push([
          draw.positions[i]! / 12,
          draw.positions[i + 1]! / 12,
          draw.positions[i + 2]! / 12,
        ]);
      for (let i = 0; i < draw.indices.length; i += 3)
        stock.triangles.push([
          base + draw.indices[i]!,
          base + draw.indices[i + 1]!,
          base + draw.indices[i + 2]!,
        ]);
    }
    for (const u of [0.15, 0.42, 0.64, 0.88])
      for (const v of [0.25, 0.5, 0.75]) {
        const { y, z } = crossing(field, u, v);
        const back = Math.min(...hits(chamber, y, z));
        expect(back).toBeLessThan(0);
        expect(Math.min(...hits(field, y, z))).toBeLessThan(back - 1);
        expect(Math.min(...hits(stock, y, z))).toBeCloseTo(back, 3);
      }
  }
});
