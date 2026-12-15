import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const root = process.argv[2];
const ids = process.argv.slice(3);
if (!root || !ids.length) throw Error("Expected output directory then run IDs (A2 C2 C3 A3)");
const load = (id, name) => JSON.parse(readFileSync(join(root, id, name + ".json"), "utf8"));
const round = (n) => Math.round(10 * n) / 10;
const fingerprint = (text) => createHash("sha256").update(text).digest("hex");
const bundles = {};
const records = [];
let fixture;

for (const id of ids) {
  const { common, variant, summary, samples } = load(id, "summary");
  assert.equal(variant, id[0]);
  const { bundle, ...scenario } = common;
  assert.equal(common.windows.length, 5);
  assert.equal(common.windows[0].seed, 909);
  assert.equal(samples.length, 4);
  assert.equal(common.fixedView[3], fingerprint(readFileSync(join(root, id, "end.png"))));
  const workers = load(id, "workers");
  const guards = load(id, "guards");
  const trace = load(id, "flight");
  assert.deepEqual(
    common.windows.map((w) => w.page),
    [
      [-2, 0],
      [-1, 0],
      [0, 0],
      [0, -1],
      [1, -1],
    ],
  );
  assert.equal(trace.rows.filter((row) => row.name === "commit").length, 4);
  assert.equal(trace.rows.filter((row) => row.name === "packet").length, 4);
  assert.deepEqual([...new Set(workers.map((j) => j.epoch))].sort(), [1, 2, 3, 4, 5]);
  assert(workers.every((j) => j.kind === "compute.completed" && Number.isFinite(j.workerMs)));
  const ownership = [
    workers
      .filter((j) => j.epoch === 1)
      .map(({ x, z, crop, instances }) => [x, z, crop, instances])
      .sort(),
  ];
  const leases = trace.rows.filter((r) => r.name === "initial" || r.name === "commit");
  assert.deepEqual(
    leases.map((r) => r.epoch),
    [1, 2, 3, 4, 5],
  );
  const hits = leases.map((r) => r.cacheHits);
  const phases = [];
  let previous = trace.rows.find((r) => r.name === "start").at;
  for (const sample of samples) {
    const jobs = workers.filter((j) => j.epoch === sample.epoch);
    const primary = jobs.filter((j) => !j.crop);
    assert.equal(primary.length, 1);
    const center = primary[0];
    assert(jobs.every((j) => j.kind === "compute.completed" && Number.isFinite(j.workerMs)));
    ownership.push(jobs.map(({ x, z, crop, instances }) => [x, z, crop, instances]).sort());
    const packet = trace.rows.find((r) => r.name === "packet" && r.epoch === sample.epoch);
    const commit = trace.rows.find((r) => r.name === "commit" && r.epoch === sample.epoch);
    // The job sweep is ordered by address, not by arrival. Owner wall is
    // the observed tail after the centre, never the sum of parallel RTTs.
    const end = Math.max(...jobs.map((j) => j.at));
    const owners = jobs.filter((j) => j.crop);
    const at = trace.rows.find(
      (r) => r.name === "tick" && r.blocked && r.at > previous && r.at <= commit.at,
    )?.at;
    const guard = guards.find((t) => t > previous && t <= commit.at);
    assert.notEqual(guard, undefined, "Missing first guard time: " + id);
    const requestedBefore = round(guard - center.sent);
    const uploaded = trace.rows.find((r) => r.name === "uploaded" && r.epoch === sample.epoch).at;
    const prepared = trace.rows.find((r) => r.name === "prepared" && r.epoch === sample.epoch).at;
    // Exclusive wall intervals AFTER the first constrained movement. Never
    // charge a worker or an upload that finished while still in free flight.
    const tail = (from, to) => round(Math.max(0, to - Math.max(from, guard)));
    previous = trace.rows.find((r) => r.name === "render" && r.epoch === sample.epoch).at;
    phases.push({
      page: [center.x, center.z],
      centre: round(center.workerMs),
      centreRtt: round(center.at - center.sent),
      ownerTail: round(end - center.at),
      ownerCount: owners.length,
      empty: owners.filter((j) => !j.instances).length,
      gateway: sample.wall,
      aggregateWorker: sample.aggregateWorker,
      cacheHits: sample.hits,
      upload: sample.allocate,
      warm: sample.warm,
      drain: sample.drain,
      largestUpload: commit.largestBytes,
      slices: sample.slices,
      pumpWall: sample.pump,
      peakSliceMs: sample.peakSlice,
      preview: sample.preview,
      packetToCommit: round(commit.at - packet.at),
      hold: sample.clipped,
      requestLeadMs: requestedBefore,
      firstGuardToCommit: round(commit.at - guard),
      gatewayTail: {
        dispatch: tail(guard, center.sent),
        centre: tail(center.sent, center.at),
        owners: tail(center.at, end),
        delivery: tail(end, packet.at),
      },
      residual: {
        gateway: tail(guard, packet.at),
        staging: tail(packet.at, uploaded),
        drainAndWarm: tail(uploaded, prepared),
        publication: tail(prepared, commit.at),
      },
      firstGuardToPacket: round(packet.at - guard),
      guardToPrepared: round(prepared - guard),
      overlapBytes: sample.overlapBytes,
      dispatchToCommit: round(commit.at - center.sent),
      preparationToCommit: sample.activate,
      episodes: sample.episodes,
      firstHoldMinusDispatch: at === undefined ? null : round(at - center.sent),
      firstHoldToPacket: at === undefined ? null : round(packet.at - at),
    });
  }
  const identity = {
    scenario,
    ownership,
    hits,
    preview: samples.map((s) => s.preview),
    overlapBytes: samples.map((s) => s.overlapBytes),
  };
  if (fixture) assert.deepEqual(identity, fixture, "Route, page or image mismatch: " + id);
  else fixture = identity;
  // A and C compile different follow policies. Runs *within* each arm must have
  // identical bundle digests, in addition to matching cross-arm output.
  if (bundles[variant]) assert.deepEqual(bundle, bundles[variant], "Build drift: " + id);
  bundles[variant] = bundle;
  const {
    startup,
    flight,
    clipped,
    wall,
    packetToGpu,
    pssMiB,
    rolesAtPeakMiB,
    heapMiB,
    hostLoad1m,
    tick,
  } = summary;
  records.push({
    id,
    startup,
    flight,
    totalHold: summary.totals.clipped,
    totalGuardToCommit: round(phases.reduce((sum, phase) => sum + phase.firstGuardToCommit, 0)),
    initialGateway: summary.initial.workerRequest,
    initialWorkerAggregate: round(leases[0].workerMs),
    workerReplies: workers.length,
    replySlots: [...new Set(workers.map((j) => j.slot))].sort(),
    cacheHits: hits,
    peakOverlapBytes: Math.max(...samples.map((s) => s.overlapBytes)),
    renderedToLastGpuTicks: trace.rows.filter((r) => r.name === "tick" && r.at > previous).length,
    pssSamples: summary.pssSamples,
    preparation: summary.stage,
    clipped,
    wall,
    packetToGpu,
    pssMiB,
    rolesAtPeakMiB,
    heapMiB,
    hostLoad1m,
    tick,
    phases,
  });
}
assert(bundles.A && bundles.C);
assert.equal(bundles.A[1], bundles.C[1], "Worker changed");
assert.notEqual(bundles.A[0], bundles.C[0], "Expected a different follow implementation");
console.log(
  JSON.stringify(
    {
      bundles,
      fixture: fixture.scenario,
      camera: { view: "Aerial", sourceFovRad: 0.73, viewport: [900, 620] },
      ownerDigest: fingerprint(JSON.stringify(fixture.ownership)),
      records,
    },
    null,
    2,
  ),
);
