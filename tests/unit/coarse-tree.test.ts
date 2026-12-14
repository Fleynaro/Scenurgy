import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { buildCoarseTreePrototype } from "@scenurgy/nature-pack";
import { it, expect } from "vitest";

/** Treat the buffers as an arbitrary triangle soup: welding by exact emitted coordinates detects
 * missing caps and accidental zero-width seams despite the authored hard-edge normal splits. */
function inspect(g: GeometryBatch) {
  const edges = new Map<string, number>(),
    height: number[] = [],
    radial: number[] = [];
  let volume6 = 0;
  function vertex(index: number | undefined) {
    if (index === undefined) throw new Error("Missing index");
    const x = g.positions[index * 3],
      y = g.positions[index * 3 + 1],
      z = g.positions[index * 3 + 2];
    if (x === undefined || y === undefined || z === undefined) throw new Error("Invalid vertex");
    return { x, y, z, key: [x, y, z].join(",") };
  }
  for (let k = 0; k < g.indices.length; k += 3) {
    const ia = g.indices[k],
      a = vertex(ia),
      b = vertex(g.indices[k + 1]),
      c = vertex(g.indices[k + 2]);
    if (ia === undefined) throw new Error("Missing face");
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z,
      vx = c.x - a.x,
      vy = c.y - a.y,
      vz = c.z - a.z;
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx,
      len = Math.hypot(nx, ny, nz);
    expect(len).toBeGreaterThan(1e-5);
    expect(g.normals[ia * 3]).toBeCloseTo(nx / len, 5);
    expect(g.normals[ia * 3 + 1]).toBeCloseTo(ny / len, 5);
    expect(g.normals[ia * 3 + 2]).toBeCloseTo(nz / len, 5);
    for (const [v, w] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const key = [v.key, w.key].sort().join(";");
      edges.set(key, (edges.get(key) ?? 0) + 1);
      radial.push(Math.hypot(v.x, v.z));
      height.push(v.y);
    }
    volume6 += a.x * nx + a.y * ny + a.z * nz;
  }
  expect([...edges.values()].every((count) => count === 2)).toBe(true);
  expect(volume6).toBeGreaterThan(0); // Closed manifold oriented outward has positive signed volume.
  return { minY: Math.min(...height), maxY: Math.max(...height), radius: Math.max(...radial) };
}
it("emits closed outward trunk and foliage facets in a bounded normalized frame", () => {
  const { trunk, crown } = buildCoarseTreePrototype();
  expect(trunk.indices.length / 3).toBe(32);
  expect(crown.indices.length / 3).toBe(96);
  expect(trunk.surfaces).toEqual([{ firstIndex: 0, indexCount: 96, slot: "bark" }]);
  expect(crown.surfaces).toEqual([{ firstIndex: 0, indexCount: 288, slot: "needles" }]);
  const a = inspect(trunk),
    b = inspect(crown);
  expect(a.minY).toBe(0);
  expect(a.maxY).toBeCloseTo(0.7);
  expect(a.radius).toBeCloseTo(1);
  expect(b.minY).toBeCloseTo(0.2);
  expect(b.maxY).toBe(1);
  expect(b.radius).toBeCloseTo(1);
});
