import fc from "fast-check";
import { expect, it } from "vitest";
import { checkEcho, decodeEchoFixture } from "@scenurgy/test-harness";

it("preserves every sampled unsigned seed across JSON transport", () => {
  // Record the property-test seed separately from the world/fixture seed.
  fc.assert(fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
    const decoded = decodeEchoFixture(JSON.parse(JSON.stringify({ id: "echo", seed })) as unknown);
    expect(checkEcho(decoded, seed)).toEqual({ passed: true });
    // Bitwise XOR gives a guaranteed different unsigned value, including at 0.
    expect(checkEcho(decoded, (seed ^ 1) >>> 0).passed).toBe(false);
  }), { seed: 1729, numRuns: 500 });
});
