import { expect } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { prepareCanopy } from "@scenurgy/nature-pack/landscape";
import type { TreeSpecies, TreeDetail } from "@scenurgy/nature-pack/landscape";
import {
  createTerrainRegion,
  readTerrainRegion,
} from "../../../apps/client/terrain/terrain-region";
import {
  prepareFlightLandscape,
  runLandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-work";
import { decodeLandscapeTile } from "../../../apps/client/terrain/generation/landscape-wire";

/** @param seed - Parent seed. @returns Worker operations backed by actual
 * admitted World authorities; no test-only sampler, recipe or DTO. */
export async function landscapeFixture(seed = 41017) {
  const { journal } = await createTerrainRegion(parseWorldSeed(seed));
  const authority = await readTerrainRegion(journal);
  const { catalog, pin } = authority,
    land = await prepareFlightLandscape(authority);
  const telemetry = new Telemetry("test.forest", false),
    span = telemetry.start("test.worker");
  const source = {
    version: 1,
    catalog,
    pin,
    seed: authority.seed,
    trace: telemetry.inject(span),
  } as const;
  const signal = new AbortController().signal;
  const job = async (species: TreeSpecies, finest: TreeDetail) => {
    const recipe = await prepareCanopy(species, catalog);
    const input = {
      ...source,
      kind: "terrain.canopy",
      species,
      stock: recipe.digest,
      finest,
      recipe: land.canopyRecipe,
    } as const;
    return { recipe, input };
  };
  const tile = async (cell: SurfaceCell, recipe = land.canopyRecipe) => {
    const input = { ...source, kind: "terrain.landscape", cell, recipe } as const;
    const { output, transfer } = await runLandscapeWork(input, telemetry, signal);
    const reply = structuredClone(output, { transfer });
    expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
    return decodeLandscapeTile(reply, input, land.coverRecipe);
  };
  return {
    source,
    journal,
    authority,
    land,
    telemetry,
    signal,
    job,
    tile,
    async close() {
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    },
  };
}
