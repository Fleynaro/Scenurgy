import { describe, it, expect } from "vitest";
import { createGalleryDamageSession, type GalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  galleryContactRadius,
  type GalleryMesh,
  type FractureComponent,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";

function required<T>(v: T | undefined): T {
  if (v === undefined) throw Error("Expected measured value");
  return v;
}
function profile(part: string, dent = 0.8): FractureComponent {
  return { part, dent, thickness: 0.08, toughness: 0.35, roughness: 0.6 };
}
/** A replaceable panel builder. The same plane can be one giant quad, a
 * metal/glass boundary with mismatched edges, or a fine two-layer shell. */
function panel(part: string, n = 1, left = -5, right = 5, z = 0): GalleryMesh {
  const positions: number[] = [],
    uv: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = left + ((right - left) * i) / n,
        y = -5 + (10 * j) / n;
      positions.push(x, y, z);
      uv.push(0.5 + x / 10, 0.5 + y / 10);
      normals.push(0, 0, 1);
      if (i < n && j < n) {
        const k = j * (n + 1) + i;
        indices.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1);
      }
    }
  return {
    part,
    material: "finish:" + part,
    color: [0.7, 0.55, 0.3],
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
    normals: new Float32Array(normals),
    surfaceMap: {
      width: 1,
      height: 1,
      uv: new Float32Array(uv),
      rgba: new Uint8Array([123, 50, 35, 255]),
    },
    surfaces: [
      { part, firstIndex: 0, indexCount: indices.length, slot: parseLocalId("outer", "/test") },
    ],
  };
}
function session(meshes: GalleryMesh[], components = meshes.map((m) => profile(m.part))) {
  return createGalleryDamageSession({ meshes, fracture: { components, scale: 10 } });
}
function probe(s: GalleryDamageSession, x = 0, y = 0) {
  return required(s.pick([x, y, 5], [0, 0, -1]));
}
/** Projected area on the original chart. This catches missing or doubly
 * counted angular sectors that a centre ray alone would never notice. */
function projected(m: GalleryMesh) {
  const value = (i: number, k: number) => required(m.positions[required(m.indices[i]) * 3 + k]);
  let area = 0;
  for (let i = 0; i < m.indices.length; i += 3) {
    const x = value(i, 0),
      y = value(i, 1);
    area +=
      ((value(i + 1, 0) - x) * (value(i + 2, 1) - y) -
        (value(i + 2, 0) - x) * (value(i + 1, 1) - y)) /
      2;
  }
  return area;
}
describe("Persistent local deformation", () => {
  it("displaces the middle of an unsplit face and transports UVs, normals, ownership and area", () => {
    const front = panel("sheet"),
      remote = panel("floor", 1, -5, 5, -3);
    const s = session([front, remote]),
      hit = probe(s, 1.3, -1.4);
    const delta = s.deform(hit, 1);
    expect(delta.changed.map((m) => m.index)).toEqual([0]);
    expect(delta.debris).toEqual([]);
    expect(delta.removed).toBe(0);
    const next = required(s.meshes[0]),
      uv = required(next.surfaceMap).uv,
      normals = required(next.normals);
    expect(probe(s, 1.3, -1.4).point[2]).toBeLessThan(-0.1);
    expect(probe(s, 1.3 + 0.82 * delta.radius, -1.4).point[2]).toBeGreaterThan(0);
    expect(next.surfaces).toEqual([{ ...front.surfaces?.[0], indexCount: next.indices.length }]);
    expect(projected(next)).toBeCloseTo(100, 4);
    expect(next.surfaceMap?.rgba).toBe(front.surfaceMap?.rgba);
    expect(s.meshes[1]).toBe(remote);
    expect(normals.some((v, i) => i % 3 === 0 && Math.abs(v) > 0.1)).toBe(true);
    for (let i = 0; i < next.positions.length; i += 3) {
      expect(Math.hypot(...normals.subarray(i, i + 3))).toBeCloseTo(1, 5);
      for (let j = 0; j < 2; j++)
        expect(uv[(2 * i) / 3 + j]).toBeCloseTo(0.5 + required(next.positions[i + j]) / 10, 5);
    }
    expect(front).toEqual(panel("sheet"));
  });
  it("separates intensity, contacted compliance, and true area from one another", () => {
    const press = (force: number, area: number, dent: number) => {
      const s = session([panel("test")], [profile("test", dent)]);
      const { radius } = s.deform(probe(s), force, area);
      return { radius, depth: -probe(s).point[2], side: probe(s, 0.5).point[2] };
    };
    const slim = press(1, 0.25, 0.9),
      broad = press(1, 4, 0.9),
      soft = press(0.5, 4, 0.9),
      stiff = press(1, 4, 0.45);
    expect(slim.radius).toBeCloseTo(galleryContactRadius(10, 0.25));
    expect((broad.radius / slim.radius) ** 2).toBeCloseTo(16);
    expect(slim.depth).toBeCloseTo(broad.depth, 5);
    expect(slim.side).toBe(0);
    expect(broad.side).toBeLessThan(0);
    expect(soft.depth).toBeCloseTo(broad.depth / 2, 5);
    expect(stiff.depth).toBeCloseTo(soft.depth, 5);
  });
  it("keeps a T seam across mismatched material boundaries and independent tessellation", () => {
    const s = session(
      [panel("a", 1, -5, 0), panel("b", 37, 0, 5)],
      [profile("a", 1), profile("b", 0.08)],
    );
    s.deform(probe(s, -0.15, 0.08), 1);
    // Independent probes on either side of the weld. The narrow tolerance
    // catches props using their own compliance independently per vertex.
    for (let i = 0; i <= 100; i++) {
      const y = -0.8 + i * 0.016,
        left = probe(s, -0.00001, y),
        right = probe(s, 0.00001, y);
      expect(left.part).toBe("a");
      expect(right.part).toBe("b");
      expect(Math.abs(left.point[2] - right.point[2])).toBeLessThan(0.00003);
    }
    expect(projected(required(s.meshes[0])) + projected(required(s.meshes[1]))).toBeCloseTo(100, 4);
  });
  it("keeps both skins ordered at maximum depth and minimum area on a high-LOD patch", () => {
    const near = panel("top", 120),
      far = panel("inner", 90, -5, 5, -0.015);
    const s = session([near, far], [profile("top", 1), profile("inner", 0.15)]);
    const before = near.indices.length + far.indices.length;
    s.deform(probe(s), 1, 0.25);
    expect(s.meshes.reduce((n, m) => n + m.indices.length, 0)).toBeLessThan(before * 1.1);
    for (let i = 0; i <= 100; i++) {
      const x = -0.35 + 0.007 * i;
      const front = probe(s, x, 0.012);
      const back = required(s.pick([x, 0.012, -2], [0, 0, 1]));
      expect(front.part).toBe("top");
      expect(back.part).toBe("inner");
      expect(front.point[2] - back.point[2]).toBeCloseTo(0.015, 4);
    }
  });
  it("preserves holes and shared revisions across mixed press–cut–press operations", () => {
    const s = session([panel("sheet")]);
    const first = probe(s);
    s.deform(first, 0.6);
    expect(() => s.impact(first, 1)).toThrow();
    const second = probe(s);
    s.deform(second, 0.75);
    expect(probe(s).distance).toBeGreaterThan(second.distance);
    const displaced = probe(s);
    s.impact(displaced, 1, 0.5);
    expect(() => s.deform(displaced, 0.2)).toThrow();
    expect(s.pick([0, 0, 3], [0, 0, -1])).toBeUndefined();
    const oldRim = s.meshes[1],
      next = probe(s, 0.65);
    s.deform(next, 0.9, 4);
    expect(s.meshes[1]).not.toBe(oldRim);
    expect(s.pick([0, 0, 3], [0, 0, -1])).toBeUndefined();
    expect(probe(s, 0.65).distance).toBeGreaterThan(next.distance);
  });
  it("accepts rigid legacy recipes, refuses invalid values and zero costs nothing", () => {
    const p = panel("stiff");
    for (const c of [
      profile("stiff", 0),
      { part: "stiff", thickness: 0.1, toughness: 0.5, roughness: 0.7 },
    ]) {
      const s = session([p], [c]),
        hit = probe(s);
      expect(s.deform(hit, 1)).toMatchObject({ changed: [], reason: "rigid" });
      expect(s.meshes[0]).toBe(p);
    }
    const s = session([p]),
      hit = probe(s);
    expect(s.deform(hit, 0).changed).toEqual([]);
    for (const wrong of [0, 0.01, NaN, Infinity, 4.1])
      expect(() => s.deform(hit, 1, wrong)).toThrow();
    expect(() => s.deform(hit, 1.5)).toThrow();
    expect(() => session([p], [profile("stiff", 1.1)])).toThrow();
    expect(probe(s)).toEqual(hit);
    expect(s.meshes[0]).toBe(p);
  });
  it("never silently drops a draw under extreme subdivision pressure", () => {
    const surface = panel("stack"),
      indices = new Uint32Array(3 * 5000);
    for (let i = 0; i < indices.length; i += 3) indices.set([0, 1, 3], i);
    const s = session([
      {
        ...surface,
        indices,
        surfaces: [
          {
            part: "stack",
            slot: parseLocalId("face", "/test"),
            firstIndex: 0,
            indexCount: indices.length,
          },
        ],
      },
    ]);
    const from = s.meshes,
      hit = probe(s, 1, -2);
    expect(() => s.deform(hit, 1)).toThrow(/budget/);
    expect(s.meshes).toBe(from);
    expect(probe(s, 1, -2)).toEqual(hit);
  });
  it("reuses one chart for near-repeat pressure and stops growing when compressed", () => {
    const s = session([panel("sheet")]);
    const first = s.deform(probe(s), 0.95, 4);
    const topology = required(s.meshes[0]).indices,
      depth = probe(s).distance;
    const second = s.deform(probe(s, 0.03), 0.95, 4);
    expect(first.changed).toHaveLength(1);
    expect(second.changed).toHaveLength(1);
    expect(s.meshes[0]?.indices).toBe(topology);
    expect(probe(s).distance).toBeGreaterThan(depth);
    const saturated = s.meshes;
    for (let i = 0; i < 100; i++) {
      const held = s.deform(probe(s, Math.sin(i) * 0.02), 0.95, 4);
      expect(held.reason).toBe("saturated");
      expect(held.changed).toHaveLength(0);
      expect(s.meshes).toBe(saturated);
    }
    const wide = probe(s);
    expect(s.deform(probe(s, 3), 0.8).changed).toHaveLength(1);
    expect(probe(s).distance).toBeCloseTo(wide.distance, 5);
    expect(s.deform(probe(s), 1, 4).reason).toBe("saturated");
    // A different sized contact is a different chart, never a stale cache.
    expect(s.deform(probe(s), 0.6, 1).changed).toHaveLength(1);
    expect(probe(s).distance).toBeGreaterThan(wide.distance);
    expect(probe(s, 3).distance).toBeGreaterThan(5);
  });
  it("does not reuse a pose after an unrelated fracture or restore the removed material", () => {
    const s = session([panel("surface")]);
    s.deform(probe(s), 0.35);
    const inset = probe(s).distance;
    s.impact(probe(s, -3), 1);
    s.deform(probe(s), 0.35);
    expect(probe(s).distance).toBeGreaterThan(inset);
    expect(s.pick([-3, 0, 5], [0, 0, -1])).toBeUndefined();
  });
  it("works on a vertical rotated sign without precomputed vertex normals", () => {
    const sheet = panel("sign"),
      p = sheet.positions.slice();
    for (let i = 0; i < p.length; i += 3) {
      const x = required(p[i]);
      p[i] = 8;
      p[i + 2] = -x;
    }
    const s = session([
      {
        positions: p,
        indices: sheet.indices,
        part: "sign",
        material: "matte",
        color: [0.4, 0.3, 0.2],
      },
    ]);
    const pick = () => required(s.pick([12, 0, 1], [-1, 0, 0]));
    s.deform(pick(), 1);
    expect(pick().point[0]).toBeLessThan(7.9);
    expect(s.meshes[0]?.normals).toBeUndefined();
    expect(s.pick([12, 4, 1], [-1, 0, 0])?.point[0]).toBe(8);
  });
});
