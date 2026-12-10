import fc from "fast-check";
import { expect, it } from "vitest";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";

it("normalizes independently permuted object insertion order with the same values", () => {
  fc.assert(fc.property(fc.dictionary(fc.string({ maxLength: 20 }), fc.jsonValue(), { maxKeys: 12 }), (record) => {
    const reversed = Object.fromEntries(Object.entries(record).reverse());
    expect(canonicalJson(record)).toBe(canonicalJson(reversed));
  }), { seed: 41017, numRuns: 300 });
});

it("normalizes every sampled safe integer seed to the decimal text form", () => {
  fc.assert(fc.property(fc.maxSafeNat(), (value) => {
    expect(parseWorldSeed(value)).toBe(parseWorldSeed(String(value)));
  }), { seed: 41017, numRuns: 300 });
});
