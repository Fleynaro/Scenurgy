/** Full outputs are hashed only on the two untimed proof runs. */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const [dir, mode] = process.argv.slice(2);
const read = (path) => readFileSync(path, "utf8");
const ref = JSON.parse(read(new URL("../centre-split/summary.json", import.meta.url)));
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const round = (x) => Math.round(x * 100) / 100;
const mib = (x) => round(x / 1048576);
const rank = (xs, q) => xs.toSorted((a, b) => a - b)[Math.ceil(q * xs.length) - 1];
const data = (name) => JSON.parse(read(join(dir, name + ".json")));
function pressure(name) {
  const [start, first, finish, last] = read(join(dir, name + ".load"))
    .trim()
    .split("\n");
  const cpu = (row) => row.trim().split(/\s+/).slice(1, 9).map(Number);
  const before = cpu(first),
    diff = cpu(last).map((x, i) => x - before[i]);
  return { start, finish, hostStealPct: round((100 * diff[7]) / sum(diff)) };
}
function verify(trial) {
  const r = data(trial);
  assert.equal(r.node, ref.node);
  assert.equal(r.seed, ref.seed);
  assert.equal(r.workers, 2);
  assert.equal(r.peakWorkers, 2);
  assert.equal(r.windows.length, 5);
  for (const [i, w] of r.windows.entries()) {
    const p = ref.pages[i];
    assert.deepEqual(w.center, p.page);
    assert.equal(w.epoch, i + 1);
    assert.equal(w.revision, 1);
    assert.equal(w.central.slot, p.slot);
    assert.equal(w.central.bytes, p.centralBytes);
    assert.equal(w.bytes, p.bytes);
    assert.equal(w.instances, p.instances);
    assert.equal(w.owners, p.owners);
    assert.equal(w.cacheHits, 0);
    assert.equal(w.earlyLead, 0);
    assert.equal(w.earlyBytes, 0);
    assert.deepEqual(
      w.claims.map(({ key, bytes, instances }) => ({ key, bytes, instances })),
      ref.claims[i],
    );
    if (mode === "profile") assert.equal(w.fingerprint, p.fingerprint);
    else {
      assert.equal(w.fingerprint, undefined);
      assert.equal(w.cost, undefined);
    }
  }
  return r;
}
function timings(trial) {
  const r = verify(trial);
  const [cold, ...warm] = r.windows;
  const central = warm.map((w) => w.central.service);
  const wall = warm.map((w) => w.wall);
  const cpu = warm.map((w) => w.cpu);
  return {
    trial,
    ...pressure(trial),
    cold: {
      wallMs: cold.wall,
      centreMs: cold.central.service,
      processCpuMs: cold.cpu,
      rssMiB: mib(cold.peakRss),
    },
    warm: {
      central,
      wall,
      cpu,
      centreMs: round(sum(central)),
      wallMs: round(sum(wall)),
      processCpuMs: round(sum(cpu)),
      centreP50: rank(central, 0.5),
      centreP95: rank(central, 0.95),
      gatewayP50: rank(wall, 0.5),
      gatewayP95: rank(wall, 0.95),
      ownerTailsMs: round(sum(warm.map((w) => w.ownerTail))),
    },
    rssMiB: mib(r.peakRss),
    sampledPssMiB: mib(r.peakPss),
    idlePssMiB: mib(r.warmPss),
    samples: r.samples,
    slots: r.windows.map((w) => w.claims.map((c) => c.slot).join("")),
    counts: r.windows.map((w) => w.instances),
    bytes: r.windows.map((w) => w.bytes),
  };
}
function proof(trial) {
  const r = verify(trial);
  const select = (ws) => ({
    threadUs: sum(ws.map((w) => w.cost.boundary.post)),
    fenceUs: sum(ws.map((w) => w.cost.native["streetscape.fence"]?.[1] ?? 0)),
    canonicalUs: sum(ws.flatMap((w) => Object.values(w.cost.kinds).map((x) => x[1]))),
    canonicalCalls: sum(ws.flatMap((w) => Object.values(w.cost.kinds).map((x) => x[0]))),
    canonicalUnits: sum(ws.flatMap((w) => Object.values(w.cost.units))),
  });
  return {
    trial,
    ...pressure(trial),
    cold: select(r.windows.slice(0, 1)),
    warm: select(r.windows.slice(1)),
    fingerprints: r.windows.map((w) => w.fingerprint),
  };
}
const result = { base: ref.base, tree: ref.tree, node: ref.node, seed: ref.seed };
if (mode === "profile") {
  const a = proof("A-proof"),
    b = proof("B-proof");
  // The live two-slot dispatcher can send a crop to either idle worker.
  // Record the entire signature; pin every external claim and keep mismatches
  // in native work visible rather than mislabelling two profiles as matched.
  const pa = data("A-proof").windows,
    pb = data("B-proof").windows;
  const slots = (w) => w.claims.map((c) => c.slot).join("");
  const counts = (m) => Object.fromEntries(Object.entries(m).map(([k, [n]]) => [k, n]));
  const changes = [];
  for (const [i, { cost: x }] of pa.entries()) {
    const y = pb[i].cost;
    assert.deepEqual(counts(x.all), counts(y.all));
    const xn = counts(x.native),
      yn = counts(y.native);
    const xc = counts(x.kinds),
      yc = counts(y.kinds);
    for (const key of new Set([...Object.keys(xc), ...Object.keys(yc)])) {
      const family = key.slice(0, key.lastIndexOf("/"));
      if (xn[family] === yn[family]) {
        assert.equal(xc[key], yc[key]);
        assert.equal(x.units[key], y.units[key]);
      } else {
        assert(
          pa.slice(0, i).some((w, j) => slots(w) !== slots(pb[j])),
          "native drift without a preceding affinity difference",
        );
        changes.push({
          epoch: i + 1,
          key,
          native: [xn[family] ?? 0, yn[family] ?? 0],
          canonical: [xc[key] ?? 0, yc[key] ?? 0],
          units: [x.units[key] ?? 0, y.units[key] ?? 0],
        });
      }
    }
  }
  result.slots = { A: pa.map(slots), B: pb.map(slots) };
  result.nativeChanges = changes;
  result.matchedAffinity = pa.every((w, i) => slots(w) === slots(pb[i]));
  if (!changes.length)
    for (const scope of ["cold", "warm"]) {
      assert.equal(a[scope].canonicalCalls, b[scope].canonicalCalls);
      assert.equal(a[scope].canonicalUnits, b[scope].canonicalUnits);
    }
  assert.deepEqual(a.fingerprints, b.fingerprints);
  result.profiles = [a, b];
} else if (mode === "route") {
  result.trials = ["A1", "B1", "B2", "A2"].map(timings);
} else if (mode === "near") {
  const records = (name) =>
    data(name).map((row) => {
      assert.equal(row.hints.length, 0);
      assert.equal(row.error, undefined);
      assert(row.bytes > 0 && row.inventory);
      const { density, x, z, objects, fences, inventory, bytes, issues } = row;
      return { density, x, z, objects, fences, inventory, bytes, issues };
    });
  const a = records("Anear"),
    b = records("Bnear");
  assert.equal(a.length, 18);
  assert.deepEqual(a, b);
  result.matches = a;
} else throw Error("Choose profile, route or near");
console.log(JSON.stringify(result, null, 2));
