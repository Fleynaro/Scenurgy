import { canonicalHash } from "@scenurgy/contracts";
import { TerrainTileBuilder, terrainMeshVersion } from "@scenurgy/nature-pack";
import type { VegetationExclusion } from "@scenurgy/nature-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import { terrainDomain, terrainSampler } from "@scenurgy/nature-pack/elevation/terrain-design";
import {
  composeTerrainWater,
  planTerrainWater,
  terrainWaterExclusion,
} from "../physics/terrain-water-profile";
import { prepareTerrainVegetation } from "../rendering/terrain-vegetation";
import type { TerrainVegetationProjection, TerrainVegetationSource } from "../rendering/terrain-vegetation";

type Observe = (name: "client.terrain.ecology") => Pick<OperationObservation, "finish">;
type Projection = TerrainVegetationProjection | undefined;
type Scheduler = () => Promise<void>;
// A real task boundary lets input and retirement messages run, unlike an already resolved promise.
const nextTask: Scheduler = () => new Promise((resolve) => setTimeout(resolve, 0));
const details = [8, 16] as const;

/**
 * Holds at most one source and its in-flight promise per realm. Replacing a
 * source retires unfinished work before another fixed-cost bank task starts.
 * No cache entry holds water geometry, rendered meshes, diagnostics or a World.
 * @param yieldTask - Cooperative scheduler; the default yields to browser input.
 * @returns A loader that can independently reconstruct host and worker pins.
 */
export function createUplandEcologyCache(yieldTask: Scheduler = nextTask) {
  let current:
    | {
        readonly source: TerrainVegetationSource;
        readonly controller: AbortController;
        readonly work: Promise<Projection>;
      }
    | undefined;
  return (input: TerrainVegetationSource, observe?: Observe): Promise<Projection> => {
    const { seed, catalog, pin } = input;
    if (
      current?.source.seed === seed &&
      current.source.catalog === catalog &&
      current.source.pin === pin
    )
      return current.work;
    current?.controller.abort();
    const source = { seed, catalog, pin },
      controller = new AbortController();
    const work = prepare(source, controller.signal, yieldTask, observe);
    current = { source, controller, work };
    // Rejections are not negative coverage. A retired request finishing late
    // must never evict its replacement.
    void work.catch(() => {
      if (current?.controller === controller) current = undefined;
    });
    return work;
  };
}

/** Production singleton, independently owned by host and worker module realms. */
export const prepareUplandEcology = createUplandEcologyCache();

async function prepare(
  source: TerrainVegetationSource,
  signal: AbortSignal,
  yieldTask: Scheduler,
  observe?: Observe,
): Promise<Projection> {
  const retired = (): boolean => signal.aborted;
  let span: ReturnType<Observe> | undefined;
  try {
    span = observe?.("client.terrain.ecology");
  } catch {
    /* Diagnostics cannot deny coverage. */
  }
  let reason = "Failed",
    banks = 0;
  try {
    // Changing the committed bounds must force a source change here, rather
    // than silently extending the mask or taking on unbounded preparation.
    const domain = terrainDomain() satisfies {
      min: { x: -1; z: 0 };
      maxExclusive: { x: 2; z: 1 };
    };
    const sampler = await terrainSampler(source.seed, source.catalog, source.pin);
    await yieldTask();
    if (retired()) return undefined;
    const plan = planTerrainWater(sampler);
    if (plan.kind === "Unknown" || plan.kind === "BudgetExceeded") {
      reason = plan.kind;
      return undefined;
    }
    // The design admits a single owner. Its negative read covers every other
    // cell at both LODs, without ever building their banks.
    const exclusions: VegetationExclusion[] = [];
    const receipts: {
      detail: (typeof details)[number];
      result: string;
      bounds?: VegetationExclusion;
    }[] = [];
    if (plan.kind === "Planned") {
      const builder = new TerrainTileBuilder(sampler);
      for (const detail of details) {
        await yieldTask();
        if (retired()) return undefined;
        const tile = builder.build(plan.owner, detail, {
          maxOutputBytes: 64 * 1024,
          maxBandEvaluations: 20000,
        });
        banks++;
        if (!(tile.geometry.indices instanceof Uint16Array)) {
          reason = "UnsupportedBank";
          return undefined;
        }
        const water = composeTerrainWater(sampler, {
          cell: tile.cell,
          frame: tile.frame,
          samplerDigest: tile.samplerDigest,
          positions: tile.geometry.positions,
          indices: tile.geometry.indices,
        });
        if (water.kind === "Unknown" || water.kind === "BudgetExceeded") {
          reason = water.kind;
          return undefined;
        }
        if (water.kind === "NoLocalLake") {
          receipts.push({ detail, result: water.reason });
          continue;
        }
        const bounds = terrainWaterExclusion(water);
        if (!bounds) {
          reason = "MissingBounds";
          return undefined;
        }
        exclusions.push(bounds);
        receipts.push({ detail, result: "ClosedMesh", bounds });
      }
    }
    // This pin identifies conservative display evidence; it does not attest to
    // exact water bytes or grant physical wet/dry or traversal readiness.
    const sourceDigest = await canonicalHash([
      "client:upland-ecology/v1",
      terrainMeshVersion,
      source,
      domain,
      details,
      plan,
      receipts,
    ]);
    if (retired()) return undefined;
    const result = await prepareTerrainVegetation(source, {
      kind: "Complete",
      reliefPin: source.pin,
      sourceDigest,
      exclusions,
    });
    reason = result ? "Prepared" : "Unknown";
    return retired() ? undefined : result;
  } finally {
    try {
      span?.finish(
        retired() ? "cancelled" : reason === "Prepared" ? "ok" : "error",
        retired() ? "Superseded" : reason,
        { "scenurgy.ecology.banks": banks },
      );
    } catch {
      /* A broken exporter must not affect the projection. */
    }
  }
}
