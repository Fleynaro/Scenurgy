import { strict as assert } from "node:assert";
import { growth, treeModel, treeTriplet } from "@scenurgy/nature-pack/trees";
import { createResolver, assetResult } from "@scenurgy/generation-pack/providers";
import { fingerprint } from "./hash.mjs";
import { cases } from "./cases.mjs";

// This counter exists only in this dedicated isolated proof bundle.
const count = () => globalThis.rasters ?? 0;
const rgba = (model) => model.meshes[0].surfaceMap.rgba;
const rows = [];
for (const [i, entry] of cases.entries()) {
  const order = [
    [2, 3, 4],
    [3, 2, 4],
    [4, 2, 3],
  ][i % 3];
  const p = entry.values;
  const stock = order.map((level) => treeModel(p, level, 256));
  const start = count();
  const run = treeTriplet();
  const generated = [];
  for (const [j, level] of order.entries()) {
    const m = run({ ...p }, level);
    assert.equal(fingerprint(m), fingerprint(stock[j]));
    generated.push(m);
    if (i % 2) {
      // An early recipient owns its byte array, even if another projection
      // from the same reservation has not yet been constructed.
      const src = rgba(m);
      const copied = structuredClone(src, { transfer: [src.buffer] });
      assert.equal(src.byteLength, 0);
      assert.deepEqual(copied, rgba(stock[j]));
      copied.fill(0);
    } else if (!j) {
      // Alter the first result while the reserve scope still exists.
      rgba(m).fill(0);
    }
  }
  assert.equal(count() - start, 1);
  assert.equal(new Set(generated.map((m) => rgba(m).buffer)).size, 3);
  if (!(i % 2)) {
    const pixels = rgba(generated[1]);
    const moved = structuredClone(pixels, { transfer: [pixels.buffer] });
    assert.equal(pixels.byteLength, 0);
    moved.fill(255);
    assert.deepEqual(rgba(generated[2]), rgba(stock[2]));
  }
  const after = run(p, order[0]);
  assert.equal(count() - start, 2);
  assert.equal(fingerprint(after), fingerprint(stock[0]));
  rows.push([entry.name, order, stock.map(fingerprint)]);
}
for (const change of [{ seed: 7777 }, { leafDensity: 0 }, { height: 8 }]) {
  const base = growth({ seed: 1234, leafDensity: 0.9, height: 9 });
  const other = growth({ ...base, ...change });
  const predictions = [base, other, base].map((p, i) => treeModel(p, 2 + i, 256));
  const scope = treeTriplet();
  const start = count();
  const actual = [base, other, base].map((p, i) => scope(p, 2 + i));
  assert.deepEqual(actual.map(fingerprint), predictions.map(fingerprint));
  assert.equal(count() - start, 3);
}
const request = { seed: 123, id: "control", classId: "tree", reserveLods: true };
const rr = createResolver();
const reserved = [];
for (const lod of [0, 1, 2]) {
  const n = count();
  const v = await rr({ ...request, lod });
  assert(v.asset);
  assert.equal(count() - n, 1);
  reserved.push(v.asset);
}
for (const a of reserved) {
  assert.deepEqual(a.min, reserved[0].min);
  assert.deepEqual(a.max, reserved[0].max);
  assert.deepEqual(a.anchor, reserved[0].anchor);
}
const rejected = await rr({ ...request, lod: 1, maxWidth: 0.00001 });
assert.equal(rejected.issue.code, "conflict");
const ac = new AbortController();
ac.abort();
assert.equal((await rr({ ...request, lod: 0, signal: ac.signal })).issue.code, "cancelled");
const calls = [];
const replacement = createResolver(
  [
    {
      id: "nature.branching-tree",
      classes: ["tree"],
      variableFootprint: true,
      build: async (r) => {
        calls.push(r.lod);
        return assetResult(r, "nature.branching-tree", {}, [
          {
            positions: new Float32Array([0, 0, 0, 1 + r.lod, 0, 0, 0, 0, 1]),
            indices: new Uint16Array([0, 1, 2]),
            part: "sample",
            material: "sample",
            color: [1, 1, 1],
          },
        ]);
      },
    },
  ],
  { includeDefaults: false },
);
const alt = await replacement({ ...request, lod: 1 });
assert.deepEqual(calls, [1, 0, 2]);
assert.equal(alt.asset.max.x, 3);
console.log(
  JSON.stringify(
    {
      cases: rows.length,
      models: rows.length * 3,
      rasters: rows.length,
      proof: fingerprint(rows),
      mismatches: 3,
      reserved: reserved.map(fingerprint),
      replacement: calls,
    },
    null,
    2,
  ),
);
