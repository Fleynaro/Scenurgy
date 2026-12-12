import { describe, expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import {
  createTerrainRegion,
  readTerrainRegion,
} from "../../../apps/client/terrain/terrain-region";
import {
  prepareFlightLandscape,
  runLandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-work";
import {
  decodeLandscapeTile,
  isLandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-wire";
import type {
  LandscapeTile,
  LandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-wire";
import {
  isTerrainWork,
  runTerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import { flightCellBytes } from "../../../apps/client/terrain/generation/flight-window";

/** @param tile - Decoded payload. @param x - Local face X. @returns Actual ordinate, normal
 * and colour bytes sorted by Z. A shared sampler alone would not certify the transferred mesh. */
function edge(tile: LandscapeTile, x: number) {
  const out: number[][] = [];
  for (let i = 0; i < tile.positions.length / 3; i++) {
    if (tile.positions[i * 3] !== x) continue;
    out.push([
      Number(tile.positions[i * 3 + 2]),
      Number(tile.positions[i * 3 + 1]),
      ...tile.normals.slice(i * 3, i * 3 + 3),
      ...tile.colors.slice(i * 4, i * 4 + 4),
    ]);
  }
  return out.sort((a, b) => Number(a[0]) - Number(b[0]));
}

/** @param seed - Independent world root. @returns Real World.Generate/recovery and job factory. */
async function scene(seed: number) {
  const { journal } = await createTerrainRegion(parseWorldSeed(seed));
  const source = await readTerrainRegion(journal);
  const landscape = await prepareFlightLandscape(source);
  const telemetry = new Telemetry("test.terrain.flight", false),
    root = telemetry.start("test.flight");
  const job = (cell: SurfaceCell): LandscapeWork => ({
    kind: "terrain.landscape",
    version: 1,
    cell,
    seed: source.seed,
    catalog: source.catalog,
    pin: source.pin,
    recipe: landscape.recipe,
    trace: telemetry.inject(root),
  });
  const run = (input: LandscapeWork, signal = new AbortController().signal) =>
    runLandscapeWork(input, telemetry, signal);
  const materialize = async (cell: SurfaceCell) => {
    const request = job(cell);
    expect(isLandscapeWork(request)).toBe(true);
    const { output, transfer } = await run(request);
    expect(transfer.reduce((n, b) => n + b.byteLength, 0)).toBeLessThan(flightCellBytes);
    const owned = structuredClone(output, { transfer });
    expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
    const tile = decodeLandscapeTile(owned, request);
    const expected = landscape.forest(cell)?.expected(cell);
    if (expected) decodeTreeTile(tile.forest, expected);
    else expect(tile.forest).toBeNull();
    return tile;
  };
  return {
    job,
    run,
    materialize,
    telemetry,
    journal,
    close: async () => {
      telemetry.finish(root, "ok");
      await telemetry.shutdown();
    },
  };
}

describe("signed flight worker projection", () => {
  it("preserves the original bank, water and vegetation without widening the survey or contact grants", async () => {
    const { job, materialize, telemetry, journal, close } = await scene(41017);
    try {
      const east = { x: 1, z: 0 };
      const base = job(east);
      const { output } = await runTerrainWork(
        { ...base, kind: "terrain.tile", detail: 16, resource: "scenery-v1" },
        telemetry,
        new AbortController().signal,
      );
      if (!("positions" in output) || output.lake?.kind !== "WaterMesh")
        throw Error("Expected real lake");
      const tile = await materialize(east);
      expect(tile.positions).toEqual(output.positions);
      expect(tile.normals).toEqual(output.normals);
      expect(tile.water?.positions).toEqual(output.lake.positions);
      expect(tile.forest).toEqual(output.forest);
      const next = { x: 2, z: 0 };
      expect(edge(tile, 64)).toHaveLength(65);
      expect(edge(tile, 64)).toEqual(edge(await materialize(next), 0));
      expect(
        isTerrainWork({ ...job(next), kind: "terrain.tile", detail: 8, resource: "contact-v1" }),
      ).toBe(false);
      expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
    } finally {
      await close();
    }
  });

  it("replays remote signed coordinates after intervening materializations and cache eviction", async () => {
    const a = await scene(97131);
    try {
      const west = { x: -178345672, z: 1267188 };
      const first = await a.materialize(west);
      const alt = await scene(42);
      try {
        expect((await alt.materialize(west)).positions).not.toEqual(first.positions);
      } finally {
        await alt.close();
      }
      const adjacent = await a.materialize({ x: west.x + 1, z: west.z });
      expect(edge(first, 64)).toHaveLength(65);
      expect(edge(first, 64)).toEqual(edge(adjacent, 0));
      expect(await a.materialize(west)).toEqual(first);
    } finally {
      await a.close();
    }
  });

  it("fences signal, recipe, malformed arrays, invalid owner and grid halo", async () => {
    const { job, run, close } = await scene(31);
    try {
      const input = job({ x: -9, z: 17 });
      for (const x of [NaN, Infinity, 0.2, 2 ** 31 - 1, -(2 ** 31)])
        expect(isLandscapeWork({ ...input, cell: { x, z: 1 } })).toBe(false);
      expect(isLandscapeWork({ ...input, seed: "7".repeat(65) })).toBe(false);
      await expect(run({ ...input, recipe: "0".repeat(64) })).rejects.toThrow();
      const abort = new AbortController();
      abort.abort();
      await expect(run(input, abort.signal)).rejects.toThrow();
      const { output } = await run(input);
      const stale = job({ x: -9, z: 18 });
      expect(() => decodeLandscapeTile(output, stale)).toThrow();
      expect(() =>
        decodeLandscapeTile({ ...output, colors: new Float32Array(1) }, input),
      ).toThrow();
      expect(() =>
        decodeLandscapeTile(
          { ...output, water: { ...output.water, indices: new Uint16Array([1, 1, 1]) } },
          input,
        ),
      ).toThrow();
      const p = new Float32Array(output.positions.length + 2).subarray(2);
      p.set(output.positions);
      expect(() => decodeLandscapeTile({ ...output, positions: p }, input)).toThrow();
    } finally {
      await close();
    }
  });
});
