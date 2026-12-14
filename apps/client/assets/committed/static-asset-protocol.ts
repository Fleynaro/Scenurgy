import { decodeAssetRecipeRecord } from "@scenurgy/asset-sdk";
import type {
  AssetRecipeRecord,
  ProviderData,
  ProviderInput,
  ProviderJobToken,
} from "@scenurgy/asset-sdk";
import {
  decodeStrictJson,
  defaultInputLimits,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { QualifiedSymbol, Vec2 } from "@scenurgy/contracts";
import type { PlacementEvidence, StaticPlacement } from "@scenurgy/generation";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../../compute/compute-protocol";
import {
  decodeWorkerManifests,
  logicalCount,
  logicalDigest,
  logicalFields,
  workerVec3,
} from "../../compute/logic/logic-input";
import type { LogicalManifest } from "../../compute/logic/logic-input";

/** One authorized, explicitly selected specialist trial. */
export interface StaticAssetInput {
  /** Namespaced asset type admitted under this catalog. */ readonly type: QualifiedSymbol;
  /** Trusted provider operation selected for this trial. */ readonly provider: QualifiedSymbol;
  /** Pinned semantic setting for registry eligibility. */ readonly setting: QualifiedSymbol;
  /** Original digest-pinned manifest bytes. */ readonly manifests: readonly LogicalManifest[];
  /** Previously committed recipe, present only on a cold measurement job. */ readonly retained?: AssetRecipeRecord;
  /** Host grants this one versioned read of its exact whole-room plane; default absent. */
  readonly readFloor?: true;
  /** Current immutable specialist input and job fence. */ readonly operation: ProviderInput<ProviderData>;
  /** External support observations and resolved pose. Scope comes from the same provider input. */
  readonly placement: Omit<StaticPlacement, "scope" | "frame">;
}

/** Versioned task envelope. Ownership of the packet passes to the executing worker. */
export interface StaticAssetWork {
  /** Dispatch discriminator. */ readonly kind: "asset.static";
  /** Exact wire version. */ readonly version: 1;
  /** Explicit W3C parent context. */ readonly trace: TraceCarrier;
  /** Bounded canonical UTF-8 input. */ readonly packet: ArrayBuffer;
}

/** Result for one candidate. Empty evidence and a rejected assignment remain distinct. */
export type StaticAssetResult =
  | {
      readonly kind: "Witness";
      /** Full digest-pinned recipe for the authoritative World proposal. */ readonly recipe: AssetRecipeRecord;
      /** Worker-measured reference geometry evidence at the exact placement. */
      readonly placement: Extract<PlacementEvidence, { kind: "Witness" }>;
    }
  | Exclude<PlacementEvidence, { kind: "Witness" }>
  | { readonly kind: "Unknown"; readonly reason: "Unsupported" };

/** Positive and negative evidence bound to the request and trace. */
export interface StaticAssetReply {
  /** Result selector. */ readonly kind: "asset.static.result";
  /** Exact supported wire version. */ readonly version: 1;
  /** Canonical digest of the entire detached proposal and context. */ readonly requestHash: string;
  /** Trace identifier checked by the receiving realm. */ readonly traceId: string;
  /** Terminal evidence from the selected trial. */ readonly result: StaticAssetResult;
}

/** Maximum owned CPU geometry bytes for one checked Worker trial. */
export const staticAssetGeometryLimit = 4 * 1024 * 1024;

/** @param value - Unknown worker input. @returns Whether the worker owns a supported bounded static asset task. */
export function isStaticAssetWork(value: unknown): value is StaticAssetWork {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "asset.static" &&
    "version" in value &&
    value.version === 1 &&
    "trace" in value &&
    isWorkerTrace(value.trace) &&
    "packet" in value &&
    value.packet instanceof ArrayBuffer &&
    value.packet.byteLength > 0 &&
    value.packet.byteLength <= defaultInputLimits.maxBytes
  );
}

/** @param input - Raw job token fields. @returns The exact worker session and attempt fence. */
export function decodeProviderJobToken(input: unknown): ProviderJobToken {
  const row = logicalFields(input, [
    "world",
    "timeline",
    "revision",
    "writerEpoch",
    "session",
    "branch",
    "job",
  ]);
  return {
    world: parseDurableId(row.world, "/token/world"),
    timeline: parseDurableId(row.timeline, "/token/timeline"),
    revision: logicalCount(row.revision),
    writerEpoch: logicalCount(row.writerEpoch),
    session: parseDurableId(row.session, "/token/session"),
    branch: parseLocalId(row.branch, "/token/branch"),
    job: parseLocalId(row.job, "/token/job"),
  };
}

/** @param raw - Raw XZ pair. @returns Finite metre coordinates. */
function xz(raw: unknown): Vec2 {
  if (!Array.isArray(raw) || raw.length !== 2)
    throw new RangeError("Expected finite XZ coordinates");
  const [x, z] = raw as readonly unknown[];
  if (typeof x !== "number" || typeof z !== "number" || !Number.isFinite(x) || !Number.isFinite(z))
    throw new RangeError("Expected finite XZ coordinates");
  return [x, z];
}

/**
 * Check the private compute protocol, including the geometry budget. The
 * provider's codec still owns its exact authorized parameter domains.
 * @param packet - Static trial input owned by the worker realm.
 * @returns Detached canonical input scoped to one provider operation.
 */
export function decodeStaticAssetInput(packet: ArrayBuffer): StaticAssetInput {
  const row = logicalFields(
    decodeStrictJson(new TextDecoder("utf-8", { fatal: true }).decode(packet)),
    ["type", "provider", "setting", "manifests", "operation", "placement"],
    ["retained", "readFloor"],
  );
  if (row.readFloor !== undefined && row.readFloor !== true)
    throw new RangeError("Invalid static floor read grant");
  const op = logicalFields(row.operation, [
    "params",
    "frame",
    "scope",
    "reads",
    "dependencyFingerprint",
    "catalog",
    "seed",
    "feature",
    "token",
    "budget",
  ]);
  const scope = logicalFields(op.scope, ["min", "max"]);
  const budget = logicalFields(op.budget, ["bytes", "triangles", "work"]);
  const bytes = logicalCount(budget.bytes);
  if (bytes > staticAssetGeometryLimit)
    throw new RangeError("Static asset geometry allowance exceeded");
  if (
    !Array.isArray(op.reads) ||
    op.reads.length > 128 ||
    typeof op.feature !== "string" ||
    op.feature.length > 256
  )
    throw new RangeError("Invalid static asset input scope");
  const poseFields = logicalFields(row.placement, ["pose"], ["floor", "samples"]);
  const samples = poseFields.samples;
  if (samples !== undefined && (!Array.isArray(samples) || samples.length > 128))
    throw RangeError("Invalid static sample count");
  const pose = logicalFields(poseFields.pose, ["position", "rotation"]);
  if (!Array.isArray(pose.rotation) || pose.rotation.length !== 4)
    throw new RangeError("Invalid static asset rotation");
  const [x, y, z, w] = pose.rotation as readonly unknown[];
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof z !== "number" ||
    typeof w !== "number"
  )
    throw new RangeError("Invalid static asset rotation");
  const floor = poseFields.floor === undefined ? undefined : floorEvidence(poseFields.floor);
  // The strict parser admits only recursively JSON data. These two assertions
  // expose that invariant across the generic record reader. Provider-native
  // constraints are still decoded by the selected operation.
  const reads = op.reads.map((entry: unknown) => {
    const read = logicalFields(entry, ["key", "contract", "coverage", "value"]);
    if (
      typeof read.key !== "string" ||
      (read.coverage !== "complete" && read.coverage !== "incomplete")
    )
      throw new RangeError("Invalid provider read");
    return {
      key: read.key,
      contract: parseSymbol(read.contract, "/reads/contract"),
      coverage: read.coverage,
      value: read.value as ProviderData,
    } as const;
  });
  const retained =
    row.retained === undefined ? undefined : decodeAssetRecipeRecord(row.retained, "/retained");
  if (
    retained &&
    (retained.provider !== row.provider ||
      retained.dependencyFingerprint !== op.dependencyFingerprint ||
      retained.catalog !== op.catalog)
  )
    throw new RangeError("Retained construction pins do not match the trial");
  return {
    ...(retained && { retained }),
    ...(row.readFloor === true && { readFloor: true }),
    type: parseSymbol(row.type, "/type"),
    provider: parseSymbol(row.provider, "/provider"),
    setting: parseSymbol(row.setting, "/setting"),
    manifests: decodeWorkerManifests(row.manifests),
    operation: {
      params: op.params as ProviderData,
      frame: parseDurableId(op.frame, "/frame"),
      scope: { min: workerVec3(scope.min), max: workerVec3(scope.max) },
      dependencyFingerprint: logicalDigest(op.dependencyFingerprint),
      catalog: logicalDigest(op.catalog),
      seed: parseWorldSeed(op.seed),
      feature: op.feature,
      reads,
      token: decodeProviderJobToken(op.token),
      budget: { bytes, triangles: logicalCount(budget.triangles), work: logicalCount(budget.work) },
    },
    placement: {
      pose: { position: workerVec3(pose.position), rotation: [x, y, z, w] },
      ...(floor === undefined ? {} : { floor }),
      ...(samples && {
        samples: samples.map((raw: unknown) => {
          const entry = logicalFields(raw, ["part", "point"], ["solidTop"]);
          if (entry.solidTop !== undefined && entry.solidTop !== true)
            throw new RangeError("Invalid static solid top sample");
          return {
            part: parseLocalId(entry.part, "/samples/part"),
            point: workerVec3(entry.point),
            ...(entry.solidTop === true && { solidTop: true as const }),
          };
        }),
      }),
    },
  };
}

/** @param raw - Bounded checked floor record from the host. @returns The exact finite observation. */
function floorEvidence(raw: unknown) {
  const { frame, height, min, max } = logicalFields(raw, ["frame", "height", "min", "max"]);
  if (typeof height !== "number" || !Number.isFinite(height))
    throw new RangeError("Expected finite floor height");
  return { frame: parseDurableId(frame, "/floor/frame"), height, min: xz(min), max: xz(max) };
}

/**
 * Decode the output envelope before it can reach the World writer. Only
 * accepted variants remain representable. Verify the pin again at commit.
 * @param raw - Detached worker result.
 * @param expectedHash - Canonical hash of the full prepared trial input.
 * @param traceId - Trace actually injected at dispatch.
 * @returns Correlated recipe and measured evidence or a structured non-witness.
 */
export function decodeStaticAssetReply(
  raw: unknown,
  expectedHash: string,
  traceId: string,
): StaticAssetResult {
  const reply = logicalFields(raw, ["kind", "version", "requestHash", "traceId", "result"]);
  if (
    reply.kind !== "asset.static.result" ||
    reply.version !== 1 ||
    reply.requestHash !== expectedHash ||
    reply.traceId !== traceId
  )
    throw new RangeError("Static asset reply correlation mismatch");
  const tag = logicalFields(reply.result, ["kind"], ["recipe", "placement", "reason"]);
  if (tag.kind === "Witness") {
    const value = logicalFields(reply.result, ["kind", "recipe", "placement"]);
    const placement = logicalFields(
      value.placement,
      ["kind", "bounds", "contacts"],
      ["sampled", "unobservedSamples"],
    );
    const sampled = placement.sampled;
    if (
      sampled !== undefined &&
      (!Array.isArray(sampled) ||
        sampled.length > 128 ||
        sampled.some((v) => typeof v !== "boolean"))
    )
      throw RangeError("Invalid static surface observations");
    const rawMissing = placement.unobservedSamples;
    let unobservedSamples: number[] | undefined;
    if (rawMissing !== undefined) {
      if (
        !Array.isArray(sampled) ||
        !Array.isArray(rawMissing) ||
        rawMissing.length > sampled.length
      )
        throw new RangeError("Invalid unobserved static sample indices");
      unobservedSamples = rawMissing.map(logicalCount);
      if (
        unobservedSamples.some((index) => sampled[index] !== false) ||
        new Set(unobservedSamples).size !== unobservedSamples.length
      )
        throw new RangeError("Invalid unobserved static sample indices");
    }
    const bounds = logicalFields(placement.bounds, ["min", "max"]);
    if (
      placement.kind !== "Witness" ||
      !Array.isArray(placement.contacts) ||
      placement.contacts.length > 8192
    )
      throw new RangeError("Invalid placement witness");
    return {
      kind: "Witness",
      recipe: decodeAssetRecipeRecord(value.recipe),
      placement: {
        kind: "Witness",
        bounds: { min: workerVec3(bounds.min), max: workerVec3(bounds.max) },
        ...(sampled && { sampled }),
        ...(unobservedSamples && { unobservedSamples }),
        contacts: placement.contacts.map((contact: unknown) =>
          parseLocalId(contact, "/placement/contacts"),
        ),
      },
    };
  }
  const { kind, reason } = logicalFields(reply.result, ["kind", "reason"]);
  if (
    kind === "Unknown" &&
    (reason === "Unsupported" || reason === "BudgetExceeded" || reason === "IncompleteContext")
  )
    return { kind, reason };
  if (
    kind === "RejectedAssignment" &&
    (reason === "OutsideScope" || reason === "FloorPenetration" || reason === "MissingContact")
  )
    return { kind, reason };
  throw new RangeError("Invalid static asset outcome");
}
