import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import {
  buildLakeMesh,
  DrainageField,
  lakeMeshRequest,
  traceSpillLake,
} from "@scenurgy/nature-pack";
import type { LakeBank, LakeMeshRequest, WaterMesh } from "@scenurgy/nature-pack";
import { describe, expect, it } from "vitest";
const frame = parseDurableId("test:lake", ""),
  digest = "e".repeat(64);
const cell = { x: -2, z: 1 };
/** Triangulate the complete 64m tile. No production solver or terrain triangulator supplies the oracle. */
function bank(n: number, h: (x: number, z: number) => number): LakeBank {
  const p: number[] = [],
    ix: number[] = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = (64 * i) / n,
        z = (64 * j) / n;
      p.push(x, h(x, z), z);
      if (i < n && j < n) {
        const a = j * (n + 1) + i,
          b = a + n + 1;
        ix.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  return {
    cell,
    frame,
    samplerDigest: digest,
    positions: Float32Array.from(p),
    indices: Uint16Array.from(ix),
  };
}
const request = (x: number, z: number, waterLevelMm: number): LakeMeshRequest => ({
  frame,
  surfaceDigest: digest,
  seedXM: cell.x * 64 + x,
  seedZM: cell.z * 64 + z,
  waterLevelMm,
});
/** Recompute coverage by barycentric tests on every *emitted* triangle, without the production clipping helper. */
function covers(g: WaterMesh, x: number, z: number): boolean {
  for (let i = 0; i < g.indices.length; i += 3) {
    const v = [0, 1, 2].map((k) => Number(g.indices[i + k]) * 3);
    const edges = v.map((a, k) => {
      const b = Number(v[(k + 1) % 3]),
        dx = Number(g.positions[b]) - Number(g.positions[a]),
        dz = Number(g.positions[b + 2]) - Number(g.positions[a + 2]);
      return dx * (z - Number(g.positions[a + 2])) - dz * (x - Number(g.positions[a]));
    });
    if (edges.every((s) => s <= 0)) return true;
  }
  return false;
}
describe("renderable local water clipped against real bank triangles", () => {
  it("emits a closed indexed triangulation of a half-tile wet strip with analytic volume", () => {
    // An affine eastward bank intersects the horizontal plane at x=26.125 on *both*
    // triangles. Integral 64 * integral[0,L](L-x)dx is independent from emitted vertices.
    const level = 26.125,
      b = bank(1, (x) => x),
      w = buildLakeMesh(b, request(4, 21, 26125));
    if (w.kind !== "WaterMesh") throw new Error("Missing wet bank");
    expect(w.areaM2).toBeCloseTo(64 * level, 8);
    expect(w.volumeM3).toBeCloseTo(32 * level ** 2, 8);
    expect(w.touchesTileBoundary).toBe(true);
    expect(w.positions.length / 3).toBe(5); // One shared diagonal crossing, no duplicate per-face seams.
    for (let i = 0; i < w.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => Number(w.indices[i + k]) * 3);
      if (a === undefined || b === undefined || c === undefined)
        throw new Error("Missing GPU index");
      const x = (i: number) => Number(w.positions[i]),
        z = (i: number) => Number(w.positions[i + 2]);
      expect((z(b) - z(a)) * (x(c) - x(a)) - (x(b) - x(a)) * (z(c) - z(a))).toBeGreaterThan(0);
    }
    for (let i = 0; i < w.positions.length; i += 3) {
      expect(w.positions[i + 1]).toBe(level);
      expect([...w.normals.subarray(i, i + 3)]).toEqual([0, 1, 0]);
    }
    for (let x = 0.5; x < 64; x += 1)
      for (let z = 0.25; z < 64; z += 3) expect(covers(w, x, z)).toBe(x < level);
  });
  it("keeps a second depression dry across a zero-depth saddle and follows a measured spill pin", () => {
    const height = (x: number, z: number) =>
      z === 32 && (x === 16 || x === 48)
        ? -2
        : (x === 32 && z === 32) || (x === 0 && z === 32)
          ? 0
          : 3;
    const b = bank(4, height),
      g = {
        frame,
        originXM: cell.x * 64,
        originZM: cell.z * 64,
        columns: 5,
        rows: 5,
        spacingM: 16,
      };
    const field = DrainageField.plan(
      { frame, digest, heightMm: (x, z) => 1000 * height(x - g.originXM, z - g.originZM) },
      g,
      [{ id: parseLocalId("out", ""), x: 0, z: 2, kind: "frontier" }],
    );
    if (field.kind !== "Routed") throw new Error("No drainage");
    const lake = traceSpillLake(field, 11);
    if (lake.kind !== "Lake") throw new Error("No positive sampled depression");
    const mesh = buildLakeMesh(b, lakeMeshRequest(lake));
    if (mesh.kind !== "WaterMesh") throw new Error("No actual wet basin");
    expect(mesh.touchesTileBoundary).toBe(false);
    expect(covers(mesh, 16, 32)).toBe(true);
    expect(covers(mesh, 48, 32)).toBe(false);
    expect(covers(mesh, 42, 31)).toBe(false);
    // Triangles touching only at the level vertex must not connect the other basin.
    expect(buildLakeMesh(b, request(32, 32, 0))).toEqual({
      kind: "Dry",
      reason: "SeedNotSubmerged",
    });
    const other = buildLakeMesh(b, request(48, 32, 0));
    if (other.kind !== "WaterMesh") throw new Error("Missing opposite depression");
    expect(covers(other, 16, 32)).toBe(false);
  });
  it("classifies missing coverage, stale pins, Float32 shoreline equality and bounded refusals", () => {
    const b = bank(1, () => 0.001),
      r = request(1, 1, 1);
    expect(buildLakeMesh(b, r).kind).toBe("Dry"); // The original representable bank is the authority.
    expect(buildLakeMesh(b, { ...r, seedXM: 200 })).toEqual({
      kind: "Unknown",
      reason: "SeedOutsideBank",
    });
    expect(buildLakeMesh(b, { ...r, surfaceDigest: "f".repeat(64) })).toEqual({
      kind: "Unknown",
      reason: "StaleBank",
    });
    expect(buildLakeMesh(b, r, { maxInputTriangles: 1 })).toEqual({
      kind: "BudgetExceeded",
      reason: "InputMesh",
    });
    expect(buildLakeMesh(b, { ...r, waterLevelMm: 1000 }, { maxOutputTriangles: 1 })).toEqual({
      kind: "BudgetExceeded",
      reason: "OutputTriangles",
    });
    expect(
      buildLakeMesh(
        b,
        { ...r, waterLevelMm: 1000 },
        {
          maxOutputTriangles: 2,
          observe: () => {
            throw Error("offline");
          },
        },
      ).kind,
    ).toBe("WaterMesh");
    expect(() => buildLakeMesh({ ...b, indices: new Uint16Array([0, 9, 2]) }, r)).toThrow(
      /indexed bank/,
    );
  });
  it("preserves measured dry islands inside a connected lake rather than filling its outline", () => {
    const b = bank(4, (x, z) => (x === 32 && z === 32 ? 3 : -1));
    const w = buildLakeMesh(b, request(2, 2, 0));
    if (w.kind !== "WaterMesh") throw Error("Missing water ring");
    expect(covers(w, 32, 32)).toBe(false);
    expect(covers(w, 32, 28)).toBe(false);
    for (const [x, z] of [
      [4, 32],
      [32, 4],
      [60, 32],
      [32, 60],
    ] as const)
      expect(covers(w, x, z)).toBe(true);
  });
});
