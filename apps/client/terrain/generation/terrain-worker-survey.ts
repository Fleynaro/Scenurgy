import type { WorldSeed } from "@scenurgy/contracts";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../../compute/compute-pool";
import { installedTerrain } from "@scenurgy/nature-pack/elevation/terrain-design";
import { reliefDetail } from "@scenurgy/nature-pack/elevation/terrain-relief-specialist";
import type { TerrainSurvey } from "@scenurgy/nature-pack/elevation/terrain-relief-specialist";
import { decodeTerrainTile } from "./terrain-work";
import type { TerrainWork } from "./terrain-work";

/** @param pool - Shared bounded browser worker queue, not a new worker or independent scheduler.
 * @param seed - Already authorized World seed. The worker reconstructs the recipe and checks its pin.
 * @param telemetry - Parent-aware low-cardinality dispatch timing.
 * @param trace - Parent carrier for the browser worker's own construction span.
 * @returns A single-cell speculative measurement, which may be canceled and never owns a World writer.
 * Three sequential jobs are the largest request the reference execution allows; each reserves 128 KiB. */
export function terrainWorkerSurvey(
  pool: Pick<ComputePool, "submit"> & Partial<Pick<ComputePool, "submitDeferred">>,
  seed: WorldSeed,
  telemetry: Telemetry,
  trace: TraceCarrier,
): TerrainSurvey {
  return async (sampler, cell, signal) => {
    signal.throwIfAborted();
    const { catalog } = await installedTerrain();
    const input: TerrainWork = {
      kind: "terrain.tile",
      version: 1,
      catalog,
      seed,
      pin: sampler.digest,
      cell,
      detail: reliefDetail,
      trace,
    };
    // Do not ask for scenery, physics or residency just to certify a semantic terrain requirement.
    // Validate the full detached reply before computing extrema over its used indices.
    const budget = {
      key: "terrain/survey/" + String(cell.x) + "/" + String(cell.z),
      priority: 10,
      signal,
      reserveBytes: 128 * 1024,
    };
    const prepare = () => ({
      input,
      decode: (raw: unknown) => decodeTerrainTile(raw, input),
      observe: () => telemetry.observe("terrain.survey.dispatch", telemetry.extract(trace)),
    });
    // A previous view may have closed while its encoder still holds the
    // shared allowance. A lawful new generation waits for its one metadata
    // survey, rather than confusing transient capacity with failed evidence.
    const tile = await (pool.submitDeferred
      ? pool.submitDeferred({ ...budget, small: true, prepare })
      : pool.submit({ ...budget, ...prepare() }));
    signal.throwIfAborted();
    let lowM = Infinity,
      highM = -Infinity;
    for (const index of tile.indices) {
      const y = Number(tile.positions[index * 3 + 1]);
      lowM = Math.min(lowM, y);
      highM = Math.max(highM, y);
    }
    return { lowM, highM };
  };
}
