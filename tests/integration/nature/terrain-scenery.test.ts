import { expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { createTerrainRegion } from "../../../apps/client/terrain/terrain-region";
import { createUplandEcologyCache } from "../../../apps/client/terrain/generation/terrain-ecology";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import { decodeTerrainTile, runTerrainWork } from "../../../apps/client/terrain/generation/terrain-work";
import type { TerrainWork } from "../../../apps/client/terrain/generation/terrain-work";

/** Exercise the opt-in compute entry rather than calling a scatter generator in
 * isolation. The host prepares pins in an independent cache, just as it would in
 * a different JS realm; LOD can change bank triangles but never scatter identity. */
it("pins the same eastern forest around both sizes of the actual lake mesh", async () => {
  const { authority: a, journal } = await createTerrainRegion(parseWorldSeed(41017));
  const bound = await createUplandEcologyCache()(a);
  if (!bound) throw new Error("Known complete fixture unexpectedly withheld the forest");
  const t = new Telemetry("terrain.scenery.test", false),
    span = t.start("test.scenery");
  try {
    const cell = { x: 1, z: 0 },
      expected = bound.expected(cell);
    const examples = await Promise.all(
      ([8, 16] as const).map(async (detail) => {
        const request: TerrainWork = {
          kind: "terrain.tile",
          version: 1,
          seed: a.seed,
          catalog: a.catalog,
          pin: a.pin,
          cell,
          detail,
          resource: "scenery-v1",
          trace: t.inject(span),
        };
        const reply = await runTerrainWork(request, t, new AbortController().signal);
        const tile = decodeTerrainTile(reply.output, request);
        if (tile.lake?.kind !== "WaterMesh")
          throw new Error("The real 41017 east bank contains a closed lake");
        const forest = decodeTreeTile(tile.forest, expected);
        expect(forest.candidates.length).toBeGreaterThan(0);
        expect(() => decodeTreeTile(tile.forest, bound.expected({ x: 0, z: 0 }))).toThrow();
        // The worker transfers the actual position/normal/index arrays for both
        // bank and lake, not JSON coordinates or a screenshot from another seed.
        expect(reply.transfer).toHaveLength(6);
        return { forest, waterTriangles: tile.lake.indices.length / 3 };
      }),
    );
    const [coarse, near] = examples;
    expect(coarse?.forest).toEqual(near?.forest);
    expect(coarse?.waterTriangles).not.toBe(near?.waterTriangles);
    expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
  } finally {
    t.finish(span, "ok");
    await t.shutdown();
  }
});
