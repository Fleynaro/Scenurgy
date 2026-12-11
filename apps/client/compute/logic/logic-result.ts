import { canonicalJson, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { SearchRanking, SearchResult, SearchStats, TierScore } from "@scenurgy/solver";
import { logicalCount, logicalDigest, logicalFields } from "./logic-input";

/** Terminal transport result never carries a resumable continuation or World authority. */
export type TerminalLogicalResult = Exclude<SearchResult, { kind: "Running" }>;

/** Observation supplied to the scheduler alongside checked logical results. */
export interface LogicalReply {
  /** Worker span and caller share the same distributed trace. */ readonly traceId: string;
  /** Exact trace span belonging to the worker realm. */ readonly spanId: string;
  /** Termination of the bounded logical attempt. */ readonly result: TerminalLogicalResult;
}

/** @param raw - Structured evidence path or preference IDs. @returns Validated strings. */
function strings(raw: unknown): readonly string[] {
  if (!Array.isArray(raw) || raw.length > 10000)
    throw new RangeError("Invalid solver evidence list");
  return raw.map((item: unknown) => {
    if (typeof item !== "string" || item.length > 8192)
      throw new RangeError("Invalid solver evidence ID");
    return item;
  });
}

/** @param raw - Worker timing-independent counters. @returns Checked operation totals. */
function stats(raw: unknown): SearchStats {
  const row = logicalFields(raw, ["nodes", "checks", "propagationVisits"]);
  return {
    nodes: logicalCount(row.nodes),
    checks: logicalCount(row.checks),
    propagationVisits: logicalCount(row.propagationVisits),
  };
}

/** @param raw - Worker soft-objective summary. @returns Finite, version-compatible ranking. */
function ranking(raw: unknown): SearchRanking {
  const row = logicalFields(raw, ["kind", "score", "reasons"]);
  const score = logicalFields(row.score, ["policy", "tiers", "unmeasured"]);
  if (
    (row.kind !== "BestFound" && row.kind !== "Exhaustive") ||
    typeof score.policy !== "string" ||
    score.policy.length > 1024 * 1024 ||
    !Array.isArray(score.tiers) ||
    score.tiers.length > 10000
  )
    throw new RangeError("Invalid solver ranking");
  const tiers = score.tiers.map((value: unknown): TierScore => {
    const tier = logicalFields(value, ["tier", "score", "measured", "unmeasured"]);
    if (
      typeof tier.score !== "number" ||
      !Number.isFinite(tier.score) ||
      tier.score < 0 ||
      tier.score > 1
    )
      throw new RangeError("Invalid solver tier score");
    return {
      tier: logicalCount(tier.tier),
      score: tier.score,
      measured: strings(tier.measured),
      unmeasured: strings(tier.unmeasured),
    };
  });
  return {
    kind: row.kind,
    score: { policy: score.policy, tiers, unmeasured: strings(score.unmeasured) },
    reasons: strings(row.reasons),
  };
}

/** @param raw - Solver result from the worker realm. @returns Terminal typed result; malformed replies fail closed. */
function terminal(raw: unknown): TerminalLogicalResult {
  const row = logicalFields(
    raw,
    ["kind", "stats"],
    ["assignment", "ranking", "constraints", "reasons"],
  );
  const counts = stats(row.stats);
  switch (row.kind) {
    case "Witness": {
      const witness = logicalFields(raw, ["kind", "stats", "assignment"], ["ranking"]);
      if (
        typeof witness.assignment !== "object" ||
        witness.assignment === null ||
        Array.isArray(witness.assignment)
      )
        throw new RangeError("Invalid solver role binding");
      const entries = Object.entries(witness.assignment as Readonly<Record<string, unknown>>);
      if (entries.length > 128) throw new RangeError("Solver role binding limit exceeded");
      const assignment = Object.fromEntries(
        entries.map(([key, value]) => [
          parseLocalId(key, "/assignment"),
          parseDurableId(value, "/assignment/" + key),
        ]),
      );
      return {
        kind: row.kind,
        stats: counts,
        assignment,
        ...(witness.ranking === undefined ? {} : { ranking: ranking(witness.ranking) }),
      };
    }
    case "Refuted":
      return {
        kind: row.kind,
        stats: counts,
        constraints: strings(logicalFields(raw, ["kind", "stats", "constraints"]).constraints),
      };
    case "Unresolved":
      return {
        kind: row.kind,
        stats: counts,
        reasons: strings(logicalFields(raw, ["kind", "stats", "reasons"]).reasons),
      };
    case "Cancelled":
      logicalFields(raw, ["kind", "stats"]);
      return { kind: row.kind, stats: counts };
    default:
      throw new RangeError("Unexpected logical solver state");
  }
}

/**
 * Reject inconsistent worker data before exposing it as an attempt result.
 * @param raw - Untrusted structured-clone output received by the compute pool.
 * @param hash - Main realm's expected admitted command digest.
 * @param stamp - Canonical captured head fields used for the dispatch.
 * @param expectedTrace - Originating main realm trace ID.
 * @returns Checked transport response. Independent World verification still applies.
 */
export function decodeLogicalReply(
  raw: unknown,
  hash: string,
  stamp: string,
  expectedTrace: string,
): LogicalReply {
  const row = logicalFields(raw, [
    "kind",
    "version",
    "hash",
    "stamp",
    "traceId",
    "spanId",
    "result",
  ]);
  if (
    row.kind !== "logic.result" ||
    row.version !== 1 ||
    logicalDigest(row.hash) !== hash ||
    canonicalJson(row.stamp) !== stamp ||
    typeof row.traceId !== "string" ||
    row.traceId !== expectedTrace ||
    typeof row.spanId !== "string" ||
    !/^[a-f0-9]{16}$/u.test(row.spanId)
  )
    throw new RangeError("Logical worker correlation mismatch");
  return { traceId: row.traceId, spanId: row.spanId, result: terminal(row.result) };
}
