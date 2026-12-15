/** Compare stock route inventories with no extra observer in timed runs.
 * Recheck all five packet fingerprints on separate per-thread probes. */
import { strict as assert } from "node:assert";
import { readFileSync as read } from "node:fs";
import { join } from "node:path";
const root = process.argv[2],
  mode = process.argv[3];
const parse = (s) => JSON.parse(read(s, "utf8"));
const evidence = parse(new URL("../overlap/summary.json", import.meta.url));
const get = (name) => parse(join(root, name + ".json"));
const sum = (values) => values.reduce((s, v) => s + v, 0);
const round = (n) => Math.round(n * 100) / 100;
const mib = (n) => round(n / 1048576);
const rank = (xs, p) => xs.toSorted((a, b) => a - b)[Math.ceil(p * xs.length) - 1];
function common(trial) {
  const it = get(trial);
  assert.equal(it.node, evidence.node);
  assert.equal(it.seed, evidence.seed);
  assert.equal(it.windows.length, 5);
  assert.equal(it.workers, 2);
  assert.equal(it.peakWorkers, 2);
  for (const [i, w] of it.windows.entries()) {
    const { fingerprint, ...expected } = evidence.exact[i];
    const actual = Object.fromEntries(Object.keys(expected).map((k) => [k, w[k]]));
    actual.claims = w.claims.map(({ key, bytes, instances }) => ({ key, bytes, instances }));
    assert.deepEqual(actual, expected);
    assert.equal(w.earlyLead, 0);
    assert.equal(w.earlyBytes, 0);
    assert.equal(w.central.slot, 1);
    if (trial.includes("proof")) assert.equal(w.fingerprint, fingerprint);
    else {
      assert.equal(w.fingerprint, undefined);
      assert.equal(w.cost, undefined);
    }
  }
  return it;
}
function route(trial) {
  const it = common(trial),
    [boot, ...warm] = it.windows;
  const ms = warm.map((w) => w.central.service);
  return {
    trial,
    bootWall: boot.wall,
    bootCentre: boot.central.service,
    bootCpu: boot.cpu,
    warmCentreMs: ms,
    centreSum: round(sum(ms)),
    centreP50: rank(ms, 0.5),
    centreP95: rank(ms, 0.95),
    warmWallMs: warm.map((w) => w.wall),
    warmSum: round(sum(warm.map((w) => w.wall))),
    warmP50: rank(
      warm.map((w) => w.wall),
      0.5,
    ),
    warmP95: rank(
      warm.map((w) => w.wall),
      0.95,
    ),
    processCpu: round(sum(warm.map((w) => w.cpu))),
    ownerTails: round(sum(warm.map((w) => w.ownerTail))),
    pssMiB: mib(it.peakPss),
    rssMiB: mib(it.peakRss),
    idleMiB: mib(it.warmPss),
    samples: it.samples,
    load: it.windows.map((w) => w.load),
  };
}
function profile(trial) {
  const it = common(trial);
  const sumCalls = (items) => Object.values(items).reduce((s, [, us]) => s + us, 0);
  const area = (rows) => {
    const acc = {
      threadUs: 0,
      canonicalUs: 0,
      providersUs: 0,
      fenceUs: 0,
      all: 0,
      providers: 0,
      shapes: {},
      fenceShapes: {},
    };
    for (const { cost: c } of rows) {
      acc.threadUs += c.boundary.post;
      acc.providersUs += sumCalls(c.native);
      acc.fenceUs += c.native["streetscape.fence"][1];
      acc.all += sum(Object.values(c.all).map(([n]) => n));
      acc.providers += sum(Object.values(c.native).map(([n]) => n));
      for (const [key, [n, us]] of Object.entries(c.kinds)) {
        acc.canonicalUs += us;
        const role = key.slice(key.lastIndexOf("/") + 1);
        for (const group of key.startsWith("streetscape.fence/")
          ? [acc.shapes, acc.fenceShapes]
          : [acc.shapes]) {
          const row = (group[role] ??= { n: 0, us: 0, units: 0 });
          row.n += n;
          row.us += us;
          row.units += c.units[key];
        }
      }
    }
    return acc;
  };
  return {
    trial,
    hashes: it.windows.map((e) => e.fingerprint),
    cold: area(it.windows.slice(0, 1)),
    warm: area(it.windows.slice(1)),
    load: it.windows.map((w) => w.load),
    pssMiB: mib(it.peakPss),
    rssMiB: mib(it.peakRss),
  };
}
function profiles() {
  const a = profile("A-proof"),
    b = profile("B-proof");
  assert.deepEqual(a.hashes, b.hashes);
  for (const window of ["cold", "warm"]) {
    const x = a[window],
      y = b[window];
    for (const k of ["providers", "all"]) assert.equal(x[k], y[k]);
    for (const scope of ["shapes", "fenceShapes"]) {
      const base = x[scope],
        candidate = y[scope];
      assert(base.sealed.n > 0);
      assert.equal(candidate.sealed, undefined);
      assert.deepEqual(
        Object.keys(candidate).sort(),
        Object.keys(base)
          .filter((k) => k !== "sealed")
          .sort(),
      );
      for (const k in candidate) {
        assert.equal(candidate[k].n, base[k].n);
        assert.equal(candidate[k].units, base[k].units);
      }
    }
  }
  return [a, b];
}
function near() {
  const a = get("Anear"),
    b = get("Bnear"),
    reference = parse(new URL("../overlap/near-proof.json", import.meta.url));
  assert.equal(a.length, 18);
  assert.equal(b.length, 18);
  assert.equal(reference.length, 18);
  for (const [i, expected] of reference.entries()) {
    for (const row of [a[i], b[i]]) {
      assert.equal(row.hints.length, 0);
      assert.equal(row.error, undefined);
      for (const k of ["density", "x", "z", "objects", "fences", "inventory", "bytes", "issues"])
        assert.deepEqual(row[k], expected[k]);
    }
  }
  return {
    matches: 18,
    bytes: sum(a.map((p) => p.bytes)),
    objects: sum(a.map((p) => p.objects)),
    fences: sum(a.map((p) => p.fences)),
    maxBytes: Math.max(...a.map((p) => p.bytes)),
  };
}
const result = { base: evidence.base, node: evidence.node, seed: evidence.seed };
if (mode === "route") result.timings = ["A1", "B1", "B2", "A2"].map(route);
else if (mode === "profile") result.profile = profiles();
else if (mode === "near") result.near = near();
else throw Error("Use route, profile or near");
console.log(JSON.stringify(result, null, 2));
