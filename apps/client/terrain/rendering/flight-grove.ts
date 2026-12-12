import { prepareCanopy } from "@scenurgy/nature-pack/landscape";
import type { TreeSpecies } from "@scenurgy/nature-pack/landscape";
import type { TraceCarrier, OperationObservation } from "@scenurgy/telemetry";
import type { ComputePool } from "../../compute/compute-pool";
import type { TerrainAuthority } from "../terrain-region";
import type { FlightLandscape } from "../generation/landscape-work";
import { decodeCanopy, stockBudget } from "../generation/stock-work";
import { readGrowth } from "../generation/canopy-climate";
import type { CanopyWork } from "../generation/stock-wire";
import type { LandscapeResources } from "./landscape-lease";
import { canopyPool } from "./canopy-lease";
import type { VegetationTile } from "@scenurgy/nature-pack";

export type CanopyQuality = "compact" | "full";
export interface StockHost extends Pick<LandscapeResources, "scene" | "paint"> {
  observe(name: string): OperationObservation;
  readonly source: TerrainAuthority;
  readonly landscape: FlightLandscape;
  readonly trace: TraceCarrier;
  readonly compute: Pick<ComputePool, "submit">;
}

/** @param host - Parent authority and existing shared compute port.
 * @param quality - Local presentation allowance, not procedural identity.
 * @returns A per-flight stock pool. Single-flight tile loading serialises
 * stock acquisition. Bounds do not increase with world extent or trip time. */
export function flightGrove(host: StockHost, quality: CanopyQuality) {
  const finest = quality === "compact" ? 2 : 0;
  const pool = canopyPool(host.scene, finest);
  const { seed, pin, catalog } = host.source;
  const recipe = host.landscape.canopyRecipe;
  const load = async (species: TreeSpecies, signal: AbortSignal) => {
    if (pool.has(species)) return;
    signal.throwIfAborted();
    const prepared = await prepareCanopy(species, catalog);
    signal.throwIfAborted();
    const input: CanopyWork = {
      kind: "terrain.canopy",
      version: 1,
      seed,
      pin,
      catalog,
      recipe,
      trace: host.trace,
      species,
      stock: prepared.digest,
      finest,
    };
    const stock = await host.compute.submit({
      key: ["grove", recipe, prepared.digest, finest].join("/"),
      priority: 10,
      input,
      signal,
      reserveBytes: stockBudget(finest),
      decode: (value) => decodeCanopy(value, input, prepared),
      observe: () => host.observe("terrain.flight.stock.dispatch"),
    });
    await pool.install(stock, host.paint, signal);
  };
  return {
    ...pool,
    quality,
    retained: host.landscape.retained,
    /** @param forest - Independently pinned, cut-safe stand.
     * @param growth - Narrow climate tuples after cave exclusions.
     * @param signal - Request lifetime. @returns Detached local grouping. */
    async stage(forest: VegetationTile, growth: unknown, signal: AbortSignal) {
      const entries = readGrowth(growth, host.landscape.landscape, forest);
      for (const species of new Set(entries.map((e) => e.species))) await load(species, signal);
      return entries;
    },
  };
}
export type FlightGrove = ReturnType<typeof flightGrove>;
