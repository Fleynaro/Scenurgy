import { describe, it, expect } from "vitest";
import {
  HillFault,
  hillProfile,
  masonryAccess,
  masonryBuilding,
  type HillKind,
  type HillProfile,
  type MasonryBearing,
} from "@scenurgy/buildings-pack/masonry-town";
import type { GalleryMesh, GalleryValues } from "@scenurgy/asset-sdk";

const levels = [0, 1, 2] as const;
const make = (kind: HillKind, params: GalleryValues = {}, detail = 1) =>
  hillProfile({
    kind,
    params,
    sample: () => 0.42,
    warmth: 0.7,
    royalty: 0.42,
    cost: 0.7,
    detail,
    snow: 0.05,
  });

/** Nearest actual surface facing a street or falling on stairs. Project
 * into XY for a through-ray, XZ for foot support, and interpolate the hit. */
function hit(meshes: readonly GalleryMesh[], u: number, v: number, axis: 1 | 2, physical = true) {
  let result: { distance: number; part: string } | undefined;
  for (const m of meshes)
    for (const r of m.surfaces ?? []) {
      const a2 = axis === 1 ? 2 : 1;
      if (!physical && m.stock === "glass") continue;
      if (
        axis === 1 &&
        !r.part.includes("tread") &&
        !r.part.includes("stair") &&
        r.part !== "gallery.bridge" &&
        r.part !== "gallery.deck"
      )
        continue;
      const val = (k: number, i: number) => Number(m.positions[3 * Number(m.indices[i]) + k]);
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const a = val(0, i),
          b = val(a2, i),
          x = u - a,
          y = v - b;
        const ea = val(0, i + 1) - a,
          eb = val(a2, i + 1) - b,
          fa = val(0, i + 2) - a,
          fb = val(a2, i + 2) - b;
        const det = ea * fb - fa * eb;
        if (Math.abs(det) < 1e-8) continue;
        const s = (x * fb - y * fa) / det,
          t = (ea * y - eb * x) / det;
        if (s < 0 || t < 0 || s + t > 1) continue;
        const distance = val(axis, i) * (1 - s - t) + val(axis, i + 1) * s + val(axis, i + 2) * t;
        if (!result || result.distance < distance) result = { distance, part: r.part };
      }
    }
  return result;
}

function checkSize(p: HillProfile, meshes: readonly GalleryMesh[]) {
  let tris = 0,
    bytes = 0;
  for (const m of meshes) {
    let end = 0;
    for (const r of m.surfaces ?? []) {
      if (!r.part || !r.substance || r.firstIndex !== end || r.indexCount % 3 || !r.indexCount)
        throw Error("Unowned stock");
      end += r.indexCount;
    }
    expect(end).toBe(m.indices.length);
    expect(m.emission ?? 0).toBe(0);
    for (const i of m.indices) {
      if (i * 3 + 2 >= m.positions.length) throw Error("Invalid triangle");
    }
    for (let i = 0; i < m.positions.length; i += 3) {
      const x = Number(m.positions[i]),
        y = Number(m.positions[i + 1]),
        z = Number(m.positions[i + 2]);
      if (
        !Number.isFinite(x + y + z) ||
        Math.abs(x) > p.width / 2 + 0.0001 ||
        Math.abs(z) > p.depth / 2 + 0.0001
      )
        throw Error("Out-of-lease vertex in " + p.kind + " " + [x, y, z].join(", "));
    }
    tris += m.indices.length / 3;
    bytes += m.positions.byteLength + (m.normals?.byteLength ?? 0) + m.indices.byteLength;
  }
  expect(bytes).toBeLessThan(640000);
  return tris;
}

describe("Native medieval masonry stock", () => {
  it("preserves the same real stair grades, joins and clear space at every tier", () => {
    for (const rise of [0, 0.86, 2.4]) {
      const p = make("masonry-court", {
        width: 7.2,
        depth: 6.2,
        foundationDrop: 2.4,
        rise,
        shade: true,
        bench: true,
      });
      const a = masonryAccess(p);
      if (!a?.treads) throw Error("No approach");
      const covers = (x: number, z: number, b: MasonryBearing) =>
        Math.abs(x - b.x) < b.width / 2 && Math.abs(z - b.z) < b.depth / 2;
      expect(a.low?.z).toBe(p.depth / 2);
      expect(a.high?.z).toBe(-p.depth / 2);
      expect(a.high?.y).toBe(rise);
      for (const n of levels) {
        const { meshes } = masonryBuilding(p, n);
        let previous: MasonryBearing | undefined;
        for (const step of a.treads) {
          expect(step.width).toBeGreaterThanOrEqual(1.68);
          if (previous) {
            expect(step.top - previous.top).toBeLessThanOrEqual(0.165);
            expect(previous.z - previous.depth / 2).toBeCloseTo(step.z + step.depth / 2, 6);
            expect(step.depth).toBeGreaterThan(0.28);
          }
          for (const x of [-0.36, 0.08, 0.39]) {
            expect(hit(meshes, x, step.z, 1)?.distance).toBeCloseTo(step.top, 5);
            for (const b of a.blocks) expect(covers(x, step.z, b) && b.top > step.top).toBe(false);
          }
          previous = step;
        }
        checkSize(p, meshes);
      }
    }
  });
  it("passes a body through the arcade and attaches either stair to the actual upstairs deck", () => {
    for (const stairLeft of [false, true]) {
      const p = make("masonry-loggia", {
        width: 8.6,
        depth: 8,
        stairWidth: 1.64,
        stairLeft,
        galleryRise: 3.14,
        arcadeRise: 0.85,
      });
      const a = masonryAccess(p);
      if (!a?.entrance || !a.exit || !a.deck || !a.high || !a.treads)
        throw Error("No loggia contact");
      for (const n of levels) {
        const { meshes } = masonryBuilding(p, n);
        for (const dx of [-0.37, 0, 0.37])
          for (const y of [0.27, 1.1, 1.78, 1.99])
            expect(hit(meshes, a.entrance.x + dx, y, 2)).toBeUndefined();
        for (const s of a.treads) expect(hit(meshes, s.x, s.z, 1)?.distance).toBeCloseTo(s.top, 5);
        const b = a.treads.at(-1);
        if (!b) throw Error("No bridge");
        const side = p.side > 0 ? a.deck.x + a.deck.width / 2 : a.deck.x - a.deck.width / 2;
        expect(b.x - (p.side * b.width) / 2).toBeCloseTo(side, 5);
        expect(hit(meshes, side - p.side * 0.44, a.high.z, 1)?.distance).toBeCloseTo(p.floor, 5);
        checkSize(p, meshes);
      }
    }
  });
  it("keeps a solid house, a true recessed door and usable step as foundation and street mirror change", () => {
    for (const doorLeft of [false, true]) {
      const p = make("masonry-house", {
        width: 5.4,
        depth: 7,
        doorLeft,
        porch: true,
        foundationDrop: 2.4,
        floors: 3,
        pitch: 0.63,
        hip: 0.68,
      });
      const a = masonryAccess(p);
      if (!a?.entrance || !a.grade) throw Error("Lost entrance");
      for (const n of levels) {
        const { meshes } = masonryBuilding(p, n);
        const at = hit(meshes, a.entrance.x + 0.063, 1.18, 2);
        expect(at?.part).toBe("entry.leaf");
        expect(p.bodyFront - Number(at?.distance)).toBeCloseTo(0.299, 5);
        expect(hit(meshes, a.entrance.x + 0.063, 0.043, 2)?.part).toBe("entry.step");
        expect(a.grade.z - a.entrance.z).toBeCloseTo(1.02, 5);
        checkSize(p, meshes);
      }
    }
  });
  it("has progressive bounded native geometry, matter and editable variation instead of screen labels", () => {
    for (const p of [
      make("masonry-house", {
        width: 11,
        depth: 15,
        floors: 3,
        bays: 6,
        pitch: 0.56,
        hip: 0.72,
        twinLights: true,
        shutters: true,
        plaster: false,
      }),
      make("masonry-loggia", { width: 15, depth: 15, bays: 4, hip: 0.25, arcadeRise: 0.43 }),
      make("masonry-court", { width: 15, depth: 14, rise: 1.1, shade: true, bench: true }),
    ]) {
      const complexity = levels.map((n) => checkSize(p, masonryBuilding(p, n).meshes));
      expect(complexity[0]).toBeGreaterThan(Number(complexity[1]));
      expect(complexity[1]).toBeGreaterThan(Number(complexity[2]));
      const preview = masonryBuilding(p, 0, true);
      expect(preview.fracture?.components.length).toBeGreaterThan(10);
    }
  });
  it("refuses invalid leases and electric options and allows a bare level court", () => {
    expect(() => make("masonry-court", { rise: 2.6 })).toThrow(HillFault);
    expect(() => make("masonry-court", { width: 6 })).toThrow(HillFault);
    expect(() => make("masonry-court", { neon: true })).toThrow(HillFault);
    expect(() => make("masonry-loggia", { bays: 1 })).toThrow(HillFault);
    expect(make("masonry-court", { rise: 0, roofColour: 0, wear: 0 }, 0)).toMatchObject({
      rise: 0,
      roofColour: 0,
      wear: 0,
      shade: false,
      bench: false,
    });
  });
});

it("keeps period glazing physical across edited hill plots and rejects room pins for an open court", () => {
  for (const width of [5.4, 8.35, 11])
    for (const floors of [1, 2, 3])
      for (const depth of [7, 15]) {
        const p = make("masonry-house", {
          width,
          floors,
          depth,
          doorLeft: floors === 2,
          interior: true,
        });
        const contact = masonryAccess(p);
        expect(contact?.blocks).toHaveLength(0);
        for (const lod of levels) {
          const m = masonryBuilding(p, lod);
          const stock = m.meshes.flatMap((b) => b.surfaces ?? []);
          expect(stock.some((a) => a.part === "entry.leaf" || a.part === "house.shell")).toBe(
            false,
          );
          expect(
            stock.some(
              (a) => a.partType === "buildings:WindowPane" && a.substance === "buildings:glass",
            ),
          ).toBe(true);
          expect(stock.some((a) => a.partType === "buildings:StairTread")).toBe(floors > 1);
        }
      }
  expect(() => make("masonry-court", { interior: true })).toThrow(HillFault);
  expect(() => make("masonry-house", { interior: 1 })).toThrow(HillFault);
});
