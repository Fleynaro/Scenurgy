/** Same tree and software for all trials. Timings never include pixel checks. */
import { strict as assert } from "node:assert";
import { readFileSync as read } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
const root = process.argv[2],
  mode = process.argv[3];
const parse = (s) => JSON.parse(read(s, "utf8"));
const get = (name) => parse(join(root, name + ".json"));
const sum = (values) => values.reduce((s, v) => s + v, 0);
const round = (n) => Math.round(n * 100) / 100;
const mib = (n) => round(n / 1048576);
const rank = (xs, p) => xs.toSorted((a, b) => a - b)[Math.ceil(p * xs.length) - 1];
const sha = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const result = {
  base: "4926c14144b7ad8134206b82403d766071e5f3c4",
  tree: "9ec0363ef1321e86c515d95df55518bca99d9412",
  node: "v22.16.0",
};
function common(trial) {
  const it = get(trial);
  assert.equal(it.node, result.node);
  assert.equal(it.seed, 909);
  assert.equal(it.windows.length, 5);
  assert.equal(it.workers, 2);
  assert.equal(it.peakWorkers, 2);
  assert.deepEqual(
    it.windows.map((w) => [w.center.x, w.center.z]),
    [
      [-2, 0],
      [-1, 0],
      [0, 0],
      [0, -1],
      [1, -1],
    ],
  );
  for (const w of it.windows) {
    assert.equal(w.earlyLead, 0);
    assert.equal(w.earlyBytes, 0);
    assert.equal(w.central.slot, 1);
    assert(w.bytes > 0 && w.instances > 0);
    assert.equal(w.cacheHits, 0);
    if (trial.includes("proof")) assert.match(w.fingerprint, /^[0-9a-f]{64}$/);
    else {
      assert.equal(w.fingerprint, undefined);
      assert.equal(w.cost, undefined);
    }
  }
  return it;
}
function inventory(it) {
  return it.windows.map(
    ({ center, cover, revision, epoch, bytes, instances, owners, central, claims }) => ({
      center,
      cover,
      revision,
      epoch,
      bytes,
      instances,
      owners,
      central: central.bytes,
      claims: claims.map(({ key, bytes, instances }) => ({ key, bytes, instances })),
    }),
  );
}

// This is the host-wide share of the CPU clock reported as stolen during
// each replay, not the CPU spent by this process or a timing correction.
function host(trial) {
  const snap = (suffix) => {
    const [utc, row] = read(join(root, trial + suffix), "utf8")
      .trim()
      .split("\n");
    const fields = row.trim().split(/\s+/);
    assert.equal(fields[0], "cpu");
    return { utc, ticks: fields.slice(1, 9).map(Number) };
  };
  const a = snap(".begin"),
    b = snap(".end");
  const ds = b.ticks.map((v, k) => v - a.ticks[k]);
  return { from: a.utc, until: b.utc, cpuStealPercent: round((100 * ds[7]) / sum(ds)) };
}
function route(trial) {
  const it = common(trial),
    [boot, ...warm] = it.windows;
  const ms = warm.map((w) => w.central.service);
  return {
    trial,
    host: host(trial),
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

if (mode === "local") {
  const sample = get("Blocal");
  assert.equal(sample.cases, 39);
  assert.equal(sample.models, 117);
  assert.equal(sample.rasters, 39);
  result.local = sample;
} else if (mode === "far" || mode === "near") {
  const norm = (arr) => arr.map(({ elapsedMs, rss, ...rest }) => rest);
  const a = norm(get("A" + mode)),
    b = norm(get("B" + mode));
  assert.equal(a.length, 18);
  assert.deepEqual(a, b);
  for (const r of a) {
    assert(!r.error);
    assert.equal(r.issues.length, 0);
    assert.equal(r.hints.length, 0);
    assert.match(r.inventory, /^[0-9a-f]{64}$/);
    assert(r.objects > 0 && r.bytes > 0);
  }
  result[mode] = {
    matches: a.length,
    bytes: sum(a.map((r) => r.bytes)),
    objects: sum(a.map((r) => r.objects)),
    maxBytes: Math.max(...a.map((r) => r.bytes)),
    rows: a,
  };
} else if (mode === "proof") {
  const a = common("A-proof"),
    b = common("B-proof");
  assert.deepEqual(inventory(a), inventory(b));
  result.claims = sha(inventory(a));
  result.windows = a.windows.map(({ center, owners, bytes, instances, fingerprint }, i) => {
    assert.equal(fingerprint, b.windows[i].fingerprint);
    return { center, owners, bytes, instances, fingerprint };
  });
  assert.deepEqual(result, parse(new URL("../leaf-width/proof.json", import.meta.url)));
} else if (mode === "route") {
  const trials = ["A1", "B1", "B2", "A2"];
  const first = inventory(common(trials[0]));
  for (const t of trials) assert.deepEqual(inventory(common(t)), first);
  result.claims = sha(first);
  const witness = parse(new URL("../leaf-width/proof.json", import.meta.url));
  for (const k of ["base", "tree", "node", "claims"]) assert.equal(result[k], witness[k]);
  result.timings = trials.map(route);
  const median = (values) => {
    const ns = values.toSorted((a, b) => a - b);
    const half = ns.length / 2;
    return round((ns[half - 1] + ns[half]) / 2);
  };
  const [a1, b1, b2, a2] = result.timings;
  for (const record of result.timings) {
    record.centreMedian = median(record.warmCentreMs);
    record.wallMedian = median(record.warmWallMs);
  }
  result.contrasts = {};
  for (const metric of [
    "bootWall",
    "centreSum",
    "centreMedian",
    "warmSum",
    "wallMedian",
    "warmP95",
    "processCpu",
    "pssMiB",
    "rssMiB",
    "idleMiB",
  ]) {
    const delta = (a, b) => round((b[metric] / a[metric] - 1) * 100);
    const pairs = [delta(a1, b1), delta(a2, b2)];
    result.contrasts[metric] = {
      stockMedian: median([a1[metric], a2[metric]]),
      scopedMedian: median([b1[metric], b2[metric]]),
      changePercent: pairs,
      gapPoints: round(Math.abs(pairs[0] - pairs[1])),
    };
  }
} else throw Error("Expected local / near / far / proof / route");
console.log(JSON.stringify(result, null, 2));
