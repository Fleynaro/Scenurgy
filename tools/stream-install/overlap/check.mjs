import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";

const dir = process.argv[2];
const runs = ["A1", "B1", "B2", "A2", "B-proof", "A-proof"];
const input = Object.fromEntries(
  runs.map((t) => [t, JSON.parse(readFileSync(path.join(dir, t + ".json"), "utf8"))]),
);
const base = input.A1;
const fixed = ({
  center,
  cover,
  epoch,
  revision,
  instances,
  bytes,
  owners,
  cacheHits,
  claims,
}) => ({
  center,
  cover,
  epoch,
  revision,
  instances,
  bytes,
  owners,
  cacheHits,
  claims: claims.map(({ key, bytes, instances }) => ({ key, bytes, instances })),
});
const round = (x) => Math.round(x * 100) / 100;
const mib = (x) => round(x / 1048576);
const rows = [];
for (const t of runs) {
  const h = input[t];
  assert.equal(h.seed, 909);
  assert.equal(h.node, base.node);
  assert.equal(h.workers, 2);
  assert.equal(h.peakWorkers, 2);
  assert.equal(h.windows.length, 5);
  assert.equal(
    h.windows.reduce((n, w) => n + 1 + w.owners, 0),
    33,
  );
  assert.deepEqual(h.windows.map(fixed), base.windows.map(fixed));
  const [start, ...w] = h.windows;
  assert.equal(start.early, undefined);
  const sum = (get) => round(w.reduce((s, a) => s + get(a), 0));
  for (const a of w) {
    const early = a.claims.filter((claim) => claim.actualDispatch < 0);
    if (t.startsWith("A")) {
      assert.equal(a.early, undefined);
      assert.equal(early.length, 0);
      assert.equal(a.earlyBytes, 0);
    } else {
      assert.equal(early.length, 1);
      assert.equal(a.early, a.claims[0].key);
      assert.equal(a.early, early[0].key);
      assert.equal(a.earlyBytes, early[0].bytes);
      assert(a.earlyLead > 0);
    }
    assert.equal(a.cacheHits, 0);
  }
  if (!t.includes("proof")) {
    const wall = w.map((a) => a.wall).sort((a, b) => a - b);
    rows.push({
      trial: t,
      initialMs: start.wall,
      initialCpuMs: start.cpu,
      initialPssMiB: mib(start.pss),
      activeMs: w.map((a) => a.wall),
      totalMs: sum((a) => a.wall),
      p50Ms: wall[1],
      p95Ms: wall[3],
      maxMs: wall[3],
      centreRoundTripsMs: sum((a) => a.central.roundTrip),
      ownerTailsMs: sum((a) => a.ownerTail),
      centreDispatchLeadMs: w.map((a) => a.earlyLead),
      provisionalBytes: w.map((a) => a.earlyBytes),
      cpuMs: sum((a) => a.cpu),
      peakPssMiB: mib(h.peakPss),
      peakRssMiB: mib(h.peakRss),
      idlePssMiB: mib(h.warmPss),
      samples: h.samples,
      load: h.windows.map((a) => a.load),
    });
  }
}
const exact = input["A-proof"].windows.map((a, i) => {
  const b = input["B-proof"].windows[i];
  assert.match(a.fingerprint, /^[0-9a-f]{64}$/);
  assert.equal(a.fingerprint, b.fingerprint);
  return { ...fixed(a), fingerprint: a.fingerprint };
});
console.log(
  JSON.stringify(
    {
      base: "a3ac8af56739595dfd8b10547f0e4aec7260f53e",
      node: base.node,
      seed: base.seed,
      rows,
      exact,
    },
    null,
    2,
  ),
);
