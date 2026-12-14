import { ray } from "./landscape-ray";
import { expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { TerrainTileBuilder } from "@scenurgy/nature-pack";
import {
  LandscapeSampler,
  gradedGallery,
  landscapeLayers,
  TerrainCaveBuilder,
  caveFootprint,
  readTerrainCave,
} from "@scenurgy/nature-pack/landscape";
import type { CaveField, CaveSite } from "@scenurgy/nature-pack/landscape";
import { withNativeContacts } from "../physics/native-contact-chamber";

const field: CaveField = {
  frame: parseDurableId("tests:limestone", ""),
  digest: "a".repeat(64),
  bandCount: 0,
  heightMm: () => 3000,
  stageMm: () => -11000,
};
const grant = { protected: [], complete: true },
  cell = { x: 3, z: -1 };
// Keep these terrain cases on the same signed relief fixture without bringing back
// the retired World coordinator's catalog, discovery, or published design identity.
const landscape = (seed: number) =>
  LandscapeSampler.prepare(
    {
      seed: parseWorldSeed(seed),
      frame: parseDurableId("terrain:surface", ""),
      featureKey: "reference/upland",
      datumMm: 0,
      bands: [
        { kind: "smooth", wavelengthM: 96, amplitudeMm: 16000 },
        { kind: "ridge", wavelengthM: 28, amplitudeMm: 6500 },
      ],
    },
    { min: { x: -1, z: 0 }, maxExclusive: { x: 2, z: 1 } },
  );

it("cuts supported level ground in all directions at three distinct LODs, without moving the throat", () => {
  for (const toward of ["north", "south", "east", "west"] as const) {
    const counts: number[] = [],
      sites: CaveSite[] = [];
    for (const detail of [8, 16, 32] as const) {
      const tile = new TerrainTileBuilder(field).build(cell, detail);
      const cave = new TerrainCaveBuilder(field).build(tile, { ...grant, toward });
      if (!cave) throw Error("Missing dry karst opening");
      const result = readTerrainCave(structuredClone(cave), tile.geometry, detail);
      expect(result.indices.length + 3 * cave.removed.length).toBe(tile.geometry.indices.length);
      expect(cave.geometry.surfaces.map((r) => r.slot)).toEqual([
        "approach",
        "arch",
        "vault",
        "floor",
        "endwall",
      ]);
      expect(
        cave.geometry.positions.byteLength +
          cave.geometry.normals.byteLength +
          cave.geometry.colors.byteLength +
          cave.geometry.indices.byteLength,
      ).toBeLessThan(40 * 1024);
      counts.push(cave.geometry.indices.length);
      sites.push(cave.site);
    }
    expect(new Set(counts).size).toBe(3);
    expect(sites[0]).toEqual(sites[1]);
    expect(sites[1]).toEqual(sites[2]);
  }
});
it("keeps unknown, protected and flooded terrain intact; recovers a different permitted position", () => {
  const tile = new TerrainTileBuilder(field).build(cell, 16),
    before = tile.geometry.indices.slice();
  const builder = new TerrainCaveBuilder(field);
  expect(builder.build(tile, { protected: [], complete: false })).toBeUndefined();
  expect(
    builder.build(tile, { ...grant, protected: [{ minX: 0, minZ: 0, maxX: 64, maxZ: 64 }] }),
  ).toBeUndefined();
  expect(
    new TerrainCaveBuilder({ ...field, stageMm: () => 5000 }).build(tile, grant),
  ).toBeUndefined();
  const open = builder.build(tile, grant);
  if (!open) throw Error("No dry location");
  const { x, z } = open.site;
  const alternative = builder.build(tile, {
    ...grant,
    protected: [{ minX: x, maxX: x, minZ: z, maxZ: z }],
  });
  expect(alternative).toBeDefined();
  expect(alternative?.site).not.toEqual(open.site);
  expect(tile.geometry.indices).toEqual(before);
  expect(() => builder.build(tile, grant, { signal: AbortSignal.abort(Error("Retired")) })).toThrow(
    /Retired/,
  );
  expect(() => builder.build({ ...tile, samplerDigest: "c".repeat(64) }, grant)).toThrow(
    /Unpinned/,
  );
});
it("rejects a patched-on shell, duplicate faces, retained terrain and a changed slot span", () => {
  const tile = new TerrainTileBuilder(field).build(cell, 16);
  const cave = new TerrainCaveBuilder(field).build(tile, grant);
  if (!cave) throw Error("Missing entrance");
  const gap = structuredClone(cave);
  gap.geometry.positions[1] = Number(gap.geometry.positions[1]) + 0.25;
  expect(() => readTerrainCave(gap, tile.geometry, 16)).toThrow();
  const duplicate = structuredClone(cave);
  duplicate.geometry.indices.copyWithin(3, 0, 3);
  expect(() => readTerrainCave(duplicate, tile.geometry, 16)).toThrow();
  expect(() =>
    readTerrainCave({ ...cave, removed: new Uint16Array() }, tile.geometry, 16),
  ).toThrow();
  expect(() =>
    readTerrainCave({ ...cave, geometry: { ...cave.geometry, surfaces: [] } }, tile.geometry, 16),
  ).toThrow();
});
it("cycles a native capsule through a real drained hillside and measures floor, exposed throat and roof", async () => {
  const source = await landscape(41017),
    tile = new TerrainTileBuilder(source).build(cell, 16);
  const cave = new TerrainCaveBuilder(source).build(tile, grant, {
    bankColors: landscapeLayers(source, tile).colors,
  });
  if (!cave) throw Error("No supported signed hillside");
  const { site, geometry } = cave,
    { indices } = readTerrainCave(cave, tile.geometry, 16);
  const owner = parseDurableId("fixture:opened", "");
  const y = (v: number) =>
    v <= 16 ? site.top + (site.floor - site.top) * (v / 16) : site.floor - (v - 16) * 0.01;
  const point = (v: number, h: number, u = 0): Vec3 => {
    const [x, z] = caveFootprint(site, u, v);
    return [x, y(v) + h, z];
  };
  await withNativeContacts(
    {
      frame: source.frame,
      covered: { min: [-1, -200, -1], max: [65, 200, 65] },
      bodies: [
        { owner, contact: { positions: tile.geometry.positions, indices } },
        { owner, contact: geometry },
      ],
      profile: { radius: 0.34, height: 1.8, maxDistance: 32, endpointError: 0.00001 },
    },
    (q) => {
      for (const [start, end] of [
        [5, 16],
        [16, 37],
        [37, 16],
        [16, 5],
      ] as const)
        expect(q.sweep(point(start, 1.02), point(end, 1.02)).kind).toBe("Clear");
      for (const v of [5, 8, 12, 15.98, 16.02, 18, 24, 34])
        for (const u of [-0.55, 0, 0.55]) {
          const f = q.ray(point(v, 0.25, u), point(v, -0.25, u));
          expect(f.kind).toBe("Hit");
          // Independent affine support below 5 µm; the actual WASM
          // contact mesh quantizes this frame by up to a millimetre.
          const [x, , z] = point(v, 0, u);
          expect(ray(geometry, x, z)).toBeCloseTo(y(v), 5);
          if (f.kind === "Hit") expect(Math.abs(f.position[1] - y(v))).toBeLessThan(0.001);
        }
      expect(q.ray(point(12, 1), point(12, 9)).kind).toBe("Miss");
      expect(q.ray(point(20, 1), point(20, 6)).kind).toBe("Hit");
      expect(q.sweep(point(32, 1.02), point(42, 1.02)).kind).toBe("Blocked");
    },
  );
});
it("rejects candidates without flooding a required dry gallery across a held-out climate sweep", async () => {
  let yes = 0,
    no = 0;
  for (let seed = 8; seed < 37; seed++) {
    const source = await landscape(seed);
    const tile = new TerrainTileBuilder(source).build({ x: seed - 16, z: 14 - seed }, 16);
    const cave = new TerrainCaveBuilder(source).build(tile, grant, {
      bankColors: landscapeLayers(source, tile).colors,
    });
    if (!cave) {
      no++;
      continue;
    }
    readTerrainCave(cave, tile.geometry, 16);
    yes++;
    for (let i = 0; i <= 40; i += 2) {
      const [x, z] = caveFootprint(cave.site, 0, i);
      const p = source.sample(tile.cell.x * 64 + x, tile.cell.z * 64 + z);
      expect(p.waterLevelMm).toBeUndefined();
      expect(cave.site.floor * 1000 - p.stageMm).toBeGreaterThanOrEqual(549);
    }
  }
  expect(Math.min(yes, no)).toBeGreaterThan(0);
});

it("keeps a shared limestone corner the same colour across exposed walls and sheltered slots", () => {
  for (const level of [8, 16, 32] as const) {
    const g = gradedGallery(27919, level, (u) => 3 * (1 - (u * u) / 64));
    const seams = new Map<string, { slot: string; colour: Float32Array }>();
    const seen = new Set<string>();
    const swatches = new Set<number>();
    for (const s of g.surfaces) {
      for (let at = s.firstIndex; at < s.firstIndex + s.indexCount; at++) {
        const v = Number(g.indices[at]);
        const key = g.positions.subarray(v * 3, v * 3 + 3).join("/");
        const colour = g.colors.subarray(4 * v, 4 * v + 4);
        const peer = seams.get(key);
        if (peer && peer.slot !== s.slot) {
          expect(colour).toEqual(peer.colour);
          seen.add(peer.slot);
          seen.add(s.slot);
        } else if (!peer) seams.set(key, { slot: s.slot, colour });
        swatches.add(Number(colour[0]));
      }
    }
    expect([...seen].sort()).toEqual(["approach", "arch", "endwall", "floor", "vault"]);
    expect(swatches.size).toBeGreaterThan(16);
  }
});
