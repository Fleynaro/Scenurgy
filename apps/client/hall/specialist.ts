import { canonicalHash } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import {
  buildHallShell,
  buildHallStair,
  verifyHallShell,
  verifyHallStair,
} from "@scenurgy/settlement-pack";
import { buildHallApron } from "./apron";
import { hallAnchor, hallBounds, installedHall } from "./design";
import { verifyHallRoute } from "./route";
import type { HallMeasurements } from "./requirements";
import { sealHallLayer } from "./witness";
import type { HallMeshLayer } from "./witness";

export type HallObserver = (phase: string) => Pick<OperationObservation, "finish">;
export type HallSurvey = (
  seed: WorldSeed,
  signal: AbortSignal,
  observe?: HallObserver,
) => Promise<HallMeasurements | undefined>;

/** Keep third-party telemetry outside the geometry transaction.
 * @param observe - Optional traced child factory.
 * @param phase - Fixed operation name.
 * @returns An aggregate span, or no span if diagnostics are disabled or unavailable. */
function observeSafely(observe: HallObserver | undefined, phase: string) {
  try {
    return observe?.(phase);
  } catch {
    return undefined;
  }
}

/** @param mesh - Bounded source layer from one of the installed providers.
 * @returns Whether every actual vertex is inside the admitted 3D scope. Testing positions
 * rather than recipe AABBs prevents an eave or collision patch from escaping its reservation. */
function insideScope(mesh: HallMeshLayer): boolean {
  const { min, max } = hallBounds;
  for (const buffer of [mesh.geometry.positions, mesh.collision.positions]) {
    if (!buffer.length || buffer.length % 3) return false;
    for (let i = 0; i < buffer.length; i += 3) {
      const x = buffer[i],
        y = buffer[i + 1],
        z = buffer[i + 2];
      if (
        x === undefined ||
        y === undefined ||
        z === undefined ||
        !(x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2])
      )
        return false;
    }
  }
  return true;
}

/** Static evidence for a ground-level approach, real lifted steps, both floors and the actual hole
 * above the staircase. This does not start a scene, install a controller, or publish any events.
 * @param seed - Captured World identity seed. The reference dimensional profile is fixed, but
 * evidence for a different seed may not prove this snapshot.
 * @param signal - Abort before CPU work or when returning from asynchronous evidence hashing.
 * @param observe - Optional OpenTelemetry aggregate tracing. Fences exporter errors.
 * @returns Independent render, contact and route evidence or undefined when any provider fails. */
export async function constructHall(seed: WorldSeed, signal: AbortSignal, observe?: HallObserver) {
  signal.throwIfAborted();
  const span = observeSafely(observe, "generation.hall.reconstruct"),
    options = observe ? { observe } : {};
  let reason = "Unproven";
  let counts: Readonly<Record<string, number>> = {};
  try {
    const anchor = hallAnchor,
      shell = buildHallShell(anchor, options),
      stair = buildHallStair(anchor, options),
      exterior = buildHallApron(anchor);
    // Aggregate once per build; never make per-triangle telemetry an allocation dependency.
    counts = {
      "scenurgy.hall.shell_triangles": shell.geometry.indices.length / 3,
      "scenurgy.hall.stair_triangles": stair.geometry.indices.length / 3,
      "scenurgy.hall.apron_triangles": exterior.geometry.indices.length / 3,
    };
    const shellProof = verifyHallShell(anchor, shell, options),
      stairProof = verifyHallStair(anchor, stair, options);
    if (
      shellProof.kind !== "Verified" ||
      stairProof.kind !== "Verified" ||
      ![shell, stair, exterior].every(insideScope) ||
      shellProof.levels !== 2 ||
      shellProof.storeyRiseMm !== stairProof.totalRiseMm
    ) {
      reason = "InvalidConstruction";
      return undefined;
    }
    const route = verifyHallRoute({ anchor, shell, stair, exterior }, signal, observe);
    if (route.kind !== "Verified") {
      reason = route.reason;
      return undefined;
    }
    const { artifactDigest } = await installedHall();
    // Keep the durable journal small. Cold projection must independently rebuild and reprove
    // instead of loading mutable worker or GPU buffers from historical execution.
    const [shellPin, stairPin, apronPin] = await Promise.all([
      sealHallLayer(shell),
      sealHallLayer(stair),
      sealHallLayer(exterior),
    ]);
    signal.throwIfAborted();
    const witness = await canonicalHash({
      edition: artifactDigest,
      seed,
      anchor,
      shellProof,
      stairProof,
      route,
      shell: shellPin,
      stair: stairPin,
      exterior: apronPin,
    });
    signal.throwIfAborted();
    reason = "Verified";
    return { anchor, shell, stair, exterior, route, witness };
  } finally {
    try {
      span?.finish(
        signal.aborted ? "cancelled" : reason === "Verified" ? "ok" : "error",
        reason,
        counts,
      );
    } catch {
      /* No exporter can make a valid construction fail. */
    }
  }
}

/** Transfer only fixed numeric values and a digest to search; no worker owns World publication. */
export const surveyHall: HallSurvey = async (seed, signal, observe) => {
  const result = await constructHall(seed, signal, observe);
  return result
    ? {
        witness: result.witness,
        clearWidthM: result.route.clearWidthM,
        headroomM: result.route.headroomM,
      }
    : undefined;
};
