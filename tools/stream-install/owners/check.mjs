import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
const dir = process.argv[2];
const [timing, proof, stock] = ["hints", "hints-proof", "stock-proof"].map((id) =>
  JSON.parse(readFileSync(dir + "/" + id + ".json", "utf8")),
);
for (const run of [timing, proof, stock]) {
  assert.equal(run.seed, 909);
  assert.equal(run.workers, 2);
  assert.equal(run.peakWorkers, 2);
  assert.equal(run.windows.length, 5);
  assert(run.peakPss > 0 && run.samples > 0);
}
const evidence = timing.windows.map((t, i) => {
  const p = proof.windows[i],
    v = stock.windows[i];
  const identity = ({
    center,
    cover,
    epoch,
    revision,
    instances,
    owners,
    bytes,
    cacheHits,
    claims,
  }) => ({
    center,
    cover,
    epoch,
    revision,
    instances,
    owners,
    bytes,
    cacheHits,
    ownersInOrder: claims.map((c) => [c.key, c.bytes, c.instances]),
  });
  assert.deepEqual(identity(t), identity(p));
  assert.deepEqual(identity(t), identity(v));
  assert.match(p.fingerprint, /^[a-f0-9]{64}$/);
  assert.equal(p.fingerprint, v.fingerprint);
  for (const x of [t, p]) {
    assert.deepEqual(x.missing, []);
    assert.deepEqual(x.extra, []);
    assert(
      x.claims.every(
        (c) => Number.isFinite(c.headStart) && c.headStart >= 0 && c.actualDispatch >= 0,
      ),
    );
  }
  assert.deepEqual(
    t.claims.map((c) => c.source),
    p.claims.map((c) => c.source),
  );
  return { ...t, fingerprint: p.fingerprint };
});
const transitions = evidence.slice(1).flatMap((w) => w.claims);
const routes = transitions.filter((c) => c.source === "street");
const sum = (data, key) => data.reduce((a, c) => a + c[key], 0);
const total = (a) => ({ count: a.length, bytes: sum(a, "bytes"), instances: sum(a, "instances") });
console.log(
  JSON.stringify(
    {
      base: "a3ac8af56739595dfd8b10547f0e4aec7260f53e",
      ...timing,
      windows: evidence,
      flight: {
        owners: total(transitions),
        street: total(routes),
        empty: transitions.filter((c) => !c.instances).length,
        roomForIsolatedRTT: transitions.filter((c) => c.headStart > c.roundTrip).length,
      },
    },
    null,
    2,
  ),
);
