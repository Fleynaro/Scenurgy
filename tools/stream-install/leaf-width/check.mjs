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

if (mode === "leaf") {
  const a = get("Aleaf"),
    b = get("Bleaf");
  assert.equal(a.node, result.node);
  assert.deepEqual(a, b);
  const maps = a.rows.flatMap((r) => r.maps);
  const geom = a.rows.flatMap((r) => r.geometry);
  for (const row of a.rows) {
    assert.deepEqual(
      row.maps.map((m) => m.side),
      [256, 512],
    );
    assert.deepEqual(
      row.geometry.map((m) => m.level),
      [0, 1, 2, 3, 4],
    );
  }
  result.matches = {
    shapes: a.rows.length,
    atlas: maps.length,
    rgbaBytes: sum(maps.map((m) => 4 * m.side * m.side)),
    mips: sum(maps.map((m) => m.mips.length)),
    geometry: geom.length,
    normal: sha(geom.map((m) => m.normal)),
    alpha: sha(maps.map((m) => m.alpha)),
    mask: sha(maps.map((m) => m.silhouette)),
    rgba: sha(maps.map((m) => m.rgba)),
    exact: sha(a.rows),
  };
  result.shapes = a.rows.map((r) => ({ name: r.name, seed: r.seed, proof: sha(r) }));
} else if (mode === "near") {
  const norm = (arr) => arr.map(({ elapsedMs, rss, ...rest }) => rest);
  const a = norm(get("Anear")),
    b = norm(get("Bnear"));
  assert.equal(a.length, 18);
  assert.deepEqual(a, b);
  for (const r of a) {
    assert(!r.error);
    assert.equal(r.issues.length, 0);
    assert.equal(r.hints.length, 0);
    assert.match(r.inventory, /^[0-9a-f]{64}$/);
    assert(r.objects > 0 && r.bytes > 0);
  }
  result.near = {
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
} else if (mode === "route") {
  const trials = ["A1", "B1", "B2", "A2"];
  const first = inventory(common(trials[0]));
  for (const t of trials) assert.deepEqual(inventory(common(t)), first);
  result.claims = sha(first);
  const witness = parse(new URL("./proof.json", import.meta.url));
  for (const k of ["base", "tree", "node", "claims"]) assert.equal(result[k], witness[k]);
  result.timings = trials.map(route);
} else throw Error("Expected leaf / near / proof / route");
console.log(JSON.stringify(result, null, 2));
