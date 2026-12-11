import { parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { planSurfaceDemand, prepareSurfaceFace } from "@scenurgy/generation";
import { ReliefSampler, TerrainTileBuilder, terrainEdgeProfile } from "@scenurgy/nature-pack";
import type { TerrainTile, TerrainDetail, TerrainSide } from "@scenurgy/nature-pack";
import { describe, it, expect } from "vitest";

const frame = parseDurableId("fixture:surface", "/frame");
const recipe = {
  frame,
  seed: parseWorldSeed(41017),
  featureKey: "base/valley",
  datumMm: 0,
  bands: [
    { kind: "smooth" as const, amplitudeMm: 6000, wavelengthM: 128 },
    { kind: "ridge" as const, amplitudeMm: 1200, wavelengthM: 32 },
  ],
};
const crossing = {
  frame,
  feature: parseDurableId("fixture:terrain", "/feature"),
  slot: parseLocalId("heightProfile", "/slot"),
  revision: 9,
};

/** The test reconstructs seam incidence from real indexed triangles, independently of the provider's edge table. */
function meshOracle(tile: TerrainTile): {
  open: Set<string>;
  area: number;
  minNormalY: number;
  maxNormalError: number;
} {
  const { indices, positions: p, normals } = tile.geometry;
  const edges = new Map<string, number>();
  const key = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)].join(":");
  let area = 0,
    minNormalY = Infinity,
    maxNormalError = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i],
      ib = indices[i + 1],
      ic = indices[i + 2];
    if (ia === undefined || ib === undefined || ic === undefined)
      throw new Error("Incomplete triangle");
    const a = ia * 3,
      b = ib * 3,
      c = ic * 3;
    const ax = p[a],
      az = p[a + 2],
      bx = p[b],
      bz = p[b + 2],
      cx = p[c],
      cz = p[c + 2];
    if (
      ax === undefined ||
      az === undefined ||
      bx === undefined ||
      bz === undefined ||
      cx === undefined ||
      cz === undefined
    )
      throw new Error("Triangle points outside emitted mesh");
    // The Y cross-product, not a provider-supplied normal, determines winding.
    const vertical = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (vertical <= 0) throw new Error("A face is flipped or projects to zero area");
    area += vertical / 2;
    for (const id of [key(ia, ib), key(ib, ic), key(ic, ia)])
      edges.set(id, (edges.get(id) ?? 0) + 1);
  }
  const open = new Set<string>();
  for (const [id, count] of edges) {
    if (count === 1) open.add(id);
    else if (count !== 2) throw new Error("Non-manifold edge");
  }
  for (let i = 0; i < normals.length; i += 3) {
    const [nx, ny, nz] = [normals[i], normals[i + 1], normals[i + 2]];
    if (nx === undefined || ny === undefined || nz === undefined)
      throw new Error("Incomplete normal");
    minNormalY = Math.min(minNormalY, ny);
    maxNormalError = Math.max(maxNormalError, Math.abs(Math.hypot(nx, ny, nz) - 1));
  }
  return { area, open, minNormalY, maxNormalError };
}

/** Read the normals by locating local edge positions from the mesh itself, not via edgeIndices. */
function readEdge(tile: TerrainTile, side: TerrainSide): number[][] {
  const rows: number[][] = [];
  const { positions: p, normals: n } = tile.geometry;
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z, nx, ny, nz] = [p[i], p[i + 1], p[i + 2], n[i], n[i + 1], n[i + 2]];
    if (
      x === undefined ||
      y === undefined ||
      z === undefined ||
      nx === undefined ||
      ny === undefined ||
      nz === undefined
    )
      throw new Error("Incomplete vertex");
    if (
      (side === "west" && x === 0) ||
      (side === "east" && x === 64) ||
      (side === "south" && z === 0) ||
      (side === "north" && z === 64)
    )
      rows.push([tile.cell.x * 64 + x, y, tile.cell.z * 64 + z, nx, ny, nz]);
  }
  return rows.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0) || (a[2] ?? 0) - (b[2] ?? 0));
}

describe("first T07 reference terrain mesh", () => {
  it("tiles the full 64 m square without cracks, reversed faces or excess open edges at any detail", async () => {
    const s = await ReliefSampler.prepare({ ...recipe, bands: [], datumMm: 1250 });
    const b = new TerrainTileBuilder(s);
    for (const detail of [4, 8, 16, 32, 64] as const) {
      const tile = b.build({ x: -3, z: 1 }, detail);
      const result = meshOracle(tile);
      expect(result.area).toBe(4096);
      expect(result.minNormalY).toBe(1);
      expect(result.maxNormalError).toBe(0);
      expect(result.open.size).toBe(4 * 64);
      for (let edge = 0; edge < 4; edge++)
        for (let j = 0; j < 64; j++) {
          const a = tile.edgeIndices[edge * 65 + j],
            c = tile.edgeIndices[edge * 65 + j + 1];
          if (a === undefined || c === undefined) throw new Error("Incomplete edge list");
          expect(result.open.has([Math.min(a, c), Math.max(a, c)].join(":"))).toBe(true);
        }
      expect(tile.geometry.surfaces).toEqual([
        { firstIndex: 0, indexCount: tile.geometry.indices.length, slot: "ground" },
      ]);
      expect(terrainEdgeProfile(tile, "west").every((p) => p.heightMm === 1250)).toBe(true);
    }
  });
  it("preserves actual edge positions, shading normals and the same T06 pin across mixed detail and reversed jobs", async () => {
    const s = await ReliefSampler.prepare(recipe),
      b = new TerrainTileBuilder(s);
    const cells = [
      { x: -1, z: -1 },
      { x: 0, z: -1 },
      { x: -1, z: 0 },
    ];
    const plan = planSurfaceDemand(
      { frame, min: { x: -20, z: -20 }, maxExclusive: { x: 20, z: 20 } },
      cells,
      0,
    );
    if (plan.kind !== "Planned") throw new Error("Unexpected blocked terrain demand");
    const make = (reverse: boolean) =>
      new Map(
        (reverse ? [...plan.cells].reverse() : plan.cells).map((cell) => [
          [cell.x, cell.z].join(":"),
          b.build(cell, cell.x === -1 && cell.z === -1 ? 4 : 64),
        ]),
      );
    const ahead = make(false),
      behind = make(true);
    for (const [key, tile] of ahead) {
      const other = behind.get(key);
      if (!other) throw new Error("Missing demand");
      expect(other.geometry.positions).toEqual(tile.geometry.positions);
      expect(other.geometry.normals).toEqual(tile.geometry.normals);
      expect(other.geometry.indices).toEqual(tile.geometry.indices);
    }
    const core = ahead.get("-1:-1"),
      east = ahead.get("0:-1"),
      north = ahead.get("-1:0");
    if (!core || !east || !north) throw new Error("Missing seam pair");
    expect(core.geometry.indices.byteLength).toBeLessThan(east.geometry.indices.byteLength / 8);
    expect(meshOracle(core).maxNormalError).toBeLessThan(1e-6);
    for (const [neighbor, a, c] of [
      [east, "east", "west"],
      [north, "north", "south"],
    ] as const) {
      const edge = readEdge(core, a);
      expect(edge).toHaveLength(65);
      expect(edge).toEqual(readEdge(neighbor, c));
      // This is actual elevation change (not a flat mesh with differing metadata).
      expect(new Set(edge.map((p) => p[1])).size).toBeGreaterThan(12);
      expect(
        await prepareSurfaceFace(core.cell, neighbor.cell, crossing, terrainEdgeProfile(core, a)),
      ).toEqual(
        await prepareSurfaceFace(
          neighbor.cell,
          core.cell,
          crossing,
          terrainEdgeProfile(neighbor, c),
        ),
      );
    }
  });
  it("charges exact typed-buffer and sampler budgets and exports one bounded span per tile", async () => {
    const s = await ReliefSampler.prepare(recipe),
      b = new TerrainTileBuilder(s),
      cell = { x: 2, z: 11 };
    const counts: unknown[][] = [];
    const t = b.build(cell, 8, {
      observe: () => ({
        finish: (...args) => {
          counts.push(args);
        },
      }),
    });
    const g = t.geometry,
      bytes =
        g.positions.byteLength +
        g.normals.byteLength +
        g.indices.byteLength +
        t.edgeIndices.byteLength;
    const work = (g.positions.length / 3) * 5 * s.bandCount;
    expect(counts).toEqual([
      [
        "ok",
        "Built",
        {
          "scenurgy.terrain.vertices": g.positions.length / 3,
          "scenurgy.terrain.triangles": g.indices.length / 3,
          "scenurgy.terrain.detail": 8,
        },
      ],
    ]);
    expect(() =>
      b.build(cell, 8, { maxOutputBytes: bytes, maxBandEvaluations: work }),
    ).not.toThrow();
    for (const limits of [{ maxOutputBytes: bytes - 1 }, { maxBandEvaluations: work - 1 }])
      expect(() => b.build(cell, 8, limits)).toThrow(
        "Terrain output or relief work exceeds host budget",
      );
    expect(() => b.build(cell, 8, { maxOutputBytes: NaN })).toThrow(RangeError);
    expect(() => b.build({ x: 1.5, z: 0 }, 8)).toThrow();
    expect(() => b.build(cell, 3 as TerrainDetail)).toThrow();
    expect(() =>
      b.build(cell, 4, {
        observe: () => {
          throw new Error("exporter offline");
        },
      }),
    ).not.toThrow();
  });
});
