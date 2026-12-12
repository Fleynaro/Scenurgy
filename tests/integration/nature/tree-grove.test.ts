import { expect, it } from "vitest";
import { matureGrove } from "./tree-grove-fixture";

type Survey = Awaited<ReturnType<typeof matureGrove>>;

/** Compare by immutable site ID. Reversing tile delivery can legitimately
 * move a thin-instance offset but never its features or material owners. */
function audit({ tiles, families }: Survey) {
  const heights = new Map<string, number>();
  for (const tile of tiles) {
    const { cell, geometry: g } = tile.ground;
    for (let i = 0; i < g.positions.length; i += 3) {
      const x = Number(g.positions[i]) + 64 * cell.x,
        z = Number(g.positions[i + 2]) + 64 * cell.z;
      heights.set([x, z].join("/"), Number(g.positions[i + 1]));
    }
  }
  const keys = new Map<string, unknown>(),
    tiers = new Set<number>();
  let groups = 0,
    triangles = 0,
    geometry = 0,
    instances = 0,
    metadata = 0,
    atlas = 0;
  for (const { recipe, batches, atlas: chart } of families) {
    atlas += chart.pixels.byteLength;
    metadata += new TextEncoder().encode(JSON.stringify(recipe.construction)).byteLength;
    for (const { sites, matrices, colors, level, g, report } of batches) {
      tiers.add(level);
      groups++;
      triangles += (g.indices.length / 3) * sites.length;
      geometry += report.bytes;
      instances += matrices.byteLength + colors.byteLength;
      if (!recipe.shape.leafDensity)
        expect(g.surfaces.every((s) => !s.slot.endsWith("-fan"))).toBe(true);
      for (const [i, site] of sites.entries()) {
        const placement = matrices.subarray(16 * i, 16 * i + 16);
        const [x, y, z] = placement.subarray(12, 15);
        expect(keys.has(site.key)).toBe(false);
        expect([x, z]).toEqual([site.xM, site.zM]);
        expect(y).toBe(heights.get([x, z].join("/")));
        keys.set(site.key, [
          recipe.digest,
          level,
          Array.from(placement),
          Array.from(colors.subarray(i * 4, i * 4 + 4)),
        ]);
      }
    }
  }
  expect(new Set(keys.keys())).toEqual(new Set(tiles.flatMap((t) => t.sites.map((s) => s.key))));
  expect(tiers.size).toBe(5);
  expect(groups).toBeLessThanOrEqual(25);
  expect(instances).toBe(keys.size * 80);
  expect(atlas).toBe(5 * 256 * 256 * 4);
  expect(geometry).toBeLessThan(4 * 1024 * 1024);
  expect(metadata).toBeLessThan(2 * 1024 * 1024);
  expect(triangles).toBeLessThan(200000);
  return { keys, groups, triangles, geometry, instances, metadata, atlas };
}

it("keeps ground contacts, identities, sparse crowns and real buffer limits under reversed mature grove delivery", async () => {
  const counts = [];
  for (const seed of [9571, 39271, 187078]) {
    const a = audit(await matureGrove(seed));
    expect(audit(await matureGrove(seed, true))).toEqual(a);
    counts.push(a.keys.size);
  }
  expect(new Set(counts).size).toBe(3);
}, 20000);
