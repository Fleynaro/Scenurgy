/** Versioned fixture identity and deterministic input for the initial worker probe. */
export interface EchoFixture {
  /** Stable report/reproduction key. */
  readonly id: string;
  /** Unsigned 32-bit seed; zero is valid. */
  readonly seed: number;
}

/** Outcome of an independent oracle; failures retain actual and expected evidence. */
export type OracleResult =
  | { readonly passed: true }
  | { readonly passed: false; readonly expected: number; readonly actual: number };

/**
 * Decode an external fixture at the trust boundary.
 * @param input - Untrusted JSON value.
 * @returns A validated immutable-by-contract fixture, or throws for invalid input.
 */
export function decodeEchoFixture(input: unknown): EchoFixture {
  if (typeof input !== "object" || input === null || !("id" in input) || !("seed" in input)) {
    throw new TypeError("Fixture must contain id and seed");
  }
  const { id, seed } = input;
  if (typeof id !== "string" || id.length === 0 || id.length > 128 ||
      typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError("Invalid fixture identity or unsigned seed");
  }
  return { id, seed };
}

/**
 * Compare echoed data to the original fixture rather than reusing worker logic.
 * @param fixture - Original request.
 * @param actual - Value returned by the implementation under test.
 * @returns A structured verdict, including reproducible mismatch evidence.
 */
export function checkEcho(fixture: EchoFixture, actual: number): OracleResult {
  return actual === fixture.seed ? { passed: true } : { passed: false, expected: fixture.seed, actual };
}

/** A controllable monotonic test clock, in milliseconds; no wall-clock sleeps required. */
export class ManualClock {
  private elapsed = 0;

  /** @returns Elapsed virtual milliseconds. */
  public now(): number { return this.elapsed; }

  /**
   * Advance explicitly so tests can reproduce ordering.
   * @param milliseconds - Non-negative finite increment; invalid values are rejected.
   */
  public advance(milliseconds: number): void {
    if (!Number.isFinite(milliseconds) || milliseconds < 0 || !Number.isFinite(this.elapsed + milliseconds)) {
      throw new RangeError("Clock must remain finite and monotonic");
    }
    this.elapsed += milliseconds;
  }
}
