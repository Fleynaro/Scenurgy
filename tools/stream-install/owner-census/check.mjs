import { strict as assert } from "node:assert";
import { readFileSync as read } from "node:fs";
import { createHash } from "node:crypto";

const hash = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const freq = (xs) => {
  const h = {};
  for (const k of xs) h[k] = (h[k] ?? 0) + 1;
  return Object.fromEntries(Object.entries(h).sort(([a], [b]) => a.localeCompare(b)));
};
const parse = (ref) => JSON.parse(read(ref, "utf8"));
const data = parse(process.argv[2]);
const proof = parse(new URL("../leaf-width/proof.json", import.meta.url));
assert.equal(data.node, proof.node);
assert.equal(data.seed, 909);
assert.equal(data.workers, 2);
assert.equal(data.peakWorkers, 2);
const summary = { base: proof.base, tree: proof.tree, node: proof.node, seed: data.seed };
const { windows } = data;
assert.equal(windows.length, 5);
summary.claims = hash(
  windows.map(({ center, cover, revision, epoch, bytes, instances, owners, central, claims }) => ({
    center,
    cover,
    revision,
    epoch,
    bytes,
    instances,
    owners,
    central: central.bytes,
    claims: claims.map(({ key, bytes, instances }) => ({ key, bytes, instances })),
  })),
);
assert.equal(summary.claims, proof.claims);
assert.deepEqual(
  windows.map(({ center, owners, bytes, instances, fingerprint }) => ({
    center,
    owners,
    bytes,
    instances,
    fingerprint,
  })),
  proof.windows,
);
const jobs = windows.flatMap((w) => {
  assert.equal(w.cacheHits, 0);
  assert.equal(w.earlyBytes, 0);
  assert.equal(w.earlyLead, 0);
  assert.equal(w.census[0].slot, 1);
  assert.equal(w.census.length, w.owners + 1);
  assert.equal(sum(w.census.map((c) => sum(Object.values(c.stats.visible)))), w.instances);
  return w.census;
});
assert.equal(jobs.length, 33);
const lr = [];
const sets = new Map();
const local = new Map();
for (const j of jobs) {
  const { slot, stats, stamp } = j;
  if (!local.has(slot)) local.set(slot, { lru: new Map(), evicted: new Set(), seen: new Set() });
  const { lru, evicted, seen } = local.get(slot);
  for (const e of stats.cache) {
    const { phase, digest, bytes } = e;
    if (phase === "miss") {
      assert(!lru.has(digest));
      if (evicted.has(digest)) e.afterEviction = true;
      if (
        !seen.has(digest) &&
        lr.some(
          (v) =>
            v.slot !== slot &&
            v.epoch < stamp.epoch &&
            v.phase === "admitted" &&
            v.digest === digest,
        )
      )
        e.priorOther = true;
    }
    if (phase === "hit") {
      const previous = lru.get(digest);
      assert(previous && previous.bytes === bytes);
      e.source =
        previous.job === j.id
          ? "sameJob"
          : previous.epoch === stamp.epoch
            ? "sameWindow"
            : "priorWindow";
      lru.delete(digest);
      lru.set(digest, previous);
    }
    if (phase === "admitted") {
      assert(!lru.has(digest));
      lru.set(digest, { job: j.id, epoch: stamp.epoch, bytes });
      seen.add(digest);
      evicted.delete(digest);
      assert.equal(e.total, sum([...lru.values()].map((v) => v.bytes)));
      assert(lru.size <= 256 && e.total <= 16 * 1024 * 1024);
    }
    if (phase === "evicted") {
      assert.equal(lru.keys().next().value, digest);
      assert.equal(lru.get(digest).bytes, bytes);
      lru.delete(digest);
      evicted.add(digest);
    }
    assert(!["bypass", "invalidated", "joined"].includes(phase));
    lr.push({ ...e, slot, epoch: stamp.epoch });
  }
  for (const g of stats.groups) {
    const id = slot + ":" + g.token;
    assert(!sets.has(id));
    assert(g.digest && stats.cache.some((v) => v.phase === "miss" && v.digest === g.digest));
    const q = g.projections;
    assert(g.min && g.max);
    assert.deepEqual(
      q.map((p) => p.lod),
      [g.tier, ...[0, 1, 2].filter((l) => l !== g.tier)],
    );
    const anchor = q[0].anchor ?? {
      x: (q[0].min.x + q[0].max.x) / 2,
      y: q[0].min.y,
      z: (q[0].min.z + q[0].max.z) / 2,
    };
    assert.deepEqual(anchor, g.anchor);
    for (const p of q) assert(0 < p.cost && p.cost <= 16 * 1024 * 1024);
    for (const side of ["min", "max"])
      for (const axis of ["x", "y", "z"]) {
        const bound = Math[side](...q.map((p) => p[side][axis]));
        assert(Number.isFinite(bound) && Object.is(bound, g[side][axis]));
      }
    g.extensions = ["min", "max"].flatMap((side) =>
      ["x", "z"]
        .filter((axis) => Math.abs(q[0][side][axis] - g[side][axis]) > 1e-4)
        .map((axis) => side + "." + axis),
    );
    g.indispensable = q
      .slice(1)
      .filter((p) =>
        ["min", "max"].some((side) =>
          ["x", "z"].some(
            (axis) =>
              Math.abs(
                g[side][axis] - Math[side](...q.filter((a) => a !== p).map((a) => a[side][axis])),
              ) > 1e-4,
          ),
        ),
      )
      .map((p) => p.lod);
    if (g.kind === "tree") {
      assert.deepEqual(
        q[0].maps.map((m) => m.slice(0, 3)),
        [[256, 256, 262144]],
      );
      for (const p of q.slice(1)) {
        assert.equal(p.params, q[0].params);
        assert.deepEqual(p.maps, q[0].maps);
      }
    }
    sets.set(id, { ...g, slot, job: j.id, epoch: stamp.epoch, external: !!j.crop, refs: [] });
  }
  for (const link of stats.links) {
    const g = sets.get(slot + ":" + link.token);
    assert(g && g.tier === link.lod);
    g.refs.push({ ...link, job: j.id, epoch: stamp.epoch });
  }
}
function calls(table) {
  const cache = table.flatMap((j) => j.stats.cache);
  const agg = {};
  for (const j of table)
    for (const [k, v] of Object.entries(j.stats.builds)) agg[k] = (agg[k] ?? 0) + v;
  const count = (type) =>
    sum(
      Object.entries(agg)
        .filter(([k]) => k.includes("/" + type + "/"))
        .map(([, n]) => n),
    );
  return {
    jobs: table.length,
    raw: sum(table.map((j) => sum(Object.values(j.stats.raw)))),
    emitted: sum(table.map((j) => sum(Object.values(j.stats.visible)))),
    empty: table.filter((j) => !Object.keys(j.stats.visible).length).length,
    cache: freq(cache.map((v) => v.phase)),
    hits: freq(cache.filter((v) => v.phase === "hit").map((v) => v.source)),
    afterEviction: freq(cache.filter((v) => v.afterEviction).map((v) => v.kind)),
    coldHerePreviouslyAdmittedOnOtherWorker: freq(
      cache.filter((v) => v.priorOther).map((v) => v.kind),
    ),
    plain: count("plain"),
    reserved: count("union"),
  };
}
summary.frames = windows.map((w) => ({
  center: w.center,
  instances: w.instances,
  bytes: w.bytes,
  fingerprint: w.fingerprint,
  central: calls([w.census[0]]),
  external: calls(w.census.slice(1)),
}));
summary.all = calls(jobs);
summary.central = calls(jobs.filter((j) => !j.crop));
summary.external = calls(jobs.filter((j) => j.crop));
summary.externalClasses = {};
for (const phase of ["raw", "visible"]) {
  const labels = {};
  for (const j of jobs.filter((j) => j.crop))
    for (const [k, v] of Object.entries(j.stats[phase])) labels[k] = (labels[k] ?? 0) + v;
  summary.externalClasses[phase] = Object.fromEntries(
    Object.entries(labels).sort(([a], [b]) => a.localeCompare(b)),
  );
}
summary.peakCacheBytesBySlot = [1, 2].map((k) =>
  Math.max(...lr.filter((e) => e.slot === k).map((e) => e.total ?? 0)),
);
const all = [...sets.values()];
assert.equal(all.length * 3, summary.all.reserved);
summary.reservations = {};
for (const kind of [...new Set(all.map((g) => g.kind))].sort()) {
  const groups = all.filter((g) => g.kind === kind);
  const flat = groups.flatMap((g) => g.projections);
  const sent = (g) => g.refs.filter((v) => v.sent);
  summary.reservations[kind] = {
    groups: groups.length,
    centralGroups: groups.filter((g) => !g.external).length,
    projectionLods: freq(flat.map((p) => p.lod)),
    primaryLods: freq(groups.map((g) => g.tier)),
    primaryVertices: sum(groups.map((g) => g.projections[0].vertices)),
    alternateVertices: sum(groups.flatMap((g) => g.projections.slice(1).map((p) => p.vertices))),
    aggregateReservationCharge: sum(groups.map((g) => g.projections.at(-1).cost)),
    maxGroupCharge: Math.max(...groups.map((g) => g.projections.at(-1).cost)),
    uniqueKeys: new Set(groups.map((g) => g.digest)).size,
    uniquePrimaryParamDigests: new Set(groups.map((g) => g.projections[0].params)).size,
    priorPrimaryDigestOnSameWorker:
      groups.length - new Set(groups.map((g) => g.slot + ":" + g.projections[0].params)).size,
    widerThanPrimaryXZ: groups.filter((g) => g.extensions.length > 0).length,
    uniqueXZBoundByAlternateLod: freq(groups.flatMap((g) => g.indispensable)),
    exactAtlasDigests: new Set(flat.flatMap((p) => p.maps.map((m) => m[3]))).size,
    repeatedAlternateRgbaBytes: sum(
      groups.flatMap((g) =>
        g.projections
          .slice(1)
          .filter((p) => hash(p.maps) === hash(g.projections[0].maps))
          .flatMap((p) => p.maps.map((m) => m[2])),
      ),
    ),
    primaryLinkedToAnyRaw: groups.filter((g) => g.refs.length).length,
    primaryLinkedToAnySent: groups.filter((g) => sent(g).length).length,
    sentOccurrences: sum(groups.map((g) => sent(g).length)),
    sentOccurrencesBuiltInAnotherJob: sum(
      groups.map((g) => sent(g).filter((r) => r.job !== g.job).length),
    ),
    sentOccurrencesBuiltInEarlierWindow: sum(
      groups.map((g) => sent(g).filter((r) => r.epoch > g.epoch).length),
    ),
    neverLinkedToAnyRaw: groups.filter((g) => !g.refs.length).length,
    projectionAndBoundsProof: hash(
      groups
        .map((g) => [g.digest, g.projections, g.min, g.max, g.anchor])
        .sort((a, b) => a[0].localeCompare(b[0])),
    ),
  };
}
console.log(JSON.stringify(summary, null, 2));
