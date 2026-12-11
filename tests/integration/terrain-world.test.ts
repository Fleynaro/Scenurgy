import { expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import {
  createTerrainRegion,
  readTerrainRegion,
  terrainCurrent,
} from "../../apps/client/terrain-region";
import { terrainOwner } from "../../apps/client/terrain-design";
import { decodeTerrainTile, isTerrainWork, runTerrainWork } from "../../apps/client/terrain-work";
import type { TerrainWork } from "../../apps/client/terrain-work";

/** Compare the actual returned boundary values. Do not call the noise function
 * as an oracle: matching noise does not prove the emitted vertex buffers agree. */
it("materializes only demanded mixed-LOD tiles from the replayed World region and fences the worker reply", async () => {
  const { authority: a, journal } = await createTerrainRegion(parseWorldSeed(1234));
  expect(journal.read().entity(terrainOwner)).toMatchObject({
    status: "live",
    design: "nature:upland-v1",
  });
  expect(await readTerrainRegion(journal)).toEqual(a);
  expect(terrainCurrent(journal, { ...a, writerEpoch: a.writerEpoch + 1 })).toBe(false);
  const t = new Telemetry("terrain.test", false),
    parent = t.start("test.demand");
  try {
    const frame: TerrainWork = {
      kind: "terrain.tile",
      version: 1,
      seed: a.seed,
      pin: a.pin,
      catalog: a.catalog,
      cell: { x: -1, z: 0 },
      detail: 16,
      trace: t.inject(parent),
    };
    const coarse: TerrainWork = { ...frame, cell: { x: 0, z: 0 }, detail: 8 };
    expect(isTerrainWork(frame)).toBe(true);
    expect(isTerrainWork({ ...frame, seed: 12 })).toBe(false);
    expect(isTerrainWork({ ...frame, cell: { x: 2, z: 0 } })).toBe(false);
    const { signal } = new AbortController();
    const [l, r] = await Promise.all([
      runTerrainWork(frame, t, signal),
      runTerrainWork(coarse, t, signal),
    ]);
    const left = decodeTerrainTile(l.output, frame),
      right = decodeTerrainTile(r.output, coarse);
    expect(l.transfer).toHaveLength(3);
    const edge = (p: Float32Array, x: number) => {
      const result = new Map<number, number>();
      for (let j = 0; j < p.length; j += 3)
        if (p[j] === x) result.set(p[j + 2] ?? NaN, p[j + 1] ?? NaN);
      return [...result].sort((a, b) => a[0] - b[0]);
    };
    expect(edge(left.positions, 64)).toHaveLength(65);
    expect(edge(left.positions, 64)).toEqual(edge(right.positions, 0));
    expect(left.indices.length).toBeGreaterThan(right.indices.length);
    expect(() => decodeTerrainTile(l.output, coarse)).toThrow(/Stale/);
    const invalid = right.indices.slice();
    invalid[0] = 65535;
    expect(() => decodeTerrainTile({ ...r.output, indices: invalid }, coarse)).toThrow(/triangle/);
    await expect(runTerrainWork({ ...frame, pin: "0".repeat(64) }, t, signal)).rejects.toThrow(
      /recipe/,
    );
    // Generating geometry is neither a new revision nor an extra logical command.
    expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
  } finally {
    t.finish(parent, "ok");
    await t.shutdown();
  }
});
