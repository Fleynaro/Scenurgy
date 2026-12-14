import { describe, expect, it } from "vitest";
import { checkEcho, decodeEchoFixture, ManualClock } from "@scenurgy/test-harness";

describe("fixture and independent oracle", () => {
  it("preserves the seed including zero and the uint32 upper boundary", () => {
    // Zero must not be mistaken for absent input or replaced with a random seed.
    expect(decodeEchoFixture({ id: "zero", seed: 0 })).toEqual({ id: "zero", seed: 0 });
    expect(decodeEchoFixture({ id: "max", seed: 0xffffffff }).seed).toBe(0xffffffff);
  });

  it.each([null, [], {}, { id: "", seed: 1 }, { id: "x", seed: -1 }, { id: "x", seed: 2 ** 32 }, { id: "x", seed: 1.5 }, { id: "x", seed: NaN }])("rejects malformed fixture %j", (value) => {
    expect(() => decodeEchoFixture(value)).toThrow();
  });

  it("retains independently calculated mismatch evidence", () => {
    const fixture = decodeEchoFixture({ id: "negative-control", seed: 7 });
    expect(checkEcho(fixture, 7)).toEqual({ passed: true });
    expect(checkEcho(fixture, 8)).toEqual({ passed: false, expected: 7, actual: 8 });
  });
});

describe("manual clock", () => {
  it("advances monotonically without observing the machine clock", () => {
    const clock = new ManualClock();
    expect(clock.now()).toBe(0);
    clock.advance(12.5);
    clock.advance(0);
    expect(clock.now()).toBe(12.5);
    expect(() => { clock.advance(-1); }).toThrow(RangeError);
    expect(() => { clock.advance(Infinity); }).toThrow(RangeError);
    expect(clock.now()).toBe(12.5);
  });
});
