import { describe, expect, it } from "vitest";
import {
  ruralProfile,
  ruralStockMeshes,
  ruralAccess,
  toft,
  RuralFault,
  type RuralProfile,
} from "@scenurgy/rural-stock-pack/croft";

/** @param p - Commission and exact axes.
 * @param lod - Resident detail.
 * @returns An independent range survey of the emitted native indices. The
 * test must detect an extra rail across a gate, even when its two endpoints
 * lie beyond the gateposts. A check on vertex positions alone would miss it. */
function survey(p: RuralProfile, lod: 0 | 1 | 2) {
  const parts = new Map<
    string,
    { left: number; right: number; back: number; front: number; foot: number; top: number }
  >();
  let triangles = 0;
  const meshes = ruralStockMeshes(p, lod);
  for (const mesh of meshes) {
    const { positions, indices, normals } = mesh;
    expect(positions.every(Number.isFinite)).toBe(true);
    expect(normals?.length).toBe(positions.length);
    expect(normals?.every(Number.isFinite)).toBe(true);
    triangles += indices.length / 3;
    let first = 0;
    for (const { firstIndex, indexCount, slot } of mesh.surfaces ?? []) {
      if (first !== firstIndex || indexCount < 3 || indexCount % 3 || parts.has(slot))
        throw Error("Unowned or overlapping surface");
      first += indexCount;
      let left = Infinity,
        right = -Infinity,
        foot = Infinity,
        top = -Infinity,
        back = Infinity,
        front = -Infinity;
      for (let i = firstIndex; i < first; i++) {
        const vertex = indices[i];
        if (vertex === undefined || vertex * 3 + 2 >= positions.length)
          throw Error("Missing farm vertex");
        const x = positions[3 * vertex] ?? NaN,
          y = positions[3 * vertex + 1] ?? NaN,
          z = positions[3 * vertex + 2] ?? NaN;
        left = Math.min(left, x);
        right = Math.max(right, x);
        back = Math.min(back, z);
        front = Math.max(front, z);
        foot = Math.min(foot, y);
        top = Math.max(top, y);
      }
      if (
        Math.max(Math.abs(left), Math.abs(right)) > p.width / 2 + 0.0001 ||
        Math.max(Math.abs(back), Math.abs(front)) > p.depth / 2 + 0.0001
      )
        throw Error("Outside reservation: " + slot);
      parts.set(slot, { left, right, foot, top, back, front });
    }
    expect(first).toBe(indices.length);
  }
  return { parts, triangles, batches: meshes.length };
}

describe("Occupied rural grants", () => {
  it("takes the cart gate to the field and both closed doors at every LOD", () => {
    let compact = 0,
      stable = 0,
      displaced = 0;
    for (let seed = 1; seed <= 13; seed++) {
      const p = ruralProfile({
        kind: "croft",
        seed,
        params:
          seed === 1
            ? { width: 12, depth: 15 }
            : seed === 2
              ? { width: 44, depth: 48 }
              : { width: 18, depth: 26 },
      });
      const layout = toft(p);
      if (!layout.byre) compact++;
      else if (layout.byre.z - layout.byre.depth / 2 < layout.head + 0.5) displaced++;
      else stable++;
      for (const lod of [0, 1, 2] as const) {
        const { parts, batches } = survey(p, lod);
        expect(batches).toBeLessThanOrEqual(11);
        const trunk = parts.get("gate.passage");
        if (!trunk) throw Error("Missing track");
        expect(trunk.front).toBeCloseTo(p.depth / 2, 5);
        expect(trunk.back).toBeCloseTo(layout.tail, 5);
        expect(trunk.right - trunk.left).toBeCloseTo(1.78, 5);
        expect(trunk.top).toBeCloseTo(0.08, 5);
        const opening = parts.get("gate.base.r");
        expect(opening?.left).toBeCloseTo(p.gateWidth / 2, 5);
        for (const [id, m] of parts) {
          if (m.top > 0.09 && m.left < trunk.right - 1e-5 && m.right > trunk.left + 1e-5)
            throw Error("Blocked gate: " + id);
        }
        for (const unit of [layout.house, layout.byre]) {
          if (!unit) continue;
          const hall = unit === layout.house;
          const request = ruralProfile({
            kind: hall ? "longhouse" : "byre",
            seed,
            params: { width: unit.width, depth: unit.depth, doorRight: unit.doorRight },
          });
          const threshold = ruralAccess(request);
          const actual = survey(request, lod).parts.get("entry.closed");
          if (!actual) throw Error("Missing door");
          expect((actual.left + actual.right) / 2).toBeCloseTo(threshold.entrance.x, 5);
          const path = parts.get(hall ? "walk.house" : "walk.byre");
          if (!path) throw Error("Missing side path");
          expect((path.back + path.front) / 2).toBeCloseTo(unit.z, 5);
          expect(path.front - path.back).toBeGreaterThan(threshold.width);
          expect(unit.x < 0 ? path.right : path.left).toBeCloseTo(
            unit.x < 0 ? trunk.left : trunk.right,
            5,
          );
          expect(unit.x < 0 ? path.left : path.right).toBeCloseTo(unit.x + threshold.entrance.x, 5);
          expect(Math.abs(unit.x) - unit.width / 2).toBeGreaterThan(trunk.right);
          expect(unit.z - unit.depth / 2).toBeGreaterThan(layout.head);
          expect(unit.z + unit.depth / 2).toBeLessThan(layout.gate - 0.7);
          for (const [id, m] of parts) {
            if (
              m.top > 0.09 &&
              m.left < path.right &&
              m.right > path.left &&
              m.front > path.back &&
              m.back < path.front
            )
              throw Error("Blocked door path: " + id);
          }
        }
      }
    }
    expect(Math.min(compact, stable, displaced)).toBeGreaterThan(0);
  });
  it("preserves the lane and ridges in winter, at zero detail and during fallow", () => {
    const base = { kind: "croft", seed: 619, cultivation: 1 } as const;
    const lush = ruralProfile(base);
    const near = survey(lush, 0),
      far = survey(lush, 2);
    const hasCrop = (s: typeof near) => [...s.parts.keys()].some((k) => k.endsWith(".seed"));
    expect(hasCrop(near) && hasCrop(far)).toBe(true);
    expect(far.triangles).toBeLessThan(near.triangles);
    expect(far.batches).toBeLessThanOrEqual(near.batches);
    for (const axes of [{ snow: 1 }, { cultivation: 0 }, { detail: 0 }]) {
      const p = ruralProfile({ ...base, ...axes }),
        s = survey(p, 0);
      expect(s.parts.get("gate.passage")).toEqual(near.parts.get("gate.passage"));
      expect(s.parts.get("croft.east.0.ridge")).toEqual(near.parts.get("croft.east.0.ridge"));
      if (axes.detail === 0) expect(toft(p).fixture).toBeUndefined();
      else expect(hasCrop(s)).toBe(false);
    }
  });
  it("reports pins that cannot be commissioned instead of silently shrinking them", () => {
    const request = { kind: "longhouse", seed: 9 } as const;
    expect(() => ruralProfile({ ...request, maxWidth: 4.1 })).toThrow(RuralFault);
    expect(() => ruralProfile({ ...request, params: { width: 6 }, maxWidth: 5 })).toThrow(
      RuralFault,
    );
    expect(() => ruralProfile({ ...request, params: { fluorescent: true } })).toThrow(RuralFault);
    expect(() => ruralProfile({ ...request, params: { doorRight: 0 } })).toThrow(RuralFault);
    expect(() => ruralProfile({ ...request, snow: -0.1 })).toThrow(RuralFault);
  });
});
