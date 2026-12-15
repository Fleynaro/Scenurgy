/** Offline V1 vs candidate differential. No app exports, no replacement of platform builtins. */
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

async function open(variant) {
  const work = resolve("cases", variant);
  const path = resolve(work, "canonical.ts");
  const src = readFileSync(path, "utf8");
  const declaration = "const encoder = new TextEncoder();";
  assert.equal(src.split(declaration).length, 2);
  // White-box probe only: expose an isolated writer and count UTF-8 conversions.
  // These helpers are never present in the paired worker bundles.
  const body = src.replace(
    declaration,
    [
      "const nativeEncoder = new TextEncoder();",
      "export const calls={n:0};",
      "const encoder = {encode(text:string) {calls.n++;return nativeEncoder.encode(text);}};",
      "export {CanonicalWriter};",
    ].join("\n"),
  );
  const output = resolve(work, "test.mjs");
  await build({
    stdin: { contents: body, resolveDir: work, loader: "ts" },
    platform: "node",
    format: "esm",
    bundle: true,
    outfile: output,
  });
  return import(pathToFileURL(output));
}
const [A, B] = await Promise.all(["A", "B"].map(open));
const defaults = A.defaultInputLimits;
const get = (fn) => {
  try {
    return { out: fn() };
  } catch (error) {
    return {
      name: error.name,
      path: error.path,
      code: error.code,
      message: error.message,
      candidates: error.candidates,
    };
  }
};
let budgetCases = 0,
  invalidCases = 0,
  hashes = 0,
  fragmentCases = 0;
const compare = (input, options) => {
  const expected = get(() => A.canonicalJson(input, options));
  const observed = get(() => B.canonicalJson(input, options));
  assert.deepEqual(observed, expected);
  return observed;
};
const text = [
  "",
  "01234",
  '\x00\n\r\t\\"',
  "é",
  "Я",
  "अ",
  "漢字",
  "😀",
  "\ud800",
  "\udc00",
  "\ud800\ud800",
  "\udc00\ud800",
  "a~/b",
  "\u2028\u2029",
];
const basic = [null, true, false, -0, 1e-29, 1e90, Number.MIN_VALUE, Number.MAX_VALUE, ...text];
const shared = Object.assign(Object.create(null), { 12: 1, 2: 2, z: ["🦜", 0.75], a: null });
const docs = [
  ...basic,
  shared,
  [shared, shared],
  JSON.parse('{"__proto__": 2}'),
  Object.fromEntries(text.map((k, i) => [k, i])),
];
for (const [i, key] of text.entries()) {
  for (const [j, name] of text.entries()) {
    docs.push({
      [key]: [basic[(i + j) % basic.length], { [name]: text[(i * 7 + j) % text.length] }, false],
      tail: ["💭", 3],
    });
  }
}
for (const input of docs) {
  const clean = A.canonicalJson(input);
  const size = Buffer.byteLength(clean);
  const caps = new Set([
    0,
    1,
    size - 1,
    size,
    size + 1,
    3 * clean.length - 1,
    3 * clean.length,
    3 * clean.length + 1,
    Number.MAX_SAFE_INTEGER,
  ]);
  for (let n = 1; n <= size; n++) caps.add(n);
  for (const maxBytes of caps) {
    const limits = { ...defaults, maxBytes };
    const result = compare(input, limits);
    if (maxBytes >= size) assert.equal(result.out, clean);
    else if (maxBytes > 0) assert.equal(result.code, "BudgetExceeded");
    budgetCases++;
  }
  const expected = createHash("sha256").update(clean, "utf8").digest("hex");
  for (const maxBytes of [size, 3 * clean.length, Number.MAX_SAFE_INTEGER]) {
    const options = { ...defaults, maxBytes };
    assert.equal(await B.canonicalHash(input, options), expected);
    assert.equal(await A.canonicalHash(input, options), expected);
    hashes++;
  }
}
let access = 0;
const invalid = {
  get a() {
    access++;
    return undefined;
  },
};
const cycle = {};
cycle.loop = cycle;
let deep = null;
for (let i = 0; i < 129; i++) deep = [deep];
for (const bad of [
  undefined,
  1n,
  Infinity,
  NaN,
  Symbol("x"),
  () => 1,
  new Date(0),
  Object.defineProperty({}, "x", { value: 9 }),
  cycle,
  new Array(3),
  Object.assign([3], { extend: 1 }),
  invalid,
  deep,
  { [Symbol()]: 1 },
  { toJSON: () => 0 },
]) {
  for (const maxBytes of [1, 3, 7, 12, 17, 20, 21, 25, 32, 64, 1024, Number.MAX_SAFE_INTEGER]) {
    const input = { a: ["ß", "🧊"], "a~/b": bad };
    const result = compare(input, { ...defaults, maxBytes });
    assert(!("out" in result));
    invalidCases++;
    // Rejection must not influence the next independent invocation.
    assert.equal(B.canonicalJson(["🍇", "x"]), '["🍇","x"]');
  }
}
assert.equal(access, 0);
for (const limit of ["maxDepth", "maxArrayItems", "maxObjectFields", "maxNodes", "maxBytes"]) {
  for (const k of [
    -1,
    0,
    1,
    2,
    3,
    4,
    12,
    64,
    128,
    129,
    1.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    compare({ node: [shared, shared], x: "😃" }, { ...defaults, [limit]: k });
    invalidCases++;
  }
}
// Adjacent UTF-16 halves never occur at a public JSON token boundary.
// Exercise them explicitly at the internal append site, including a settlement
// after BOTH halves were accepted under the safe three-byte bound.
const groups = [
  ["\ud800", "\udc00", "x"],
  ["ab", "\ud800", "\udc00", "xyz"],
  ["\ud800\udc00", "z"],
  ["\udc00", "\ud800", "\udfff", "\ud800"],
  ["🚦", "海", "x"],
];
for (const chunks of groups) {
  const exact = chunks.reduce((sum, x) => sum + Buffer.byteLength(x), 0);
  for (let maxBytes = 1; maxBytes <= 3 * chunks.join("").length + 1; maxBytes++) {
    const write = (api) =>
      get(() => {
        const writer = new api.CanonicalWriter({ ...defaults, maxBytes });
        chunks.forEach((chunk, i) => writer.append(chunk, "/" + i));
        return writer.result();
      });
    const result = write(B);
    assert.deepEqual(result, write(A));
    if (maxBytes < exact) assert.equal(result.code, "BudgetExceeded");
    else assert.equal(result.out, chunks.join(""));
    if (chunks === groups[0] && maxBytes === 6) assert.equal(result.path, "/2");
    fragmentCases++;
  }
}
// All three width extremes on both sides of the default 1 MiB threshold.
for (const element of ["x", "é", "漢", "🪐", "\ud800"]) {
  const step = Buffer.byteLength(JSON.stringify(element)) - 2;
  const txt = element.repeat(Math.floor((defaults.maxBytes - 2) / step));
  const exact = Buffer.byteLength(JSON.stringify(txt));
  for (const maxBytes of [
    exact - 1,
    exact,
    exact + 1,
    defaults.maxBytes,
    Number.MAX_SAFE_INTEGER,
  ]) {
    const observed = compare(txt, { ...defaults, maxBytes });
    assert.equal("out" in observed, maxBytes >= exact);
    budgetCases++;
  }
}
// A trusted policy can still be sampled more than once. Preserve observable
// access and the first diagnostic even when the budget shrinks mid-walk.
function changing(api) {
  let n = 0;
  const limits = {
    ...defaults,
    get maxBytes() {
      return ++n < 12 ? 512 : 18;
    },
  };
  const outcome = get(() => api.canonicalJson({ root: ["xy", "🕊️", "abc", false] }, limits));
  return { n, outcome };
}
assert.deepEqual(changing(A), changing(B));
const charge = (api, limit) => {
  api.calls.n = 0;
  const out = api.canonicalJson(docs.at(-1), { ...defaults, maxBytes: limit });
  return { calls: api.calls.n, bytes: Buffer.byteLength(out) };
};
const source = charge(A, Number.MAX_SAFE_INTEGER);
const easy = charge(B, Number.MAX_SAFE_INTEGER),
  tight = charge(B, source.bytes);
assert(source.calls > 8);
assert.equal(easy.calls, 0);
assert.equal(tight.calls, source.calls);
assert.equal(easy.bytes, tight.bytes);
console.log(
  JSON.stringify(
    {
      node: process.version,
      docs: docs.length,
      budgetCases,
      invalidCases,
      hashes,
      fragmentCases,
      access,
      source,
      easy,
      tight,
    },
    null,
    2,
  ),
);
