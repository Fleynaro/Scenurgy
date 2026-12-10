import { checkEcho, decodeEchoFixture } from "./index";
import type { EchoFixture, OracleResult } from "./index";

/** Versioned, JSON-compatible evidence from the initial fixture runner. */
export interface EchoReport {
  /** Format version, independently versioned from the engine. */
  readonly schemaVersion: 1;
  /** Suite-qualified assertion prevents similarly named gates from colliding. */
  readonly assertion: "foundation/Q01/echo";
  /** Exact input; no reliance on a future generator reproducing a seed. */
  readonly fixture: EchoFixture;
  /** Actual observed value. */
  readonly actual: number;
  /** Independent oracle outcome. */
  readonly oracle: OracleResult;
}

/**
 * Record one observation without conflating a deliberately failing oracle with success.
 * @param fixture - Original validated input.
 * @param actual - Unsigned value observed from the system under test.
 * @returns A serializable report; rejects invalid observations.
 */
export function reportEcho(fixture: EchoFixture, actual: number): EchoReport {
  if (!Number.isInteger(actual) || actual < 0 || actual > 0xffffffff) {
    throw new RangeError("Observation must be uint32");
  }
  return {
    schemaVersion: 1,
    assertion: "foundation/Q01/echo",
    fixture: decodeEchoFixture(fixture),
    actual,
    oracle: checkEcho(fixture, actual),
  };
}

/**
 * Recompute the oracle from exact captured input and observation. Ignore the
 * stored verdict: a report edited to say passed must not bypass the actual check.
 * @param input - Untrusted JSON report.
 * @returns Fresh report, or throws on unsupported schema/invalid observation.
 */
export function replayEchoReport(input: unknown): EchoReport {
  if (typeof input !== "object" || input === null ||
      !("schemaVersion" in input) || input.schemaVersion !== 1 ||
      !("assertion" in input) || input.assertion !== "foundation/Q01/echo" ||
      !("fixture" in input) || !("actual" in input) || typeof input.actual !== "number") {
    throw new TypeError("Unsupported echo report");
  }
  return reportEcho(decodeEchoFixture(input.fixture), input.actual);
}
