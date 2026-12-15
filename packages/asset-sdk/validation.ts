import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { checkConstruction } from "./check-construction";
import { checkGeometry } from "./check-geometry";
import type { GeometryReport } from "./check-geometry";
import { checkDigest, integer, invalid } from "./check-values";
import type { AssetBounds } from "./construction";
import type { BuiltAsset } from "./geometry";
import type { AssetRecipeRecord, PreparedAsset } from "./provider";

/** Coordinator-owned envelope for validating untrusted provider proposals. */
export interface AssetValidationOptions {
  /** Aggregate prepared records and geometry partitions. */ readonly maxRecords?: number;
  /** Host cap on measured geometry bytes including unique backing stores. */ readonly maxBytes?: number;
  /** Host cap on measured triangle count. */ readonly maxTriangles?: number;
  /** @param operation - Stable SDK span name. @returns Host's explicitly parented observation. */
  readonly observe?: (
    operation: "asset.validate.prepared" | "asset.validate.built",
  ) => Pick<OperationObservation, "finish">;
}

/** @param recipe - Candidate recipe pin. @param records - Bounded reference work. @returns Validated prepared indexes. */
function prepared(recipe: PreparedAsset, records: number) {
  parseSymbol(recipe.provider, "/provider");
  if (recipe.outputType !== undefined) parseSymbol(recipe.outputType, "/outputType");
  checkDigest(recipe.packageDigest, "/packageDigest");
  checkDigest(recipe.catalog, "/catalog");
  checkDigest(recipe.dependencyFingerprint, "/dependencyFingerprint");
  checkDigest(recipe.digest, "/digest");
  integer(recipe.recipeVersion, "/recipeVersion", 1);
  return checkConstruction(recipe.construction, records);
}

/**
 * Check durable preparation and all of its static references before using it
 * as proposed evidence. The host still verifies resource bytes and physical
 * support and retains only the actual accepted recipe.
 * @param recipe - Candidate provider recipe or a common envelope from storage.
 * @param options - Host controls and observability hooks.
 * @returns Original recipe with checked construction and native data preserved.
 * @throws ContractFault when the construction or bounded work are invalid.
 */
export function validatePreparedAsset(
  recipe: AssetRecipeRecord,
  options: AssetValidationOptions = {},
): PreparedAsset {
  // World retains a common envelope. The narrowed view is returned only
  // after the same structural check as a newly prepared recipe.
  const candidate = recipe as PreparedAsset;
  inspect(
    "asset.validate.prepared",
    options,
    () => {
      const records = options.maxRecords ?? 8192;
      integer(records, "/budget/records");
      try {
        return prepared(candidate, records);
      } catch (error) {
        // Malformed untyped saved tables may fail on a nested property read
        // before a field-level invariant has enough information for a path.
        if (error instanceof TypeError)
          invalid("/construction", "Invalid construction record shape");
        throw error;
      }
    },
    (result) => ({
      "scenurgy.asset.parts": result.parts.size,
      "scenurgy.asset.slots": result.slots.size,
      "scenurgy.asset.ports": result.ports.size,
    }),
  );
  return candidate;
}

/**
 * Check actual provider buffers against the immutable prepared recipe and
 * host budgets. Buffer validation is CPU work and does not activate meshes.
 * @param recipe - Authoritative prepared shape, identities and LOD contracts.
 * @param output - Worker result with typed transferable data for one level.
 * @param options - Resource limits and diagnostic adapter.
 * @returns Measured geometry and resource report.
 */
export function validateBuiltAsset(
  recipe: PreparedAsset,
  output: BuiltAsset,
  options: AssetValidationOptions = {},
): GeometryReport {
  return inspect(
    "asset.validate.built",
    options,
    () => {
      const limits = {
        records: options.maxRecords ?? 8192,
        bytes: options.maxBytes ?? 16 * 1024 * 1024,
        triangles: options.maxTriangles ?? 250000,
      };
      for (const [unit, value] of Object.entries(limits)) integer(value, "/budget/" + unit);
      const index = prepared(recipe, limits.records);
      if (![1].includes(output.schemaVersion) || output.recipe !== recipe.digest)
        invalid("/recipe", "Built output does not match prepared recipe");
      return measuredGeometry(recipe.construction, output, index, limits);
    },
    (report) => ({
      "scenurgy.asset.triangles": report.triangles,
      "scenurgy.asset.bytes": report.bytes,
      "scenurgy.asset.vertices": report.vertices,
    }),
  );
}

/**
 * Trusted in-process fixtures produce a single survey and its geometry together.
 * There is no saved record to install or re-hash. Never use this for recipes
 * received from another job: those still require validateBuiltAsset.
 * @param construction - Native fixture's own complete checked-detail survey.
 * @param output - Middle or far static geometry for that same survey.
 * @returns Measured resources after the same construction, partition, bounds
 * and per-tier checks and the standard preview budgets.
 */
export function validateStaticSurvey(
  construction: PreparedAsset["construction"],
  output: Pick<BuiltAsset, "geometry"> & { readonly level: 1 | 2 },
) {
  const limits = { records: 8192, bytes: 8 * 1024 * 1024, triangles: 50000 };
  const index = checkConstruction(construction, limits.records);
  const cap = construction.lods[output.level];
  if (!cap || cap.maxBytes > limits.bytes || cap.maxTriangles > limits.triangles)
    invalid("/level", "Static fixture exceeds the standard survey budget");
  return measuredGeometry(construction, output, index, limits);
}

/** Keep geometry validation identical for immediate surveys and sealed recipes. */
function measuredGeometry(
  construction: PreparedAsset["construction"],
  output: Pick<BuiltAsset, "geometry" | "level" | "rig">,
  index: ReturnType<typeof checkConstruction>,
  limits: Parameters<typeof checkGeometry>[3],
) {
  integer(output.level, "/level");
  const level = construction.lods[output.level];
  if (level === undefined) invalid("/level", "Unknown prepared level");
  const result = checkGeometry(output.geometry, level, index, limits, output.rig);
  const exact = output.level === 0 && construction.accuracy === "exact";
  if (result.bounds !== undefined) checkEmittedBounds(result.bounds, construction.bounds, exact);
  else if (exact)
    invalid("/geometry/bounds", "An exact reference envelope requires emitted geometry");
  return result;
}

/**
 * @param actual - Extrema measured from emitted vertex tuples.
 * @param expected - Prepared asset-local envelope.
 * @param exact - Whether the finest output must reach all envelope faces.
 */
function checkEmittedBounds(actual: AssetBounds, expected: AssetBounds, exact: boolean): void {
  for (const axis of [0, 1, 2] as const) {
    // Budget Float32 vertex quantization with a one-micrometre floor near
    // zero. The asset-local frame keeps large World translations out of this
    // precision check.
    const epsilon = Math.max(
      1e-6,
      Math.max(Math.abs(expected.min[axis]), Math.abs(expected.max[axis])) * 2 ** -23,
    );
    if (
      actual.min[axis] < expected.min[axis] - epsilon ||
      actual.max[axis] > expected.max[axis] + epsilon ||
      (exact &&
        (actual.min[axis] > expected.min[axis] + epsilon ||
          actual.max[axis] < expected.max[axis] - epsilon))
    )
      invalid("/geometry/bounds", "Emitted geometry does not match prepared bounds");
  }
}

/**
 * @param name - Stable trace operation name.
 * @param options - Host-selected telemetry.
 * @param check - Pure validator invoked exactly once.
 * @param counters - Bounded counters derived from the validated result.
 * @returns Exact validator report, preserving the original failure even if telemetry is unavailable.
 */
function inspect<T>(
  name: Parameters<NonNullable<AssetValidationOptions["observe"]>>[0],
  options: AssetValidationOptions,
  check: () => T,
  counters: (result: T) => Readonly<Record<string, number>>,
): T {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.(name);
  } catch {
    /* Observability must not determine validity. */
  }
  try {
    const result = check();
    try {
      if (span !== undefined) span.finish("ok", "Validated", counters(result));
    } catch {
      /* Keep the validation result. */
    }
    return result;
  } catch (error) {
    try {
      span?.finish("error", error instanceof ContractFault ? error.code : "InternalError");
    } catch {
      /* Keep the original fault. */
    }
    throw error;
  }
}
