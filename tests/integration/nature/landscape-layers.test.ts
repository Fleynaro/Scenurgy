import { expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { TerrainTileBuilder } from "@scenurgy/nature-pack";
import type { TerrainTile } from "@scenurgy/nature-pack";
import { terrainRecipe, terrainDomain } from "@scenurgy/nature-pack/elevation/terrain-design";
import {
  LandscapeSampler,
  landscapeLayers,
  prepareLandscapeVegetation,
} from "@scenurgy/nature-pack/landscape";
import type { LandscapeLayers } from "@scenurgy/nature-pack/landscape";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";

const prepare = (seed: number) =>
  LandscapeSampler.prepare(terrainRecipe(parseWorldSeed(seed)), terrainDomain());

/** Reconstruct an actual edge, not the provider's analytic field or its claimed wet area. */
function edge(mesh: LandscapeLayers["water"], x: number) {
  const points: number[][] = [];
  if (!mesh) return points;
  for (let i = 0; i < mesh.positions.length; i += 3)
    if (mesh.positions[i] === x)
      points.push([
        Number(mesh.positions[i + 2]),
        Number(mesh.positions[i + 1]),
        ...mesh.normals.slice(i, i + 3),
      ]);
  return points.sort((a, b) => Number(a[0]) - Number(b[0]));
}

/** Independent planar fit to actual triangle vertices at the vertical ray.
 * @param mesh - Owned indexed surface. @param x - Local metres. @param z - Local metres.
 * @returns Absolute elevation or undefined in an uncovered hole. */
function ray(mesh: Pick<TerrainTile["geometry"], "positions" | "indices">, x: number, z: number) {
  const { positions: p, indices } = mesh;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * Number(indices[i]),
      b = 3 * Number(indices[i + 1]),
      c = 3 * Number(indices[i + 2]);
    const cross = (i: number, j: number) =>
      (Number(p[i + 2]) - z) * (Number(p[j]) - x) - (Number(p[i]) - x) * (Number(p[j + 2]) - z);
    const wa = cross(b, c),
      wb = cross(c, a),
      wc = cross(a, b);
    if (wa >= 0 && wb >= 0 && wc >= 0 && wa + wb + wc > 0)
      return (
        (wa * Number(p[a + 1]) + wb * Number(p[b + 1]) + wc * Number(p[c + 1])) / (wa + wb + wc)
      );
  }
  return undefined;
}

it("welds the wet edge across unlike LODs and levels; every emitted face has a bank below", async () => {
  const s = await prepare(41017),
    b = new TerrainTileBuilder(s);
  let wet = 0,
    dry = 0,
    joins = 0,
    slope = 0,
    cleared = 0;
  for (let z = -8; z <= 4; z++)
    for (let x = -7; x <= 1; x += 2) {
      const tile = b.build({ x, z }, 16),
        other = b.build({ x: x + 1, z }, 8);
      const a = landscapeLayers(s, tile),
        e = landscapeLayers(s, other);
      expect(a.colors.length).toBe((tile.geometry.positions.length / 3) * 4);
      expect(a.colors.every((c) => c >= 0 && c <= 1)).toBe(true);
      const seam = edge(a.water, 64);
      expect(seam).toEqual(edge(e.water, 0));
      if (seam.length) joins++;
      if (!a.water) {
        dry++;
        continue;
      }
      wet++;
      const { positions: p, normals: n, indices: i } = a.water;
      expect(p.byteLength + n.byteLength + i.byteLength).toBeLessThan(192 * 1024);
      for (const out of [p, n, i]) expect(out.byteLength).toBe(out.buffer.byteLength);
      if (p.some((v, k) => k % 3 === 1 && v !== p[1])) slope++;
      for (let k = 0; k < i.length; k += 3) {
        const ia = 3 * Number(i[k]),
          ib = 3 * Number(i[k + 1]),
          ic = 3 * Number(i[k + 2]);
        const twice =
          (Number(p[ib + 2]) - Number(p[ia + 2])) * (Number(p[ic]) - Number(p[ia])) -
          (Number(p[ib]) - Number(p[ia])) * (Number(p[ic + 2]) - Number(p[ia + 2]));
        if (
          !(
            twice > 0 &&
            Math.abs(Math.hypot(Number(n[ia]), Number(n[ia + 1]), Number(n[ia + 2])) - 1) < 1e-6
          )
        )
          throw Error("Bad wet face");
        const centre = (j: number) =>
          (Number(p[ia + j]) + Number(p[ib + j]) + Number(p[ic + j])) / 3;
        const bed = ray(tile.geometry, centre(0), centre(2));
        if (bed === undefined || centre(1) < bed - 0.0001) throw Error("Ungrounded water");
        cleared++;
      }
    }
  expect(Math.min(wet, dry, joins, slope)).toBeGreaterThan(0);
  expect(cleared).toBeGreaterThan(1000);
});

it("never moves the level shelf toward legacy ground, even on the protected blend", async () => {
  let count = 0;
  for (let seed = 1; seed <= 36; seed++) {
    const s = await prepare(seed);
    for (let x = -150; x < 220; x += 10)
      for (let z = -95; z <= 160; z += 9) {
        const p = s.sample(x, z);
        if (p.waterKind === "lake" && p.stageMm !== 3420) throw Error("Tilted lake");
        if (p.waterKind && s.distanceToPreserved(x, z) < 96) count++;
      }
  }
  expect(count).toBeGreaterThan(10);
});

it("grounds accepted trunk keys on dry indexed faces, independent of scheduling and processing order", async () => {
  const s = await prepare(97),
    trees = await prepareLandscapeVegetation(s);
  const host = await prepareLandscapeVegetation(await prepare(97));
  let n = 0;
  for (let x = -12; x < 13; x++) {
    const cell = { x, z: x - 3 },
      bank = new TerrainTileBuilder(s).build(cell, 16);
    const forest = trees.build(cell, {}, bank),
      water = landscapeLayers(s, bank).water;
    expect(decodeTreeTile(forest, host.expected(cell))).toEqual(host.build(cell));
    for (const p of forest.candidates) {
      const u = p.xM - x * 64,
        v = p.zM - cell.z * 64;
      const ground = ray(bank.geometry, u, v);
      if (
        ground === undefined ||
        ground * 1000 - p.heightMm < -1e-6 ||
        ground * 1000 - p.heightMm > 1.00001
      )
        throw Error("Floating root");
      if (water && ray(water, u, v) !== undefined) throw Error("Wet trunk");
      expect(s.distanceToPreserved(p.xM, p.zM)).toBeGreaterThan(6.2);
      n++;
    }
  }
  expect(n).toBeGreaterThan(15);
});
it("refuses stale or altered banks and undersized scatter budgets", async () => {
  const a = await prepare(123),
    b = await prepare(124),
    owner = { x: 9, z: -24 };
  const tile = new TerrainTileBuilder(a).build(owner, 16);
  expect(() => landscapeLayers(b, tile)).toThrow(/pin/);
  const trees = await prepareLandscapeVegetation(a);
  expect(() => trees.build({ x: 8, z: -24 }, {}, tile)).toThrow(/Stale/);
  expect(() => trees.build(owner, { maxAttempts: -1 }, tile)).toThrow(/budget/);
  tile.geometry.positions[1] = NaN;
  expect(() => landscapeLayers(a, tile)).toThrow(/bank/);
});
