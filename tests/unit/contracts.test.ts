import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, ContractFault, decodeBoundedJson, defaultInputLimits,
  deriveSeedDigest, parseWorldSeed, randomWorldSeed, seedFromBytes } from "@scenurgy/contracts";

it("canonicalizes object keys but never reorders paths or argument arrays", async () => {
  const input = { z: [-0, 3, 1], "2": true, "10": null, a: "é" };
  const expected = '{"10":null,"2":true,"a":"é","z":[0,3,1]}';
  expect(canonicalJson(input)).toBe(expected);
  expect(canonicalJson({ a: "é", "10": null, "2": true, z: [0, 3, 1] })).toBe(expected);
  // Node's independent hash implementation checks the actual UTF-8 encoding.
  expect(await canonicalHash(input)).toBe(createHash("sha256").update(expected, "utf8").digest("hex"));
  expect(await canonicalHash([1, 2])).not.toBe(await canonicalHash([2, 1]));
});

it("rejects malformed or ambiguous values without invoking getters or toJSON", () => {
  let invoked = false;
  const accessor = { get secret(): number { invoked = true; return 7; } };
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  const sparse = new Array<unknown>(1);
  const extended = Object.assign([1], { extra: 2 });
  const hidden = Object.defineProperty({}, "hidden", { value: 1 });
  for (const invalid of [undefined, 1n, NaN, Infinity, Symbol(), () => 1, new Date(0),
    cycle, sparse, extended, accessor, hidden, { [Symbol()]: 1 }, { toJSON: () => 1 }]) {
    expect(() => canonicalJson(invalid)).toThrow(ContractFault);
  }
  expect(invoked).toBe(false);
  const shared = { value: 1 };
  expect(canonicalJson([shared, shared])).toBe('[{"value":1},{"value":1}]');
  // Own __proto__ is data, not a prototype mutation.
  expect(canonicalJson(JSON.parse('{"__proto__":1}') as unknown)).toBe('{"__proto__":1}');
});

it("enforces input depth, fields, items, nodes and UTF-8 bytes with precise paths", () => {
  const cases = [
    { input: { a: { b: 1 } }, limits: { ...defaultInputLimits, maxDepth: 1 } },
    { input: [1, 2], limits: { ...defaultInputLimits, maxArrayItems: 1 } },
    { input: { a: 1, b: 2 }, limits: { ...defaultInputLimits, maxObjectFields: 1 } },
    { input: [1, 2], limits: { ...defaultInputLimits, maxNodes: 2 } },
    { input: "éé", limits: { ...defaultInputLimits, maxBytes: 5 } },
    { input: "large string", limits: { ...defaultInputLimits, maxBytes: 3 } },
  ];
  for (const { input, limits } of cases) expect(() => canonicalJson(input, limits)).toThrow(ContractFault);
  try { canonicalJson({ "a/b~": Infinity }); throw new Error("Expected rejection"); }
  catch (error) {
    expect(error).toMatchObject({ code: "InvalidRequirement", path: "/a~1b~0" });
  }
  expect(() => canonicalJson(1, { ...defaultInputLimits, maxDepth: 129 })).toThrow(RangeError);
  expect(() => canonicalJson(1, { ...defaultInputLimits, maxBytes: 0 })).toThrow(RangeError);
  expect(() => canonicalJson(1, { ...defaultInputLimits, maxNodes: -1 })).toThrow(RangeError);
  expect(() => decodeBoundedJson(' "é" ', { ...defaultInputLimits, maxBytes: 5 })).toThrow(ContractFault);
  expect(() => decodeBoundedJson("123456", { ...defaultInputLimits, maxBytes: 5 })).toThrow(ContractFault);
  expect(() => decodeBoundedJson("{")).toThrow(ContractFault);
  expect(decodeBoundedJson('{"a":1}')).toEqual({ a: 1 });
});


it("charges exact UTF-8 bytes for ASCII, Cyrillic and escaped surrogates", async () => {
  const cases = [
    { a: "plain ASCII", z: "quote: \"\\\u0000\n" },
    { a: "Пермь", "двор~": "🎡\uD800" },
    { a: "\uDC00", "двор/": "ёлка \u2028" },
  ];
  for (const input of cases) {
    // All keys above are already in canonical order. Check actual transmitted
    // UTF-8, including well-formed JSON escapes, independently from the writer.
    const expected = JSON.stringify(input);
    const maxBytes = Buffer.byteLength(expected, "utf8");
    expect(canonicalJson(input, { ...defaultInputLimits, maxBytes })).toBe(expected);
    expect(() => canonicalJson(input, { ...defaultInputLimits, maxBytes: maxBytes - 1 }))
      .toThrow(/canonical byte budget/i);
    expect(await canonicalHash(input))
      .toBe(createHash("sha256").update(expected, "utf8").digest("hex"));
  }
});

it("round-trips explicit and 128-bit World seeds without number precision loss", () => {
  expect(parseWorldSeed(41017)).toBe(parseWorldSeed("41017"));
  expect(parseWorldSeed(-0)).toBe("0");
  expect(parseWorldSeed("0")).toBe("0");
  const maximum = "340282366920938463463374607431768211455";
  expect(parseWorldSeed(maximum)).toBe(maximum);
  expect(seedFromBytes(new Uint8Array(16).fill(255))).toBe(maximum);
  expect(seedFromBytes(new Uint8Array(16))).toBe("0");
  expect(() => seedFromBytes(new Uint8Array(15))).toThrow(RangeError);
  expect(parseWorldSeed(randomWorldSeed())).toMatch(/^[0-9]+$/);
  for (const invalid of [null, true, "", "00", "01", " 1", "1\n", "-1", "1.0", "1e2", -1, 0.1, Number.MAX_SAFE_INTEGER + 1, Infinity]) {
    expect(() => parseWorldSeed(invalid)).toThrow(ContractFault);
  }
});

it("derives versioned logical draws using a full canonical hash", async () => {
  const seed = parseWorldSeed(41017);
  const key = { feature: "region/river/7", providerVersion: "base:river@1", purpose: "width", candidate: "sample/1" };
  const expected = createHash("sha256").update(JSON.stringify(["scenurgy.seed.v1", seed, key.feature, key.providerVersion, key.purpose, key.candidate])).digest("hex");
  expect(await deriveSeedDigest(seed, key)).toBe(expected);
  expect(await deriveSeedDigest(parseWorldSeed("41017"), key)).toBe(expected);
  expect(await deriveSeedDigest(seed, { ...key, purpose: "color" })).not.toBe(expected);
  expect(await deriveSeedDigest(seed, { ...key, providerVersion: "base:river@2" })).not.toBe(expected);
  await expect(deriveSeedDigest(seed, { ...key, candidate: "" })).rejects.toMatchObject({ code: "InvalidRequirement", path: "/seedKey" });
});
