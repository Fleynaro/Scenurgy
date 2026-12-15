/** Assert exact city output, then attribute worker-thread CPU, never browser wall time. */
import { strict as assert } from "node:assert";
import { readFileSync as read } from "node:fs";
import { join } from "node:path";
const [, , dir] = process.argv;
const get = (file) => JSON.parse(read(file, "utf8"));
const stock = get(join(dir, "A-stock22-proof.json"));
const run = get(join(dir, "A-cpu22-proof.json"));
const ref = get(new URL("../overlap/summary.json", import.meta.url));
const phases = [
  "plan",
  "required",
  "streets",
  "urban",
  "terrain",
  "result",
  "sky",
  "admitted",
  "cloned",
  "channels",
  "post",
];
assert.equal(stock.node, run.node);
assert.equal(run.node, ref.node);
for (const it of [stock, run]) {
  assert.equal(it.windows.length, 5);
  assert.equal(it.seed, 909);
  assert.equal(it.workers, 2);
  assert.equal(it.peakWorkers, 2);
  for (const [i, w] of it.windows.entries()) {
    const observed = Object.fromEntries(Object.keys(ref.exact[i]).map((k) => [k, w[k]]));
    observed.claims = w.claims.map(({ key, bytes, instances }) => ({ key, bytes, instances }));
    assert.deepEqual(observed, ref.exact[i]);
    assert.equal(w.earlyLead, 0);
    assert.equal(w.earlyBytes, 0);
  }
}
function add(by, key, count, elapsed) {
  const row = (by[key] ??= { n: 0, us: 0 });
  row.n += count;
  row.us += elapsed;
}
function aggregate(input) {
  const out = {
    jobs: input.length,
    threadUs: 0,
    phaseUs: {},
    resolved: {},
    providers: {},
    leaf: {},
    perProviderLeaf: {},
    residualUs: 0,
    canonicalByKind: {},
  };
  for (const w of input) {
    const c = w.cost;
    assert.deepEqual(Object.keys(c.boundary), phases);
    out.threadUs += c.boundary.post;
    let prev = 0;
    for (const p of phases) {
      const delta = c.boundary[p] - prev;
      assert(delta >= 0);
      out.phaseUs[p] = (out.phaseUs[p] || 0) + delta;
      prev = c.boundary[p];
    }
    for (const [k, [n, us]] of Object.entries(c.all)) add(out.resolved, k, n, us);
    for (const [k, [n, us]] of Object.entries(c.native)) add(out.providers, k, n, us);
    for (const [k, [n, us]] of Object.entries(c.kinds)) {
      add(out.canonicalByKind, k, n, us);
      const role = out.canonicalByKind[k];
      role.charUnits = (role.charUnits || 0) + c.units[k];
    }
    for (const [k, [n, us]] of Object.entries(c.exclusive)) {
      assert(us >= 0);
      const split = k.lastIndexOf("/");
      const family = k.slice(0, split),
        tag = k.slice(split + 1);
      add(out.leaf, tag, n, us);
      add((out.perProviderLeaf[family] ??= {}), tag, n, us);
    }
  }
  out.residualUs = out.threadUs - Object.values(out.leaf).reduce((n, v) => n + v.us, 0);
  assert(out.residualUs >= 0);
  assert.equal(
    out.leaf.canonical.us,
    Object.values(out.canonicalByKind).reduce((sum, x) => sum + x.us, 0),
  );
  assert.equal(
    out.leaf.canonical.n,
    Object.values(out.canonicalByKind).reduce((sum, x) => sum + x.n, 0),
  );
  return out;
}
const results = {
  base: ref.base,
  node: run.node,
  seed: run.seed,
  units: "worker thread microseconds; exclusive leaf timers, inclusive family timers",
  pages: run.windows.map((w, i) => ({
    page: w.center,
    instances: w.instances,
    bytes: w.bytes,
    owners: w.owners,
    fingerprint: w.fingerprint,
    centralInstances: w.instances - w.claims.reduce((n, v) => n + v.instances, 0),
    centralBytes: w.central.bytes,
    slot: w.central.slot,
    workerCPU: aggregate([w]).phaseUs,
    threadUs: w.cost.boundary.post,
    providerUs: Object.values(w.cost.native).reduce((sum, [, v]) => sum + v, 0),
    canonicalUs: aggregate([w]).leaf.canonical?.us ?? 0,
  })),
  cold: aggregate(run.windows.slice(0, 1)),
  warm: aggregate(run.windows.slice(1)),
  context: [stock, run].map(({ peakPss, warmPss, peakRss, windows }) => ({
    peakPss,
    warmPss,
    peakRss,
    load: windows.map((w) => w.load),
    processCpuMs: windows.map((w) => w.cpu),
    gatewayElapsedMs: windows.map((w) => w.wall),
  })),
};
console.log(JSON.stringify(results, null, 2));
