import { staticFloorSupportQuery } from "@scenurgy/asset-sdk";
import type { FloorEvidence, ProviderInput, ProviderRead } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import type { QualifiedSymbol } from "@scenurgy/contracts";

type LocalFloorJob = Pick<
  ProviderInput<unknown>,
  "catalog" | "seed" | "token" | "feature" | "frame" | "scope"
>;

/**
 * Bind a granted plane to a recipe at this exact durable owner, in this exact
 * room. The recipe rechecks its dependency signature on the final-pose probe
 * and cold recovery. Volatile timeline/revision/job identifiers cannot replace
 * owner evidence; they fence each lease separately and are not recipe content.
 * @param job - Authoritative bounded recipe input, also available on recovery.
 * @param provider - Exact selected provider in the locked catalog.
 * @param outputType - Exact authorized output, not a type alias.
 * @param floor - Complete immutable observation from the host, never from a provider.
 * @returns Durable projection digest, or no trusted whole-room observation.
 */
export function floorSupportFingerprint(
  { catalog, seed, token, feature, frame, scope }: LocalFloorJob,
  provider: QualifiedSymbol,
  outputType: QualifiedSymbol,
  floor: FloorEvidence | undefined,
): Promise<string> | undefined {
  if (
    !floor ||
    token.session !== feature ||
    floor.frame !== frame ||
    !Number.isFinite(floor.height) ||
    !(scope.min[1] <= floor.height && floor.height < scope.max[1]) ||
    floor.min[0] !== scope.min[0] ||
    floor.min[1] !== scope.min[2] ||
    floor.max[0] !== scope.max[0] ||
    floor.max[1] !== scope.max[2] ||
    !(floor.min[0] < floor.max[0] && floor.min[1] < floor.max[1])
  )
    return undefined;
  return canonicalHash([
    staticFloorSupportQuery.contract,
    catalog,
    token.world,
    seed,
    feature,
    provider,
    outputType,
    frame,
    scope,
    floor,
  ]);
}

/**
 * @param requests - Provider asks for exactly the granted whole-room observation.
 * @param floor - Detached plane whose scope and fingerprint the host already checked.
 * @returns Complete versioned read or no authority; arbitrary arguments are not interpreted.
 */
export function readStaticFloorSupport(
  requests: unknown,
  floor: FloorEvidence,
): ProviderRead | undefined {
  if (!Array.isArray(requests) || requests.length !== 1) return undefined;
  const entry: unknown = requests[0];
  const { key, contract, request } = staticFloorSupportQuery;
  if (
    typeof entry !== "object" ||
    entry === null ||
    Object.keys(entry).length !== 3 ||
    !("key" in entry && entry.key === key) ||
    !("contract" in entry && entry.contract === contract) ||
    !("request" in entry && entry.request === request)
  )
    return undefined;
  const { frame, height, min, max } = floor;
  return { key, contract, coverage: "complete", value: { frame, height, min, max } };
}
