import { canonicalHash } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import { buildCrossingDeck, verifyCrossingDeck } from "@scenurgy/settlement-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import { sealMeshLayer, sealNumericMeshBuffer } from "../spatial/mesh-witness";
import { crossingClaimBounds, installedCrossing } from "./design";
import { verifyCrossingRoute } from "./route";
import { constructCrossingSite, crossingSiteProfile } from "./site";
import type { CrossingMeasurements } from "./requirements";

export type CrossingObserver = (operation: string) => Pick<OperationObservation, "finish">;
export type CrossingSurvey = (
  seed: WorldSeed,
  signal: AbortSignal,
  observe?: CrossingObserver,
) => Promise<CrossingMeasurements | undefined>;

/** Protect the published corridor with bounds of actual materialization, not a nominal route.
 * @param mesh - A bounded XYZ position stream, independently validated by the provider.
 * @returns True iff every projected vertex fits the exact authorized XZ reservation.
 * Land and river are contextual entities, not obstacles claiming the whole reserved corridor. */
function insideCorridor(mesh: Float32Array): boolean {
  if (!mesh.length || mesh.length % 3 || mesh.length > 40_000) return false;
  const { min, max } = crossingClaimBounds;
  for (let i = 0; i < mesh.length; i += 3) {
    const x = mesh[i],
      z = mesh[i + 2];
    if (
      x === undefined ||
      z === undefined ||
      !(min[0] <= x && x <= max[0] && min[1] <= z && z <= max[1])
    )
      return false;
  }
  return true;
}

/** Independently materialize the complete site, verify both ends on the actual supporting
 * surface, then seal all render/collision layers into bounded content evidence.
 * @param seed - Captured World seed, not an advisory worker seed.
 * @param signal - Fences specialist work and completion after asynchronous hashing.
 * @param observe - Optional child span factory. It cannot veto successful geometry.
 * @returns Verified geometry and measured route, or bounded missing evidence. */
export async function constructCrossing(
  seed: WorldSeed,
  signal: AbortSignal,
  observe?: CrossingObserver,
) {
  signal.throwIfAborted();
  let span: ReturnType<CrossingObserver> | undefined;
  try {
    span = observe?.("generation.crossing.reconstruct");
  } catch {
    /* Diagnostics only. */
  }
  let reason = "IncompleteContext",
    counts: Readonly<Record<string, number>> = {};
  try {
    const site = await constructCrossingSite(seed, signal, observe);
    if (site.kind !== "Measured") {
      reason = site.kind;
      return undefined;
    }
    signal.throwIfAborted();
    const anchor = {
      frame: site.tile.frame,
      westMm: crossingSiteProfile.westMm,
      floorMm: site.deckMm,
      centerZmm: crossingSiteProfile.centerZmm,
    };
    const options = observe ? { observe } : {};
    const deck = buildCrossingDeck(anchor, options),
      deckProof = verifyCrossingDeck(anchor, deck, options);
    if (
      deckProof.kind !== "Verified" ||
      ![deck, site.west, site.east].every(
        (s) => insideCorridor(s.geometry.positions) && insideCorridor(s.collision.positions),
      )
    ) {
      reason = "InvalidDeck";
      return undefined;
    }
    const route = verifyCrossingRoute(
      { anchor, west: site.west, deck, east: site.east, wet: site.wet, water: site.water },
      signal,
      observe,
    );
    if (route.kind !== "Verified") {
      reason = route.reason;
      return undefined;
    }
    counts = {
      "scenurgy.crossing.bridge_triangles": deck.geometry.indices.length / 3,
      "scenurgy.crossing.street_triangles":
        (site.west.geometry.indices.length + site.east.geometry.indices.length) / 3,
      "scenurgy.crossing.span_m": route.spanM,
    };
    const { artifactDigest } = await installedCrossing();
    const land = site.tile.geometry,
      river = site.water;
    const [
      deckPin,
      westPin,
      eastPin,
      landPos,
      landNormal,
      landIndex,
      riverPos,
      riverNormal,
      riverIndex,
    ] = await Promise.all([
      sealMeshLayer(deck),
      sealMeshLayer(site.west),
      sealMeshLayer(site.east),
      sealNumericMeshBuffer(land.positions),
      sealNumericMeshBuffer(land.normals),
      sealNumericMeshBuffer(land.indices),
      sealNumericMeshBuffer(river.positions),
      sealNumericMeshBuffer(river.normals),
      sealNumericMeshBuffer(river.indices),
    ]);
    signal.throwIfAborted();
    const witness = await canonicalHash({
      version: "crossing-verified-le/v1",
      edition: artifactDigest,
      seed,
      anchor,
      route,
      deckProof,
      land: [landPos, landNormal, landIndex],
      river: [riverPos, riverNormal, riverIndex],
      upstream: site.tile.samplerDigest,
      wet: site.wet,
      bearings: site.bearings,
      deck: deckPin,
      west: westPin,
      east: eastPin,
    });
    signal.throwIfAborted();
    reason = "Verified";
    return { site, deck, route, witness };
  } finally {
    try {
      span?.finish(
        signal.aborted ? "cancelled" : reason === "Verified" ? "ok" : "error",
        reason,
        counts,
      );
    } catch {
      /* Ignore observer failures after measuring the actual route. */
    }
  }
}

/** Reduce worker transport to three values. F11 and cold recovery use fresh geometry. */
export const surveyCrossing: CrossingSurvey = async (seed, signal, observe) => {
  const built = await constructCrossing(seed, signal, observe);
  return built
    ? {
        witness: built.witness,
        clearWidthM: built.route.clearWidthM,
        headroomM: built.route.headroomM,
      }
    : undefined;
};
