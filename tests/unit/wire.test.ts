import { expect, it } from "vitest";
import { ContractFault, decodeStrictJson, defaultInputLimits, normalizeLengthTicks, normalizeQuantity, parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";

/** @param action - Synchronous boundary call. @param expected - Classified fields to compare. */
function expectFault(action: () => unknown, expected: object): void {
  try { action(); } catch (error) { expect(error).toMatchObject(expected); return; }
  throw new Error("Expected a classified boundary failure");
}

it("preserves JSON grammar and rejects duplicate escaped names at the actual pointer", () => {
  const valid = '{"a":[true,false,null,-0,1.25e+2,{"x":[]}],"b":{},"__proto__":7}';
  expect(decodeStrictJson(valid)).toEqual(JSON.parse(valid) as unknown);
  expect(decodeStrictJson(' {"a":"a\\n\\u0042","b":-2E-3} \r\n')).toEqual({ a: "a\nB", b: -0.002 });
  for (const [source, path] of [
    ['{"a":1,"\\u0061":2}', "/a"],
    ['{"x":[{"a/b~":1,"a/b~":2}]}', "/x/0/a~1b~0"],
    ['{"x":1,}', ""],
    ['{"x" 1}', "/x"],
    ['{"x":1 "y":2}', ""],
    ['[1 2]', ""],
    ['[1,]', "/1"],
    ['{"x":"\\q"}', "/x"],
    ['{"x":"a' + String.fromCharCode(10) + 'b"}', "/x"],
    ['true false', ""],
    ['{"x":01}', ""],
  ] as const) {
    expectFault(() => decodeStrictJson(source), { code: "InvalidRequirement", path });
  }
  expect(() => decodeStrictJson("1e400")).toThrow(ContractFault);
});

it("checks budgets before materializing a wire object graph", () => {
  for (const [text, limits, path] of [
    ['{"x":1}', { maxBytes: 4 }, ""],
    ['{"é":1}', { maxBytes: 7 }, ""],
    ['{"x":[1]}', { maxDepth: 1 }, "/x/0"],
    ['[1,2]', { maxNodes: 2 }, "/1"],
    ['[1,2]', { maxArrayItems: 1 }, "/1"],
    ['{"a":1,"b":2}', { maxObjectFields: 1 }, "/b"],
  ] as const) {
    expectFault(() => decodeStrictJson(text, { ...defaultInputLimits, ...limits }), { code: "BudgetExceeded", path });
  }
  expect(() => decodeStrictJson("null", { ...defaultInputLimits, maxDepth: 129 })).toThrow(RangeError);
});

it("keeps local, durable and qualified identities distinct at their boundaries", () => {
  expect(parseSymbol("fixture:Courier", "/type")).toBe("fixture:Courier");
  expect(parseLocalId("hall", "/id")).toBe("hall");
  expect(parseDurableId("fixture:world-1", "/world")).toBe("fixture:world-1");
  for (const [parser, invalid] of [
    [parseSymbol, "Courier"], [parseLocalId, "fixture:Courier"], [parseDurableId, "a b"],
    [parseSymbol, "fixture:Courier\n"], [parseLocalId, "a\n"], [parseDurableId, "a\n"],
  ] as const) {
    expectFault(() => parser(invalid, "/id"), { path: "/id" });
    expect(() => parser(1, "/id")).toThrow(ContractFault);
  }
});

it("normalizes explicit compatible quantities without treating zero as missing", () => {
  expect(normalizeQuantity(100, "cm", "length", "/size")).toEqual({ value: 1, unit: "m" });
  expect(normalizeQuantity(-0, "m", "length", "/size")).toEqual({ value: 0, unit: "m" });
  expect(normalizeQuantity(180, "deg", "angle", "/angle")).toEqual({ value: Math.PI, unit: "rad" });
  expectFault(() => normalizeQuantity(1, "kg", "length", "/size"), { path: "/size/unit" });
  expect(() => normalizeQuantity(1, 3, "length", "/size")).toThrow(ContractFault);
  expect(() => normalizeQuantity(NaN, "m", "length", "/size")).toThrow(ContractFault);
  expect(() => normalizeQuantity(Number.MAX_VALUE, "km", "length", "/size")).toThrow(ContractFault);
});

it("keeps exact lattice ticks separate from continuous lengths", () => {
  // Integer ticks preserve sign and equivalent input units without using the
  // continuous path's quantum as implicit rounding for geometry coordinates.
  expect(normalizeLengthTicks(-0.35, "m", "/grid")).toBe(-350);
  expect(normalizeLengthTicks(35, "cm", "/grid")).toBe(350);
  expect(normalizeLengthTicks(350, "mm", "/grid")).toBe(350);
  expect(normalizeLengthTicks(-0, "m", "/grid")).toBe(0);
  expect(normalizeQuantity(0.5, "mm", "length", "/continuous")).toEqual({ value: 0.0005, unit: "m" });
  expectFault(() => normalizeLengthTicks(0.5, "mm", "/grid"), { code: "InvalidRequirement", path: "/grid" });
  expectFault(() => normalizeLengthTicks(1e16, "mm", "/grid"), { code: "InvalidRequirement", path: "/grid" });
  expectFault(() => normalizeQuantity(Number.MIN_VALUE, "mm", "length", "/size"), { path: "/size/value" });
  expect(() => normalizeLengthTicks(1, "m", "/grid", 0.1)).toThrow(RangeError);
});
